// V17 · Regras puras do material. Rodar: cd web && node --test "tests/**/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LIMITE_BYTES,
  LIMITE_PACOTE,
  MAX_QUESTOES,
  bytesDe,
  detectarTipo,
  dividirEmPacotes,
  normalizarMaterial,
  validarArquivo,
} from "../../src/material/regras.ts";

const bytes = (...xs) => new Uint8Array(xs);
const ascii = (s) => new TextEncoder().encode(s);
const PDF = ascii("%PDF-1.4\n%âãÏÓ");
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13);
const JPEG = bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46);
const WEBP = new Uint8Array([...ascii("RIFF"), 0x24, 0, 0, 0, ...ascii("WEBPVP8 ")]);

test("detecta os quatro tipos pelo conteúdo", () => {
  assert.equal(detectarTipo(PDF), "application/pdf");
  assert.equal(detectarTipo(PNG), "image/png");
  assert.equal(detectarTipo(JPEG), "image/jpeg");
  assert.equal(detectarTipo(WEBP), "image/webp");
});

test("recusa tipo errado com 415, mesmo com nome de pdf", () => {
  for (const inicio of [ascii("ola, isto é texto"), ascii("GIF89a......"), ascii("PK\u0003\u0004docx"), bytes(), ascii("%PD")]) {
    const r = validarArquivo({ tamanho: 100, inicio });
    assert.equal(r.ok, false);
    assert.equal(r.status, 415);
    assert.equal(r.erro, "tipo_nao_aceito");
  }
});

test("tamanho: vazio é 400, acima de 10 MB é 413, no limite passa", () => {
  assert.equal(validarArquivo({ tamanho: 0, inicio: PDF }).status, 400);
  assert.equal(validarArquivo({ tamanho: LIMITE_BYTES + 1, inicio: PDF }).status, 413);
  assert.deepEqual(validarArquivo({ tamanho: LIMITE_BYTES, inicio: PDF }), { ok: true, tipo: "application/pdf" });
  assert.deepEqual(validarArquivo({ tamanho: 2048, inicio: JPEG }), { ok: true, tipo: "image/jpeg" });
});

const questaoIA = (n, extra = {}) => ({ numero: n, enunciado: `Quanto é ${n} + ${n}?`, alternativas: [], tem_figura: false, ...extra });

test("saída estruturada: rejeita lixo", () => {
  for (const lixo of [null, "texto", 42, [], {}, { titulo: "x" }, { titulo: "x", disciplina: "", questoes: "não" },
    { titulo: "x", disciplina: "", questoes: [{ numero: "1", enunciado: "a", alternativas: [], tem_figura: false }] },
    { titulo: "x", disciplina: "", questoes: [{ numero: 1, enunciado: "a", alternativas: [], tem_figura: "sim" }] }]) {
    assert.equal(normalizarMaterial(lixo), null, JSON.stringify(lixo));
  }
});

test("saída estruturada: sem questão (ou só enunciados vazios) vira null", () => {
  assert.equal(normalizarMaterial({ titulo: "Foto borrada", disciplina: "", questoes: [] }), null);
  assert.equal(normalizarMaterial({ titulo: "x", disciplina: "", questoes: [questaoIA(1, { enunciado: "   " })] }), null);
});

test("saída estruturada: corta em 20, tira vazios e mantém o contrato", () => {
  const m = normalizarMaterial({
    titulo: "  Prova de Matemática  ",
    disciplina: "",
    questoes: Array.from({ length: 27 }, (_, i) => questaoIA(i + 1, i === 1 ? { alternativas: ["A) 4", " ", "B) 5"], tem_figura: true } : {})),
  });
  assert.equal(m.titulo, "Prova de Matemática");
  assert.equal("disciplina" in m, false);
  assert.equal(m.questoes.length, MAX_QUESTOES);
  assert.deepEqual(m.questoes[0], { numero: 1, enunciado: "Quanto é 1 + 1?", tem_figura: false });
  assert.deepEqual(m.questoes[1], { numero: 2, enunciado: "Quanto é 2 + 2?", alternativas: ["A) 4", "B) 5"], tem_figura: true });
  assert.equal(m.questoes.at(-1).numero, 20);
});

test("saída estruturada: título vazio ganha padrão, disciplina vem quando existe, enunciado gigante é truncado", () => {
  const m = normalizarMaterial({ titulo: "", disciplina: "Física", questoes: [questaoIA(0, { enunciado: "x".repeat(10_000) })] });
  assert.equal(m.titulo, "Material da aula");
  assert.equal(m.disciplina, "Física");
  assert.equal(m.questoes[0].numero, 1);
  assert.ok(m.questoes[0].enunciado.length <= 4000);
  assert.ok(m.questoes[0].enunciado.endsWith("…"));
});

function remontar(pacotes) {
  const ordenados = [...pacotes].sort((a, b) => a.parte - b.parte);
  return { titulo: ordenados[0].titulo, questoes: ordenados.flatMap((p) => p.questoes) };
}

test("pacotes: material pequeno vai num pacote só, no formato do contrato", () => {
  const m = normalizarMaterial({ titulo: "Lista", disciplina: "", questoes: [questaoIA(1), questaoIA(2)] });
  const p = dividirEmPacotes(m, "abc");
  assert.equal(p.length, 1);
  assert.deepEqual(Object.keys(p[0]).sort(), ["id", "parte", "questoes", "tipo", "titulo", "total"]);
  assert.deepEqual(p[0], { tipo: "material", id: "abc", parte: 1, total: 1, titulo: "Lista", questoes: m.questoes });
});

test("pacotes: 20 questões longas (com acento) dividem em ≤ 12 KB e remontam igual", () => {
  const enunciado = "Uma célula diploide com 2n = 46 cromossomos passa pela meiose. Explique o que acontece. ".repeat(30);
  const m = normalizarMaterial({
    titulo: "Prova de Biologia — 2º bimestre",
    disciplina: "Biologia",
    questoes: Array.from({ length: 20 }, (_, i) => questaoIA(i + 1, { enunciado, alternativas: ["A) ação", "B) reação", "C) ênfase"] })),
  });
  const id = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
  const pacotes = dividirEmPacotes(m, id);
  assert.ok(pacotes.length > 1);
  for (const [i, p] of pacotes.entries()) {
    assert.ok(bytesDe(p) <= LIMITE_PACOTE, `pacote ${p.parte}: ${bytesDe(p)} bytes`);
    assert.equal(p.parte, i + 1);
    assert.equal(p.total, pacotes.length);
    assert.equal(p.id, id);
    assert.equal(p.tipo, "material");
  }
  const embaralhados = [...pacotes].reverse();
  assert.deepEqual(remontar(embaralhados), { titulo: m.titulo, questoes: m.questoes });
});

test("pacotes: questão que sozinha não cabe é truncada até caber", () => {
  const m = { titulo: "T", questoes: [{ numero: 1, enunciado: "ç".repeat(4000), alternativas: Array(10).fill("é".repeat(600)), tem_figura: false }] };
  const [p, ...resto] = dividirEmPacotes(m, "x");
  assert.equal(resto.length, 0);
  assert.ok(bytesDe(p) <= LIMITE_PACOTE, `${bytesDe(p)} bytes`);
  assert.ok(p.questoes[0].enunciado.endsWith("…"));
});
