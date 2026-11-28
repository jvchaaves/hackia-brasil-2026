// V20 · SVG rico do desenhista: a árvore que chega pelo canal é conferida de novo no site.
import "./carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { validarSvg, prefixarIds, propReact } = await import("../../src/quadro/svg-seguro.ts");
const { validarEvento } = await import("../../src/quadro/estado.ts");

test("árvore válida passa; atributo fora da lista e url externa caem", () => {
  const svg = ["svg", { viewBox: "0 0 400 300" },
    ["circle", { cx: "5", cy: 5, r: "3", fill: "url(#a)", onclick: "x()", style: "a" }],
    ["rect", { x: "1", fill: "url(https://mal)" }],
    ["text", { x: "1" }, "núcleo", "<b>"]];
  assert.deepEqual(validarSvg(svg), ["svg", { viewBox: "0 0 400 300" },
    ["circle", { cx: "5", cy: "5", r: "3", fill: "url(#a)" }], ["rect", { x: "1" }], ["text", { x: "1" }, "núcleo"]]);
});

test("elemento fora da lista, raiz que não é svg ou formato quebrado derrubam o desenho", () => {
  assert.equal(validarSvg(["svg", {}, ["script", {}]]), null);
  assert.equal(validarSvg(["svg", {}, ["foreignObject", {}]]), null);
  assert.equal(validarSvg(["g", {}]), null);
  assert.equal(validarSvg("<svg/>"), null);
});

test("ids de gradiente ganham prefixo, com as referências", () => {
  const n = prefixarIds(["svg", {}, ["linearGradient", { id: "g1" }], ["path", { fill: "url(#g1)" }]], "ilu-x");
  assert.deepEqual(n, ["svg", {}, ["linearGradient", { id: "ilu-x-g1" }], ["path", { fill: "url(#ilu-x-g1)" }]]);
  assert.equal(propReact("stroke-width"), "strokeWidth");
});

test("ilustração com svg entra pelo validarEvento; svg perigoso descarta só o elemento", () => {
  const ev = validarEvento({ tipo: "desenhar", elementos: [
    { id: "a", tipo: "ilustracao", conteudo: { descricao: "zigoto", svg: ["svg", { viewBox: "0 0 400 300" }, ["circle", { r: "9" }]] } },
    { id: "b", tipo: "ilustracao", conteudo: { descricao: "mal", svg: ["svg", {}, ["script", {}]] } },
  ] });
  assert.deepEqual(ev.elementos.map((e) => e.id), ["a"]);
});
