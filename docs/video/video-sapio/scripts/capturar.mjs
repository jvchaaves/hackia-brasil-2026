// T49 · Captura do produto real para o vídeo (docs/VIDEO-ROTEIRO.md).
// Abre https://sapio-edu.vercel.app no Chromium do Playwright, entra como a Prof. Rita e a Ana
// clicando nas telas de entrada (o próprio site grava os cookies assinados), e grava:
//   public/clips/NN-nome.mp4   clipes reais (screencast do DevTools → ffmpeg, 1920×1080, 30 fps)
//   public/clips/NN-nome.json  cliques e movimentos (px de 1920×1080, segundos do clipe) para o cursor animado
//   public/telas/*.png         telas estáticas 1920×1080
// Nada é enviado: o registro da Rita não é salvo e o "Confirmar aula" não é clicado,
// para não criar aula, Meet nem bot de verdade em produção.
//
//   npm run capturar                 # todos
//   SO=06,09 npm run capturar        # só alguns
import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";

const BASE = process.env.BASE ?? "https://sapio-edu.vercel.app";
const AULA = "90000000-0000-4000-8000-000000000001";
const TURMA = "20000000-0000-4000-8000-000000000001";
const RAIZ = join(import.meta.dirname, "..", "public");
const CLIPS = join(RAIZ, "clips");
const TELAS = join(RAIZ, "telas");
let ESCALA = 1.25; // viewport 1536×864 a 125% = 1920×1080
const SO = process.env.SO?.split(",");
mkdirSync(CLIPS, { recursive: true });
mkdirSync(TELAS, { recursive: true });

function acharChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const raiz = join(homedir(), ".cache/ms-playwright");
  const dirs = readdirSync(raiz).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
  for (const d of dirs) {
    const p = join(raiz, d, "chrome-linux64/chrome");
    if (existsSync(p)) return p;
  }
  return undefined; // deixa o playwright-core achar
}

const browser = await chromium.launch({ executablePath: acharChrome(), args: ["--hide-scrollbars", "--autoplay-policy=no-user-gesture-required"] });
let ctx = await browser.newContext({ viewport: { width: 1536, height: 864 }, deviceScaleFactor: ESCALA, locale: "pt-BR", timezoneId: "America/Sao_Paulo" });
let page = await ctx.newPage();
const esperar = (ms) => page.waitForTimeout(ms);

// ---------- gravador: screencast do DevTools com o carimbo de tempo de cada quadro ----------
let gravacao = null;
async function gravar(nome, fn) {
  if (SO && !SO.includes(nome.slice(0, 2))) return fn(); // roda sem gravar para manter o estado (login etc.)
  const cdp = await ctx.newCDPSession(page);
  const quadros = [];
  const eventos = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    quadros.push({ data, t: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  const t0 = Date.now() / 1000;
  gravacao = { eventos, t0 };
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  try {
    await fn();
  } finally {
    const fim = Date.now() / 1000;
    await cdp.send("Page.stopScreencast");
    await cdp.detach();
    gravacao = null;
    montarClipe(nome, quadros, t0, fim, eventos);
  }
}

function montarClipe(nome, quadros, t0, fim, eventos) {
  const dir = join(tmpdir(), `sapio-${nome}`);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir);
  const validos = quadros.filter((q) => q.t >= t0 - 0.5).sort((a, b) => a.t - b.t);
  if (!validos.length) throw new Error(`${nome}: nenhum quadro`);
  // Lista do concat demuxer: cada quadro dura até o próximo (a página só pinta quando muda).
  let lista = "";
  validos.forEach((q, i) => {
    const arq = join(dir, `${String(i).padStart(5, "0")}.jpg`);
    writeFileSync(arq, Buffer.from(q.data, "base64"));
    const ini = Math.max(q.t, t0);
    const prox = i + 1 < validos.length ? validos[i + 1].t : fim;
    lista += `file '${arq}'\nduration ${Math.max(prox - ini, 0.001).toFixed(4)}\n`;
    if (i + 1 === validos.length) lista += `file '${arq}'\n`;
  });
  writeFileSync(join(dir, "lista.txt"), lista);
  const saida = join(CLIPS, `${nome}.mp4`);
  // O ffmpeg do sistema (Fedora) não tem libx264; o do Remotion tem, mas sem os filtros.
  // Então: sistema faz concat + fps + escala e manda quadros crus para o do Remotion codificar.
  const rff = join(import.meta.dirname, "../node_modules/@remotion/compositor-linux-x64-gnu");
  execFileSync("bash", ["-o", "pipefail", "-c",
    `ffmpeg -loglevel error -f concat -safe 0 -i "${join(dir, "lista.txt")}" ` +
    `-vf "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=white,fps=30" ` +
    `-pix_fmt yuv420p -c:v rawvideo -f matroska - | LD_LIBRARY_PATH="${rff}" "${rff}/ffmpeg" -y -loglevel error ` +
    `-f matroska -i - -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p "${saida}"`]);
  const duracao = fim - t0;
  writeFileSync(join(CLIPS, `${nome}.json`), JSON.stringify({ duracao, eventos }, null, 1));
  rmSync(dir, { recursive: true, force: true });
  console.log(`✓ clips/${nome}.mp4  ${duracao.toFixed(1)} s, ${validos.length} quadros, ${eventos.length} eventos`);
}

// ---------- ações com registro para o cursor do Remotion ----------
const agora = () => (gravacao ? Date.now() / 1000 - gravacao.t0 : 0);
async function centro(loc) {
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  return { x: (b.x + b.width / 2) * ESCALA, y: (b.y + b.height / 2) * ESCALA };
}
async function apontar(loc, pausa = 900) {
  const c = await centro(loc);
  gravacao?.eventos.push({ tipo: "mover", t: agora(), ...c });
  await loc.hover().catch(() => {});
  await esperar(pausa);
  return c;
}
async function clicar(loc, { pausa = 900, depois = 0 } = {}) {
  const c = await apontar(loc, pausa);
  gravacao?.eventos.push({ tipo: "clique", t: agora(), ...c });
  await loc.click();
  if (depois) await esperar(depois);
}
async function digitar(loc, texto, atraso = 55) {
  await clicar(loc, { pausa: 700 });
  await loc.pressSequentially(texto, { delay: atraso });
}
// Rolagem suave controlada (o site restaura a rolagem; aqui é uma animação de duração fixa).
async function rolar(alvoY, ms = 1600) {
  await page.evaluate(([y, ms]) => new Promise((r) => {
    const ini = scrollY, d = y - ini, t0 = performance.now();
    const passo = (t) => {
      const k = Math.min((t - t0) / ms, 1), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      scrollTo(0, ini + d * e);
      k < 1 ? requestAnimationFrame(passo) : r();
    };
    requestAnimationFrame(passo);
  }), [alvoY, ms]);
}
const topoDe = (sel, folga = 90) => page.evaluate(([s, f]) => document.querySelector(s).getBoundingClientRect().top + scrollY - f, [sel, folga]);
async function pronto(extra = 600) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForFunction(() => !/Carregando|Buscando|Verificando/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => {});
  await esperar(extra);
}
async function ir(rota, extra) {
  await page.goto(BASE + rota);
  await pronto(extra);
}
async function foto(nome, opcoes = {}) {
  await page.screenshot({ path: join(TELAS, `${nome}.png`), ...opcoes });
  console.log(`✓ telas/${nome}.png`);
}

// ---------- roteiro ----------
try {
  // Shot 1 · Prof. Rita entra e abre o registro (turma → assunto). Não envia.
  await ir("/professor/entrar", 800);
  await gravar("01-professor", async () => {
    await esperar(1000);
    await clicar(page.getByRole("button", { name: /Prof\. Rita/ }));
    await page.waitForURL(/\/professor$/); await pronto(700);
    await clicar(page.getByRole("link", { name: /2º EM/ }));
    await page.waitForURL(/turma=/); await pronto(700);
    await clicar(page.getByRole("link", { name: /Registrar assunto de hoje/ }));
    await page.waitForURL(/registrar=1/); await pronto(500);
    await digitar(page.locator('input[name="topico"]'), "Meiose I e crossing-over", 45);
    await esperar(400);
    await digitar(page.locator('textarea[name="resumo"]'), "Mostrei no quadro o par de homólogos trocando pedaços", 28);
    await apontar(page.getByRole("button", { name: "Registrar assunto" }), 1400);
  });

  // Shot 2 · Ana entra pela tela nova.
  await ir("/entrar", 1200);
  await foto("02-entrar");
  await gravar("02-entrar", async () => {
    await esperar(1800);
    await clicar(page.getByRole("button", { name: /Ana Lima/ }));
    await page.waitForURL(BASE + "/"); await pronto(1500);
  });

  // Shot 3 · Marcar: Biologia → sugestão do cronograma → dia e hora. Não confirma.
  await ir("/marcar", 600);
  await gravar("03-marcar", async () => {
    await esperar(800);
    await clicar(page.getByRole("link", { name: /^Biologia/ }));
    await page.waitForURL(/disciplina=/); await pronto(900);
    await clicar(page.getByRole("link", { name: /Meiose I e crossing-over/ }));
    await page.waitForURL(/tema=/); await pronto(700);
    const dia = page.locator('button[aria-label*="30 de novembro"], button[aria-label*="30/11"]').first();
    if (await dia.count()) await clicar(dia, { depois: 500 });
    const hora = page.getByRole("button", { name: /^17:00$/ }).first();
    if (await hora.count()) await clicar(hora, { depois: 500 });
    await apontar(page.getByRole("button", { name: /Confirmar aula/ }), 1500);
  });

  // Shot 4 · Minhas aulas com a aula preparada e o link do Meet.
  await ir("/minhas-aulas", 1000);
  await foto("04-minhas-aulas");

  // Shot 6 · Quadro se desenhando sozinho.
  // O quadro roda a 1280×720 (é o que o bot compartilha no Meet): contexto próprio a 150%.
  {
    const [ctxA, pageA, escalaA] = [ctx, page, ESCALA];
    ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5 });
    page = await ctx.newPage();
    ESCALA = 1.5;
    await gravar("06-quadro", async () => {
      await page.goto(BASE + "/quadro/teste?limpo=1&exemplo=0");
      await esperar(15000);
    });
    // Câmera do bot no Meet: /tutor/teste com o áudio de sílabas do painel mexendo a boca da coruja.
    await gravar("15-tutor", async () => {
      await page.goto(BASE + "/tutor/teste");
      await esperar(2500);
      await page.evaluate(() => {
        [...document.querySelectorAll("button")].find((b) => /sílabas/.test(b.textContent ?? ""))?.click();
        scrollTo(0, 0);
      });
      await esperar(12000);
    });
    await ctx.close();
    [ctx, page, ESCALA] = [ctxA, pageA, escalaA];
  }

  // Shots 7–9 · Página da aula de Meiose.
  await ir(`/aulas/${AULA}`, 1200);
  await page.evaluate(() => scrollTo(0, 0));
  await esperar(500);
  await gravar("07-aula", async () => {
    await esperar(1800);
    await rolar(await topoDe("#topicos"), 1600);
    await esperar(2600);
    await rolar(await topoDe("#resumo"), 1600);
    await esperar(2800);
  });
  await gravar("08-slides", async () => {
    await rolar(await topoDe("#slides", 70), 1200);
    await esperar(700);
    // Carrossel horizontal: avança slide a slide pelo próprio contêiner com rolagem.
    for (let i = 1; i <= 4; i++) {
      await page.evaluate((i) => {
        const sec = document.getElementById("slides");
        const trilho = [...sec.querySelectorAll("*")].find((e) => e.scrollWidth > e.clientWidth + 20 && getComputedStyle(e).overflowX !== "visible");
        const itens = trilho ? [...trilho.children] : [];
        const alvo = itens[i];
        if (trilho && alvo) trilho.scrollTo({ left: alvo.offsetLeft - trilho.offsetLeft - 8, behavior: "smooth" });
      }, i);
      await esperar(1700);
    }
  });
  await gravar("09-conversa", async () => {
    await rolar(await topoDe("#conversa", 90), 1000);
    await esperar(500);
    const caixa = page.locator("#conversa textarea").first();
    await digitar(caixa, "o que é crossing-over?", 70);
    await clicar(page.locator("#conversa").getByRole("button", { name: /Perguntar/ }).last());
    await esperar(1500);
    // Espera a resposta do Sapio terminar: texto depois da pergunta para de crescer por 2,5 s.
    let antes = "", parado = 0;
    for (let i = 0; i < 90 && parado < 5; i++) {
      await esperar(500);
      const txt = await page.locator("#conversa").innerText();
      const resp = txt.split("o que é crossing-over?").pop() ?? "";
      parado = resp.length > 120 && txt === antes ? parado + 1 : 0;
      antes = txt;
    }
    await esperar(1500);
  });
  await foto("09-conversa-final");

  // Shots extras · Meu progresso (métricas da Ana) e Redação (correção ENEM).
  await ir("/progresso", 1200);
  await foto("13-progresso");
  await gravar("13-progresso", async () => {
    await esperar(1500);
    await rolar(420, 2200);
    await esperar(1800);
  });
  await ir("/redacao", 1200);
  await foto("14-redacao");
  await gravar("14-redacao", async () => {
    await esperar(1500);
    await rolar(380, 2000);
    await esperar(1800);
  });

  // Shot 10 · Painel da Prof. Rita (o cookie dela já está no contexto).
  await ir(`/professor/painel?turma=${TURMA}`, 1200);
  await foto("10-painel");
  await gravar("10-painel", async () => {
    await esperar(1500);
    await rolar(await topoDe("main h2, main section", 40).catch(() => 250), 1800);
    await esperar(800);
    await rolar(560, 2200);
    await esperar(2500);
  });

  // Shot 11 · Área do responsável (o painel exige o link do WhatsApp; aqui é a entrada real).
  // Com RESPONSAVEL_LINK (o link de convite que o WhatsApp manda), entra e fotografa o painel da Ana.
  if (process.env.RESPONSAVEL_LINK) {
    await page.goto(process.env.RESPONSAVEL_LINK);
    await pronto(500);
    await page.getByRole("button").first().click();
    await page.waitForURL(/\/responsavel$/); await pronto(500);
    await ir("/responsavel/30000000-0000-4000-8000-000000000001", 1200);
  } else {
    await ir("/responsavel", 800);
  }
  await foto("11-responsavel");
} finally {
  await browser.close();
}
