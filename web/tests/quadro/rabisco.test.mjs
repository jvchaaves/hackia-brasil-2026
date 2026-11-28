// Testes do traço "feito à mão". Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aleatorio, caixaMao, elipseMao, linhaMao, manchaMao, poligonoMao, rotacaoNatural, setaMao, sublinhadoMao,
} from "../../src/quadro/rabisco.ts";

const PATH_VALIDO = /^M[-\d.]+,[-\d.]+( [MQCLZ][-\d., ]*)*( Z)?$/;

test("mesma semente gera o mesmo traço (o bot e a aba de teste desenham igual)", () => {
  assert.equal(elipseMao(50, 50, 40, 30, aleatorio("d1")), elipseMao(50, 50, 40, 30, aleatorio("d1")));
  assert.notEqual(elipseMao(50, 50, 40, 30, aleatorio("d1")), elipseMao(50, 50, 40, 30, aleatorio("d2")));
});

test("todos os geradores devolvem paths SVG sem NaN", () => {
  const r = aleatorio("x");
  const paths = [
    linhaMao(0, 0, 100, 0, r),
    linhaMao(5, 5, 5, 5, r), // comprimento zero não pode virar NaN
    poligonoMao([[0, 0], [100, 0], [100, 100]], r),
    elipseMao(10, 10, 5, 5, r),
    caixaMao(0, 0, 200, 70, r),
    manchaMao(0, 0, 10, 10, r),
    sublinhadoMao(0, 100, 10, r),
    setaMao([0, 0], [100, 50], r).corpo,
    setaMao([0, 0], [0, 0], r).ponta,
  ];
  for (const d of paths) {
    assert.ok(!d.includes("NaN"), d);
    for (const parte of d.split(/ (?=M)/)) assert.match(parte, PATH_VALIDO);
  }
});

test("seta termina exatamente no alvo e o lado fixo é respeitado", () => {
  const s1 = setaMao([0, 0], [100, 0], aleatorio("s"), 0.2, 1);
  const s2 = setaMao([0, 0], [100, 0], aleatorio("s"), 0.2, -1);
  assert.match(s1.corpo, / 100,0$/);
  assert.ok(s1.meio[1] > 0 && s2.meio[1] < 0);
});

test("rotação natural fica dentro do limite", () => {
  for (const id of ["t1", "x1", "g1", "abc", ""]) assert.ok(Math.abs(rotacaoNatural(id, 0.9)) <= 0.9);
});
