// Exporta o mascote estático a partir do componente (web/src/mascote/MascoteSvg.tsx + mascote.css).
// A coruja vem de web/public/mascote/tutor-base.png, embutida em base64 em cada SVG avulso.
// Uso, da raiz do repo: node web/scripts/exportar-mascote.mjs
// Não precisa do servidor de dev nem de pacote novo: usa typescript, react-dom/server e next/og
// que já estão em web/node_modules. Rode de novo sempre que o desenho mudar (M6).
//
// Saída em web/public/mascote/:
//   mascote-<estado>.svg (6 estados, boca em repouso, CSS do mascote embutido num <style>)
//   mascote-64.png, mascote-256.png, mascote-512.png (estado "parado")

import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const WEB = join(dirname(fileURLToPath(import.meta.url)), "..");
const RAIZ = join(WEB, "..");
const ORIGEM = join(WEB, "src", "mascote");
const SAIDA = join(WEB, "public", "mascote");
// Dentro de web/ para react, react-dom e next resolverem de web/node_modules.
const TMP = join(WEB, "scripts", ".tmp-export");
const TAMANHO_SVG = 512;
const TAMANHOS_PNG = [64, 256, 512];

const require = createRequire(join(WEB, "package.json"));
const ts = require("typescript");

/** Transpila um .ts/.tsx do mascote para CommonJS no diretório temporário (sem checar tipos). */
function transpilar(arquivo, destino) {
  const fonte = readFileSync(join(ORIGEM, arquivo), "utf8")
    // O Node não importa CSS; o CSS entra depois, embutido no <style>.
    .replace(/^\s*import\s+["']\.\/mascote\.css["'];?\s*$/m, "");
  const { outputText } = ts.transpileModule(fonte, {
    fileName: arquivo,
    compilerOptions: {
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  });
  writeFileSync(join(TMP, destino), outputText);
}

/** Tira comentários e divide o CSS em blocos de nível superior: [seletor ou @regra, corpo]. */
function blocos(css) {
  const limpo = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const saida = [];
  let i = 0;
  while (i < limpo.length) {
    const a = limpo.indexOf("{", i);
    if (a < 0) break;
    let nivel = 1;
    let j = a + 1;
    while (j < limpo.length && nivel) {
      if (limpo[j] === "{") nivel++;
      else if (limpo[j] === "}") nivel--;
      j++;
    }
    saida.push([limpo.slice(i, a).trim(), limpo.slice(a + 1, j - 1)]);
    i = j;
  }
  return saida;
}

/** Primeiro valor de cada variável (--nome: valor;) fora de @regras, ou seja, o do .msc-mascote base. */
function lerVariaveis(css) {
  const vars = {};
  for (const [seletor, corpo] of blocos(css)) {
    if (seletor.startsWith("@")) continue;
    for (const [, nome, valor] of corpo.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) vars[nome] ??= valor.replace(/!important/, "").trim();
  }
  return vars;
}

/** Troca var(--x) e var(--x, padrão) pelo valor. */
function achatar(texto, vars) {
  return texto.replace(/var\(\s*--([\w-]+)\s*(?:,\s*([^)]+))?\)/g, (m, nome, padrao) => vars[nome] ?? padrao?.trim() ?? m);
}

/** `.a :is(.b, .c) d` vira `.a .b d, .a .c d` (um nível, que é o que o mascote.css usa). */
function expandirIs(seletor) {
  return seletor.split(/,(?![^(]*\))/).flatMap((parte) => {
    const m = parte.match(/^([\s\S]*?):is\(([^)]*)\)([\s\S]*)$/);
    return m ? m[2].split(",").map((x) => `${m[1]}${x.trim()}${m[3]}`.trim()) : [parte.trim()];
  });
}

/**
 * CSS só para o PNG. O renderizador do next/og (resvg) entende CSS simples: com @property, :is(),
 * :has() ou @keyframes ele descarta o <style> e o mascote sai preto. Então: sem @regras nem :has(),
 * :is() expandido, sem var(), sem animação nem transição. `transform` de CSS também sai (o resvg não
 * aplica); escala zero vira opacity: 0, que é o efeito dela em repouso (interior do bico fechado).
 */
function cssParaPng(css, vars) {
  const IGNORAR = /^(animation|transition|transform-box|transform-origin|--)/;
  let saida = "";
  for (const [seletor, corpo] of blocos(css)) {
    if (seletor.startsWith("@") || seletor.includes(":has(")) continue;
    const decl = [];
    for (const bruto of corpo.split(";")) {
      const d = bruto.trim().replace(/\s*!important/, "");
      if (!d || IGNORAR.test(d)) continue;
      if (/^transform\s*:/.test(d)) {
        if (/scale[XY]?\(\s*0\s*[,)]/.test(d)) decl.push("opacity: 0");
        continue;
      }
      decl.push(achatar(d, vars));
    }
    if (decl.length) saida += `${expandirIs(seletor).join(", ")} { ${decl.join("; ")}; }\n`;
  }
  return saida;
}

function hash(buf) {
  return createHash("sha256").update(buf).digest("hex").slice(0, 12);
}

const gerados = [];
function gravar(nome, conteudo) {
  const caminho = join(SAIDA, nome);
  writeFileSync(caminho, conteudo);
  const buf = typeof conteudo === "string" ? Buffer.from(conteudo, "utf8") : conteudo;
  gerados.push(`${relative(RAIZ, caminho).replaceAll("\\", "/")}  ${buf.length} bytes  sha256:${hash(buf)}`);
}

async function main() {
  rmSync(TMP, { recursive: true, force: true });
  mkdirSync(TMP, { recursive: true });
  mkdirSync(SAIDA, { recursive: true });

  try {
    transpilar("tipos.ts", "tipos.js");
    transpilar("MascoteSvg.tsx", "MascoteSvg.js");
    // Os require relativos ("./tipos") resolvem para os .js do TMP; os de pacote, de web/node_modules.
    const requireTmp = createRequire(join(TMP, "entrada.js"));
    const { MascoteSvg, IMAGEM_TUTOR } = requireTmp("./MascoteSvg.js");
    // A coruja é uma imagem (public/mascote/tutor-base.png): nos SVGs avulsos ela vai embutida em base64.
    const imagemBase64 = IMAGEM_TUTOR
      ? `data:image/png;base64,${readFileSync(join(WEB, "public", IMAGEM_TUTOR)).toString("base64")}`
      : null;
    const embutirImagem = (markup) =>
      imagemBase64
        ? markup
            // a boca falante (mandíbula e bico de cima recortados da imagem) é invisível em repouso: sai do arquivo
            .replace(/<g class="msc-bocaFala">[\s\S]*?<\/g><image[^>]*?(?:\/>|><\/image>)<\/g>/, "")
            .replaceAll(`href="${IMAGEM_TUTOR}"`, `href="${imagemBase64}"`)
        : markup;
    const { ESTADOS } = requireTmp("./tipos.js");
    const React = requireTmp("react");
    const { renderToStaticMarkup } = requireTmp("react-dom/server");

    const css = readFileSync(join(ORIGEM, "mascote.css"), "utf8").trim();
    if (css.includes("]]>")) throw new Error("mascote.css contém ']]>' e quebraria o CDATA do <style>");
    const vars = lerVariaveis(css);

    const svgs = {};
    for (const estado of ESTADOS) {
      // Sem obterBoca: o useEffect não roda no SSR, então a boca fica em repouso.
      const markup = embutirImagem(renderToStaticMarkup(React.createElement(MascoteSvg, { estado, tamanho: TAMANHO_SVG })));
      const abertura = markup.match(/^<svg\b[^>]*>/);
      if (!abertura) throw new Error(`o componente não renderizou um <svg> no estado "${estado}"`);
      let tag = abertura[0];
      if (!/\sxmlns=/.test(tag)) tag = tag.replace(/^<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');
      // As variáveis ficam em .msc-mascote, que é o próprio <svg>: o CSS funciona como está.
      const svg = `<?xml version="1.0" encoding="UTF-8"?>\n${tag}<style><![CDATA[\n${css}\n]]></style>${markup.slice(abertura[0].length)}\n`;
      svgs[estado] = svg;
      gravar(`mascote-${estado}.svg`, svg);
    }

    // PNG do "parado" via ImageResponse (satori + resvg, já vem com o Next), com o CSS simplificado.
    const { ImageResponse } = requireTmp("next/og");
    const estilo = `<style>${cssParaPng(css, vars)}</style>`;
    const plano = achatar(svgs.parado.replace(/^<\?xml[^>]*>\n/, "").replace(/<style>[\s\S]*?<\/style>/, () => estilo), vars);
    for (const px of TAMANHOS_PNG) {
      const svgPx = plano.replace(/(<svg\b[^>]*?)\swidth="\d+"\s+height="\d+"/, `$1 width="${px}" height="${px}"`);
      const src = `data:image/svg+xml;base64,${Buffer.from(svgPx, "utf8").toString("base64")}`;
      const elemento = React.createElement(
        "div",
        { style: { width: px, height: px, display: "flex", background: "transparent" } },
        React.createElement("img", { src, width: px, height: px }),
      );
      const resposta = new ImageResponse(elemento, { width: px, height: px });
      gravar(`mascote-${px}.png`, Buffer.from(await resposta.arrayBuffer()));
    }
  } finally {
    rmSync(TMP, { recursive: true, force: true });
  }

  console.log(`mascote exportado (${gerados.length} arquivos):`);
  for (const linha of gerados) console.log(`  ${linha}`);
}

main().catch((erro) => {
  console.error("falhou ao exportar o mascote:", erro);
  process.exitCode = 1;
});
