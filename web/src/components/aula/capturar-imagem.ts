// D25 · Elemento da página → JPEG, no navegador, sem dependência: o nó clonado vai para dentro de
// um <foreignObject> de SVG, o SVG vira <img> e o <img> é pintado num <canvas>.
// Uma imagem SVG não busca nada fora dela: as folhas de estilo da página entram como texto e as
// fontes (@font-face) como data: URL. Os fundos do quadro já são data: URL (quadro.css).
// Só navegador. Funciona com elemento de outro documento da mesma origem (iframe do caderno).

const fontes = new Map<string, Promise<string>>();

function dataUrl(url: string): Promise<string> {
  const pronto = fontes.get(url);
  if (pronto) return pronto;
  const p = fetch(url)
    .then((r) => {
      if (!r.ok) throw new Error(`fonte ${r.status}: ${url}`);
      return r.blob();
    })
    .then(
      (blob) =>
        new Promise<string>((ok, erro) => {
          const leitor = new FileReader();
          leitor.onload = () => ok(String(leitor.result));
          leitor.onerror = () => erro(leitor.error);
          leitor.readAsDataURL(blob);
        }),
    );
  fontes.set(url, p);
  p.catch(() => fontes.delete(url));
  return p;
}

/**
 * Só o subconjunto latino das fontes (português inteiro cabe nele); o resto cai na fonte do sistema.
 * O Chrome reescreve `U+0000-00FF` como `U+0-FF`, então a faixa é lida, não comparada como texto.
 */
function fonteUtil(css: string): boolean {
  const faixa = /unicode-range:\s*([^;}]+)/i.exec(css);
  if (!faixa) return true;
  const LETRA_A = 0x61;
  return faixa[1].split(",").some((parte) => {
    const m = /U\+([0-9A-F?]+)(?:-([0-9A-F]+))?/i.exec(parte.trim());
    if (!m) return false;
    const de = parseInt(m[1].replace(/\?/g, "0"), 16);
    const ate = m[2] ? parseInt(m[2], 16) : parseInt(m[1].replace(/\?/g, "F"), 16);
    return de <= LETRA_A && LETRA_A <= ate;
  });
}

async function embutirUrls(css: string, base: string): Promise<string> {
  const urls = [...css.matchAll(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g)].map((m) => m[2]).filter((u) => !u.startsWith("data:"));
  let saida = css;
  for (const u of new Set(urls)) {
    const absoluta = new URL(u, base).href;
    saida = saida.split(u).join(await dataUrl(absoluta));
  }
  return saida;
}

/** Todo o CSS do documento como texto, com as fontes latinas embutidas. Folha de outra origem é pulada. */
async function cssDoDocumento(doc: Document): Promise<string> {
  const partes: string[] = [];
  for (const folha of Array.from(doc.styleSheets)) {
    let regras: CSSRuleList;
    try {
      regras = folha.cssRules;
    } catch {
      continue;
    }
    const base = folha.href ?? doc.baseURI;
    for (const regra of Array.from(regras)) {
      const css = regra.cssText;
      if (css.startsWith("@font-face")) {
        if (fonteUtil(css)) partes.push(await embutirUrls(css, base));
      } else if (!css.startsWith("@import")) {
        partes.push(css);
      }
    }
  }
  return partes.join("\n");
}

const carregar = (img: HTMLImageElement, src: string) =>
  new Promise<void>((ok, erro) => {
    img.onload = () => ok();
    img.onerror = () => erro(new Error("o navegador não conseguiu desenhar o cartão (SVG foreignObject)"));
    img.src = src;
  });

const esperarQuadros = (win: Window, n: number) =>
  new Promise<void>((ok) => {
    const passo = (k: number) => (k <= 0 ? ok() : win.requestAnimationFrame(() => passo(k - 1)));
    passo(n);
  });

/** Desenha `el` (tamanho fixo `largura`×`altura` em px CSS) e devolve o JPEG. */
export async function capturarJpeg(
  el: HTMLElement,
  { largura, altura, escala = 1, qualidade = 0.92 }: { largura: number; altura: number; escala?: number; qualidade?: number },
): Promise<Blob> {
  const doc = el.ownerDocument;
  const win = doc.defaultView ?? window;
  await doc.fonts?.ready;

  const caixa = doc.createElement("div");
  // As classes do <html>/<body> trazem as variáveis do next/font (--font-quicksand, --qd-fonte-*).
  caixa.setAttribute("class", `${doc.documentElement.className} ${doc.body.className}`);
  caixa.setAttribute("style", `width:${largura}px;height:${altura}px;margin:0;padding:0;overflow:hidden;display:block`);
  const estilo = doc.createElement("style");
  estilo.textContent = await cssDoDocumento(doc);
  caixa.append(estilo, el.cloneNode(true));

  const xhtml = new XMLSerializer().serializeToString(caixa);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${largura}" height="${altura}" viewBox="0 0 ${largura} ${altura}">` +
    `<foreignObject x="0" y="0" width="${largura}" height="${altura}">${xhtml}</foreignObject></svg>`;

  const img = new win.Image();
  await carregar(img, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`);
  // As fontes data: da imagem terminam de decodificar logo depois do onload.
  await img.decode?.().catch(() => undefined);
  await esperarQuadros(win, 2);

  const canvas = doc.createElement("canvas");
  canvas.width = Math.round(largura * escala);
  canvas.height = Math.round(altura * escala);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas 2d indisponível");
  ctx.fillStyle = "#ffffff"; // JPEG não tem transparência
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  return new Promise<Blob>((ok, erro) =>
    canvas.toBlob((b) => (b ? ok(b) : erro(new Error("o navegador não gerou o JPEG"))), "image/jpeg", qualidade),
  );
}

export function baixarArquivo(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Espera `achar` devolver algo, até `limiteMs`. */
async function esperar<T>(achar: () => T | null, limiteMs: number): Promise<T> {
  const fim = Date.now() + limiteMs;
  for (;;) {
    const v = achar();
    if (v) return v;
    if (Date.now() > fim) throw new Error("o cartão demorou demais para abrir");
    await new Promise((r) => setTimeout(r, 100));
  }
}

/**
 * Abre `src` (página do cartão, mesma origem) num iframe fora da tela, do tamanho do cartão, e captura.
 * Usado pelo caderno, que não tem o cartão montado na própria página.
 */
export async function capturarDeIframe(
  src: string,
  medidas: { largura: number; altura: number },
): Promise<Blob> {
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.tabIndex = -1;
  iframe.style.cssText = `position:fixed;left:-20000px;top:0;width:${medidas.largura}px;height:${medidas.altura}px;border:0;`;
  const carregou = new Promise<void>((ok) => (iframe.onload = () => ok()));
  iframe.src = src;
  document.body.append(iframe);
  try {
    await Promise.race([carregou, new Promise((_, erro) => setTimeout(() => erro(new Error("o cartão não abriu")), 30_000))]);
    const doc = iframe.contentDocument;
    if (!doc) throw new Error("o cartão não abriu");
    const el = await esperar(
      () => doc.querySelector<HTMLElement>("[data-cartao-resumo], [data-cartao-estado]"),
      15_000,
    );
    if (!el.hasAttribute("data-cartao-resumo")) {
      throw new Error(el.querySelector("h1")?.textContent?.trim() || "resumo indisponível");
    }
    return await capturarJpeg(el, medidas);
  } finally {
    iframe.remove();
  }
}
