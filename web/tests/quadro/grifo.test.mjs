// V19 · TrechoRedacao: grifo literal único, escape, competência sem invenção, original × reescrita.
// Rodar da raiz: node --test web/tests/quadro/grifo.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";
import ts from "typescript";

// .tsx (e o .ts de src/redacao, que usa parameter property) passam pelo compilador do TypeScript; CSS vira módulo vazio.
registerHooks({
  resolve(especificador, contexto, proximo) {
    try {
      return proximo(especificador, contexto);
    } catch (erro) {
      if (!especificador.startsWith(".") || /\.[cm]?[jt]sx?$/.test(especificador)) throw erro;
      for (const ext of [".ts", ".tsx"]) {
        try { return proximo(`${especificador}${ext}`, contexto); } catch {}
      }
      throw erro;
    }
  },
  load(url, contexto, proximo) {
    if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
    if (url.startsWith("file:") && /\/web\/src\/.*\.tsx?$/.test(url)) {
      const { outputText } = ts.transpileModule(readFileSync(fileURLToPath(url), "utf8"), {
        compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      });
      return { format: "module", source: outputText, shortCircuit: true };
    }
    return proximo(url, contexto);
  },
});

const { createElement } = await import("react");
const { renderToStaticMarkup } = await import("react-dom/server");
const { TrechoRedacao, localizarGrifo, lerCompetencia, ajustarEscala } = await import("../../src/quadro/TrechoRedacao.tsx");

const html = (props) => renderToStaticMarkup(createElement(TrechoRedacao, props));
const marcas = (h) => [...h.matchAll(/<mark[^>]*>([\s\S]*?)<\/mark>/g)].map((m) => m[1]);
const semSr = (h) => h.replace(/<span class="qd-rd-sr">[^<]*<\/span>/g, "");
const desescapar = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&");
/** Texto do parágrafo original, sem tags nem marcadores de leitor de tela. */
const paragrafoOriginal = (h) => {
  const m = /data-autoria="original"[\s\S]*?<p class="qd-rd-texto">([\s\S]*?)<\/p>/.exec(semSr(h));
  return m ? desescapar(m[1].replace(/<[^>]+>/g, "")) : null;
};

const PARAGRAFO =
  "A educação é a base da sociedade. Portanto, investir em escolas transforma o futuro.\nAlém disso, o Estado deve agir já.";

test("ocorrência única: um grifo exato e o parágrafo inteiro intacto", () => {
  const h = html({ texto: PARAGRAFO, grifo: "investir em escolas", competencia: 3 });
  assert.deepEqual(marcas(h), ["investir em escolas"]);
  assert.equal(paragrafoOriginal(h), PARAGRAFO);
  assert.match(h, /data-grifo="marcado"/);
  assert.match(h, /\[início do trecho grifado\][\s\S]*<mark[\s\S]*\[fim do trecho grifado\]/);
});

test("trecho repetido: não grifa nenhuma das ocorrências e avisa", () => {
  const texto = "O jovem lê. O jovem escreve.";
  const h = html({ texto, grifo: "O jovem", competencia: 1 });
  assert.equal(marcas(h).length, 0);
  assert.match(h, /data-grifo="repetido"/);
  assert.match(h, /aparece mais de uma vez/);
  assert.equal(paragrafoOriginal(h), texto);
});

test("ocorrências sobrepostas contam como repetição", () => {
  assert.deepEqual(localizarGrifo("aaa", "aa"), { estado: "repetido" });
  assert.deepEqual(localizarGrifo("abc", "b"), { estado: "marcado", inicio: 1, fim: 2 });
});

test("trecho ausente ou só parecido: não grifa por aproximação", () => {
  for (const grifo of ["investir nas escolas", "INVESTIR EM ESCOLAS", "investir  em escolas"]) {
    const h = html({ texto: PARAGRAFO, grifo, competencia: 2 });
    assert.equal(marcas(h).length, 0, grifo);
    assert.match(h, /data-grifo="ausente"/);
    assert.match(h, /não aparece exatamente/);
    assert.equal(paragrafoOriginal(h), PARAGRAFO);
  }
});

test("grifo vazio ou só espaço: nenhum grifo, nenhum aviso", () => {
  for (const grifo of ["", "   ", undefined, null, 42]) {
    const h = html({ texto: PARAGRAFO, grifo, competencia: 2 });
    assert.equal(marcas(h).length, 0);
    assert.match(h, /data-grifo="sem_grifo"/);
    assert.doesNotMatch(h, /qd-rd-aviso/);
  }
});

test("caracteres especiais de regex são literais", () => {
  const texto = "Custo (a+b)? cai. Mas a+b sobe.";
  assert.deepEqual(marcas(html({ texto, grifo: "(a+b)?", competencia: 4 })), ["(a+b)?"]);
  assert.equal(marcas(html({ texto, grifo: "a.b", competencia: 4 })).length, 0);
});

test("HTML do canal é escapado: nada vira tag", () => {
  const texto = 'Antes <img src=x onerror="alert(1)"> meio <b>grifo</b> fim <script>x()</script>';
  const h = html({
    texto,
    grifo: "<b>grifo</b>",
    competencia: { numero: 1, comentario: "<i>ok</i>" },
    revisao: "<svg onload=alert(2)>",
  });
  assert.doesNotMatch(h, /<(img|b|script|svg|i)[\s>]/);
  assert.deepEqual(marcas(h), ["&lt;b&gt;grifo&lt;/b&gt;"]);
  assert.equal(paragrafoOriginal(h), texto);
  assert.match(h, /&lt;svg onload=alert\(2\)&gt;/);
});

test("competência: só 1 a 5 com o nome oficial; nota nunca aparece; nada inventado", () => {
  assert.deepEqual(lerCompetencia(3), { numero: "3", comentario: "" });
  assert.deepEqual(lerCompetencia("C5"), { numero: "5", comentario: "" });
  assert.deepEqual(lerCompetencia("Competência 2"), { numero: "2", comentario: "" });
  assert.deepEqual(lerCompetencia({ competencia: "4", comentario: "  Use conectivos.  " }), { numero: "4", comentario: "Use conectivos." });
  for (const invalida of [0, 6, 2.5, "7", "foo", null, undefined, [], {}, { numero: 9 }]) {
    assert.equal(lerCompetencia(invalida).numero, null, JSON.stringify(invalida));
  }

  const h = html({ texto: PARAGRAFO, grifo: "Portanto", competencia: { numero: 4, nota: 120, comentario: "Varie os conectivos." } });
  assert.match(h, /Competência 4 · Coesão por mecanismos linguísticos/);
  assert.match(h, /Comentário da competência 4: <\/span>Varie os conectivos\./);
  assert.doesNotMatch(h, /120/);

  const desconhecida = html({ texto: PARAGRAFO, grifo: "Portanto", competencia: "Competência da criatividade" });
  assert.match(desconhecida, /Competência não identificada/);
  assert.doesNotMatch(desconhecida, /criatividade/);
  assert.doesNotMatch(desconhecida, /TutorIA|nota/i);
});

test("original e reescrita rotulados como do aluno, lado a lado", () => {
  const revisao = "Portanto, investir em escolas públicas de tempo integral transforma o futuro do país.";
  const h = html({ texto: PARAGRAFO, grifo: "investir em escolas", competencia: 2, revisao });
  assert.match(h, /data-autoria="original"[^>]*><h3 class="qd-rd-rotulo">Original do aluno<\/h3>/);
  assert.match(h, /data-autoria="reescrita" data-pendente="false"><h3 class="qd-rd-rotulo">Reescrita do aluno<\/h3><p class="qd-rd-texto">Portanto, investir em escolas públicas/);
  // o grifo fica só no original; a reescrita é texto puro
  assert.equal(marcas(h).length, 1);
  assert.equal(paragrafoOriginal(h), PARAGRAFO);
});

test("sem reescrita ainda: placeholder, sem inventar texto", () => {
  for (const revisao of [undefined, "", "   ", 5]) {
    const h = html({ texto: PARAGRAFO, grifo: "Portanto", competencia: 2, revisao });
    assert.match(h, /data-pendente="true"/);
    assert.match(h, /Ainda sem reescrita\./);
  }
});

test("vazio e entradas fora do tipo não quebram", () => {
  for (const texto of ["", "  \n ", undefined, null, 42, { a: 1 }]) {
    const h = html({ texto, grifo: "x", competencia: Symbol("c") });
    assert.match(h, /Sem parágrafo da redação para mostrar\./);
    assert.doesNotMatch(h, /<mark/);
  }
});

test("texto longo vai inteiro para o DOM (nada truncado)", () => {
  const longo = Array.from({ length: 120 }, (_, i) => `Frase número ${i} do parágrafo longo.`).join(" ") + " FIM-ÚNICO";
  const h = html({ texto: longo, grifo: "FIM-ÚNICO", competencia: 1, revisao: longo.replace("FIM-ÚNICO", "FIM-REESCRITO") });
  assert.equal(paragrafoOriginal(h), longo);
  assert.match(h, /FIM-REESCRITO<\/p>/);
  assert.deepEqual(marcas(h), ["FIM-ÚNICO"]);
});

/** Caixa falsa: o conteúdo ocupa `necessario * escala` px numa caixa de `altura` px. */
function caixaFalsa(altura, necessario) {
  const props = {};
  return {
    dataset: {},
    style: { setProperty: (k, v) => (props[k] = Number(v)) },
    get clientHeight() { return altura; },
    get clientWidth() { return 1000; },
    get scrollWidth() { return 1000; },
    get scrollHeight() { return Math.max(altura, Math.ceil(necessario * props["--rd-escala"])); },
    props,
  };
}

test("ajuste de escala: cabe em 1; texto grande encolhe até caber; só marca transbordo abaixo do mínimo", () => {
  const cabeInteiro = caixaFalsa(250, 200);
  assert.equal(ajustarEscala(cabeInteiro), 1);
  assert.equal(cabeInteiro.dataset.transborda, "false");

  const grande = caixaFalsa(250, 400);
  const e = ajustarEscala(grande);
  assert.ok(e < 1 && e >= 0.45, String(e));
  assert.ok(400 * e <= 251, `não coube: ${400 * e}`);
  assert.ok(400 * e > 250 * 0.95, `encolheu demais: ${e}`);
  assert.equal(grande.dataset.transborda, "false");
  assert.equal(grande.props["--rd-escala"], e);

  const enorme = caixaFalsa(250, 2000);
  assert.equal(ajustarEscala(enorme), 0.45);
  assert.equal(enorme.dataset.transborda, "true");

  const semMedida = caixaFalsa(0, 500);
  assert.equal(ajustarEscala(semMedida), 1);
  assert.equal(semMedida.dataset.transborda, "false");
});

test("CSS: sem fonte nova, sem URL externa, preserva quebras, imprime sem cortar", () => {
  const css = readFileSync(new URL("../../src/quadro/trecho-redacao.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /@font-face|@import|url\(/);
  for (const [, valor] of css.matchAll(/font-family:\s*([^;]+);/g)) assert.equal(valor.trim(), "inherit");
  assert.match(css, /\.qd-rd-texto\s*\{[^}]*white-space:\s*pre-line/);
  assert.match(css, /@media print\s*\{[\s\S]*overflow:\s*visible/);
  assert.match(css, /forced-colors/);
});
