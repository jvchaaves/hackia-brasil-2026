// Cenário do mascote: evento `{ tipo: "cenario", fundo }` no tópico `mascote` e o crossfade.
// Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  animacaoDaCamada,
  FUNDOS,
  lerFundo,
  TRANSICAO_CENARIO_MS,
  trocarCenario,
  validarEventoCenario,
  validarEventoMascote,
} from "../../src/mascote/tipos.ts";

test("cenário válido para os cinco fundos, em objeto ou em texto JSON", () => {
  for (const fundo of FUNDOS) {
    assert.deepEqual(validarEventoCenario({ tipo: "cenario", fundo }), { v: 1, tipo: "cenario", fundo });
    assert.deepEqual(validarEventoCenario(JSON.stringify({ tipo: "cenario", fundo, v: 1 })), { v: 1, tipo: "cenario", fundo });
  }
});

test("cenário inválido: sem tipo, tipo errado, fundo fora da lista, lixo", () => {
  for (const bruto of [
    { fundo: "lousa" },
    { tipo: "estado", fundo: "lousa" },
    { tipo: "cenario", fundo: "praia" },
    { tipo: "cenario" },
    { tipo: "cenario", fundo: ["lousa"] },
    [{ tipo: "cenario", fundo: "lousa" }],
    "{quebrado",
    null,
    42,
  ]) {
    assert.equal(validarEventoCenario(bruto), null, JSON.stringify(bruto));
  }
});

test("o evento de estado continua igual e não é confundido com cenário", () => {
  assert.deepEqual(validarEventoMascote({ estado: "falando" }), { v: 1, tipo: "estado", estado: "falando" });
  assert.deepEqual(validarEventoMascote('{"v":1,"tipo":"estado","estado":"cuidado"}'), { v: 1, tipo: "estado", estado: "cuidado" });
  assert.equal(validarEventoMascote({ tipo: "cenario", fundo: "lousa" }), null);
  assert.equal(validarEventoCenario({ estado: "falando" }), null);
});

test("?fundo= continua valendo como padrão: fora da lista cai em nenhum", () => {
  assert.equal(lerFundo("biblioteca"), "biblioteca");
  assert.equal(lerFundo("x"), "nenhum");
  assert.equal(lerFundo(null), "nenhum");
});

test("trocarCenario: mesmo fundo não mexe, troca guarda a que sai e a que entra, no máximo duas", () => {
  const um = [{ fundo: "lousa", n: 0 }];
  assert.equal(trocarCenario(um, "lousa"), um);
  const dois = trocarCenario(um, "biblioteca");
  assert.deepEqual(dois, [{ fundo: "lousa", n: 0 }, { fundo: "biblioteca", n: 1 }]);
  assert.equal(trocarCenario(dois, "biblioteca"), dois);
  assert.deepEqual(trocarCenario(dois, "projetor"), [{ fundo: "biblioteca", n: 1 }, { fundo: "projetor", n: 2 }]);
  assert.deepEqual(trocarCenario([], "lousa"), [{ fundo: "lousa", n: 0 }]);
});

test("crossfade: a nova aparece por cima, o fundo antigo fica opaco embaixo e a mesa antiga some", () => {
  assert.equal(TRANSICAO_CENARIO_MS, 600);
  const parado = [{ fundo: "lousa", n: 0 }];
  assert.equal(animacaoDaCamada(parado, 0, "atras"), null);
  const troca = [{ fundo: "biblioteca", n: 0 }, { fundo: "lousa", n: 1 }];
  assert.equal(animacaoDaCamada(troca, 1, "atras"), "entra");
  assert.equal(animacaoDaCamada(troca, 1, "frente"), "entra");
  assert.equal(animacaoDaCamada(troca, 0, "atras"), null);
  assert.equal(animacaoDaCamada(troca, 0, "frente"), "sai");
  const paraNenhum = [{ fundo: "lousa", n: 0 }, { fundo: "nenhum", n: 1 }];
  assert.equal(animacaoDaCamada(paraNenhum, 0, "atras"), "sai");
});
