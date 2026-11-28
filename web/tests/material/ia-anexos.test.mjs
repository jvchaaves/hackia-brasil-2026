// V17 · Adaptador de IA com anexo: Ollama não lê arquivo, então nunca é chamado com anexo.
// src/ia/tipos.ts usa parameter property (o node não tira só os tipos): aqui os .ts de src/ia
// são transformados com stripTypeScriptTypes(mode: "transform") antes de carregar.
import "../chamada/carregar.mjs";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

registerHooks({
  load(url, contexto, proximo) {
    if (url.startsWith("file:") && /\/src\/ia\/[^/]+\.ts$/.test(url)) {
      const fonte = readFileSync(fileURLToPath(url), "utf8");
      return { format: "module", source: stripTypeScriptTypes(fonte, { mode: "transform" }), shortCircuit: true };
    }
    return proximo(url, contexto);
  },
});

delete process.env.ANTHROPIC_API_KEY;
delete process.env.OPENAI_API_KEY;
delete process.env.AI_PROVIDER;
const { gerar, leAnexos, ordemProvedores } = await import("../../src/ia/index.ts");

test("só Claude e OpenAI leem anexo", () => {
  assert.deepEqual(ordemProvedores().filter((p) => p.aceitaAnexos).map((p) => p.nome), ["anthropic", "openai"]);
});

test("sem chave de Claude nem OpenAI: leAnexos é falso e o Ollama não é chamado", async () => {
  assert.equal(leAnexos(), false);
  const original = globalThis.fetch;
  let chamadas = 0;
  globalThis.fetch = async () => {
    chamadas++;
    throw new Error("não devia chamar a rede");
  };
  try {
    await assert.rejects(
      gerar({ mensagens: [{ papel: "user", conteudo: "oi" }], anexos: [{ mime: "application/pdf", base64: "JVBERi0=" }] }),
      /ollama: não lê anexos/,
    );
    assert.equal(chamadas, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test("com chave da OpenAI, leAnexos é verdadeiro", () => {
  process.env.OPENAI_API_KEY = "sk-teste";
  try {
    assert.equal(leAnexos(), true);
  } finally {
    delete process.env.OPENAI_API_KEY;
  }
});
