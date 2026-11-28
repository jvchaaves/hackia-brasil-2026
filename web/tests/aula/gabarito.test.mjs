// T47 · correção de múltipla escolha: só uma alternativa é a certa.
// Rodar de web/: node --test "tests/**/*.test.mjs"
import "../chamada/carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { gabaritoCorreto } = await import("../../src/components/aula/artefatos.ts");

const ALTERNATIVAS = ["Mitose", "Meiose I", "Meiose II", "Interfase"];
const questao = (gabarito, alternativas = ALTERNATIVAS) => ({
  numero: 2, tipo: "multipla_escolha", enunciado: "Em que divisão os homólogos se separam?",
  alternativas, gabarito, explicacao: "", duvida_relacionada: "",
});
/** Quais alternativas a tela pintaria de verde para esse gabarito. */
const certas = (gabarito, alternativas = ALTERNATIVAS) => alternativas.filter((alt) => gabaritoCorreto(alt, questao(gabarito, alternativas)));

test("gabarito 'Meiose I' não aceita 'Meiose II' (uma alternativa contém a outra)", () => {
  assert.equal(gabaritoCorreto("Meiose II", questao("Meiose I")), false);
  assert.equal(gabaritoCorreto("Meiose I", questao("Meiose I")), true);
  assert.deepEqual(certas("Meiose I"), ["Meiose I"]);
  assert.deepEqual(certas("Meiose II"), ["Meiose II"]);
});

test("gabarito idêntico à alternativa ignora caixa, acento e espaços", () => {
  assert.equal(gabaritoCorreto("  meiose   i ", questao("MEIOSE I")), true);
  assert.equal(gabaritoCorreto("Intérfase", questao("interfase")), true);
});

test("gabarito só com a letra aponta para a alternativa", () => {
  assert.deepEqual(certas("b"), ["Meiose I"]);
  assert.deepEqual(certas("C"), ["Meiose II"]);
  assert.equal(gabaritoCorreto("b", questao("b")), true);
  assert.deepEqual(certas("e"), []);
});

test("gabarito com letra e texto ('b) Meiose I') marca só a alternativa b", () => {
  for (const g of ["b) Meiose I", "B. Meiose I", "b - Meiose I", "b) Meiose I, porque os homólogos se separam"]) {
    assert.deepEqual(certas(g), ["Meiose I"], g);
  }
  assert.deepEqual(certas("c) Meiose II"), ["Meiose II"]);
});

test("gabarito com texto extra escolhe a alternativa inteira, não a que é só um pedaço", () => {
  assert.deepEqual(certas("Meiose I, na anáfase I"), ["Meiose I"]);
  assert.deepEqual(certas("Na Meiose II, quando as cromátides se separam"), ["Meiose II"]);
  assert.deepEqual(certas("Meiose"), [], "gabarito ambíguo não pinta duas alternativas");
  assert.deepEqual(certas("23", ["46 cromossomos", "23 cromossomos", "92 cromossomos"]), ["23 cromossomos"]);
});

test("resposta errada, vazia ou fora das alternativas é recusada", () => {
  assert.equal(gabaritoCorreto("Mitose", questao("Meiose I")), false);
  assert.equal(gabaritoCorreto("Na meiose II", questao("Meiose I")), false);
  assert.equal(gabaritoCorreto("", questao("Meiose I")), false);
  assert.equal(gabaritoCorreto("Meiose I", questao("")), false);
});

test("questão sem alternativas compara só o texto (com ou sem prefixo de letra)", () => {
  assert.equal(gabaritoCorreto("23", questao("23", [])), true);
  assert.equal(gabaritoCorreto("23", questao("b) 23", [])), true);
  assert.equal(gabaritoCorreto("2", questao("23", [])), false);
});
