import assert from "node:assert/strict";
import { test } from "node:test";
import "../quadro/carregar.mjs";

const { perguntasDeRevisao } = await import("../../src/whatsapp/revisao-espacada.ts");

test("revisão reaproveita duas checagens distintas e omite as respostas", () => {
  const plano = {
    roteiro: [
      { checagem: { pergunta: "  O que é a meiose? ", resposta_esperada: "Resposta privada" } },
      { checagem: { pergunta: "O QUE É A MEIOSE." } },
      null,
      { checagem: { pergunta: "Qual a diferença entre meiose I e II?" } },
    ],
  };
  assert.deepEqual(perguntasDeRevisao("meiose", plano, null), [
    "O que é a meiose?",
    "Qual a diferença entre meiose I e II?",
  ]);
});

test("revisão usa exercícios abertos de formatos antigos e completa com o tema", () => {
  const exercicios = {
    questoes: [
      { enunciado: "Qual letra está correta?", opcoes: ["A", "B"], gabarito: "A" },
      { pergunta: "Explique a separação dos homólogos.", resposta: "Resposta privada" },
    ],
  };
  assert.deepEqual(perguntasDeRevisao("meiose", null, exercicios), [
    "Explique a separação dos homólogos.",
    "Como você explicaria com suas palavras o que aprendeu sobre meiose?",
  ]);
});

test("revisão mantém duas perguntas sem plano ou exercícios", () => {
  assert.deepEqual(perguntasDeRevisao("variação\n  genética", {}, {}), [
    "Como você explicaria com suas palavras o que aprendeu sobre variação genética?",
    "Que exemplo ajuda a entender variação genética e por quê?",
  ]);
});
