import "./carregar.mjs";
// Testes da lógica pura do quadro. Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
const { aplicarEvento, estadoInicial, validarEvento, retanguloDaArea, MAX_ELEMENTOS } = await import("../../src/quadro/estado.ts");
const { compilarExpressao } = await import("../../src/quadro/expressao.ts");
const { texParaHtml } = await import("../../src/quadro/tex.ts");

const texto = (id, area) => ({ id, tipo: "texto", conteudo: { texto: id }, ...(area ? { area } : {}) });
const desenhar = (...elementos) => ({ v: 1, tipo: "desenhar", elementos });
const ids = (e) => e.elementos.map((x) => x.elemento.id);

test("título vai para o topo e texto preenche a grade em ordem", () => {
  let e = aplicarEvento(estadoInicial(), desenhar({ id: "t", tipo: "titulo", conteudo: { texto: "Meiose" } }, texto("a"), texto("b")));
  assert.deepEqual(e.elementos.map((x) => x.area), ["topo", "sup_esq", "sup_centro"]);
});

test("área ocupada: o novo substitui o antigo", () => {
  let e = aplicarEvento(estadoInicial(), desenhar(texto("a", "esquerda")));
  e = aplicarEvento(e, desenhar(texto("b", "inf_esq")));
  assert.deepEqual(ids(e), ["b"]);
});

test("nunca passa de 6 elementos visíveis e o título fica", () => {
  let e = aplicarEvento(estadoInicial(), desenhar({ id: "t", tipo: "titulo", conteudo: { texto: "x" } }));
  for (let i = 0; i < 10; i++) e = aplicarEvento(e, desenhar(texto(`e${i}`)));
  const principais = e.elementos.filter((x) => x.area);
  assert.ok(principais.length <= MAX_ELEMENTOS);
  assert.ok(ids(e).includes("t"));
  assert.ok(ids(e).includes("e9"));
});

test("seta e destaque somem quando o alvo some", () => {
  let e = aplicarEvento(estadoInicial(), desenhar(texto("a"), texto("b"), { id: "s", tipo: "seta", conteudo: { de: "a", para: "b" } }));
  e = aplicarEvento(e, { v: 1, tipo: "destacar", id: "b" });
  assert.equal(e.elementos.length, 4);
  e = aplicarEvento(e, { v: 1, tipo: "remover", ids: ["b"] });
  assert.deepEqual(ids(e), ["a"]);
});

test("seq repetido é ignorado; estado_completo reinicia", () => {
  let e = aplicarEvento(estadoInicial(), { ...desenhar(texto("a")), seq: 5 });
  e = aplicarEvento(e, { ...desenhar(texto("b")), seq: 5 });
  assert.deepEqual(ids(e), ["a"]);
  e = aplicarEvento(e, { v: 1, tipo: "estado_completo", seq: 0, elementos: [texto("z")] });
  assert.deepEqual(ids(e), ["z"]);
  e = aplicarEvento(e, { ...desenhar(texto("y")), seq: 1 });
  assert.deepEqual(ids(e), ["z", "y"]);
});

test("validarEvento descarta lixo sem derrubar o resto", () => {
  assert.equal(validarEvento("{nao é json"), null);
  assert.equal(validarEvento({ tipo: "explodir" }), null);
  const ev = validarEvento(JSON.stringify(desenhar(texto("ok"), { id: "x", tipo: "video" }, { tipo: "texto" })));
  assert.equal(ev.elementos.length, 1);
  const semArea = validarEvento(desenhar({ id: "q", tipo: "texto", conteudo: {}, area: "lua" }));
  assert.equal(semArea.elementos[0].area, undefined);
});

test("grade cabe em 1280×720", () => {
  for (const a of ["topo", "inf_dir", "direita", "inferior"]) {
    const r = retanguloDaArea(a);
    assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.w <= 1280 && r.y + r.h <= 720, a);
  }
});

test("expressões", () => {
  const casos = [["y = x^2 - 4", 3, 5], ["2x+1", 2, 5], ["-x^2", 3, -9], ["3(x+1)", 1, 6], ["sqrt(x)", 9, 3], ["sen(pi/2)", 0, 1], ["x^-1", 4, 0.25], ["2^x", 3, 8]];
  for (const [src, x, esperado] of casos) assert.ok(Math.abs(compilarExpressao(src)(x) - esperado) < 1e-9, src);
  assert.throws(() => compilarExpressao("x +"));
  assert.throws(() => compilarExpressao("alert(1)"));
});

test("TeX", () => {
  const h = texParaHtml("\\Delta = b^2 - 4ac");
  assert.match(h, /Δ/);
  assert.match(h, /<sup>2<\/sup>/);
  assert.match(texParaHtml("x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}"), /tex-frac/);
  assert.doesNotMatch(texParaHtml("<script>"), /<script>/);
});
