// V19 · Transcritor (Claude → OpenAI) com o fetch trocado por um falso: nenhuma
// chamada externa real. Confere destino, conteúdo enviado e fallback.
// Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import "./carregar.mjs";
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

const pedidos = [];
let responder = () => {
  throw new Error("sem resposta configurada");
};
const fetchReal = globalThis.fetch;
globalThis.fetch = async (url, init = {}) => {
  const alvo = typeof url === "string" ? url : url.url ?? String(url);
  const corpo = typeof init.body === "string" ? JSON.parse(init.body) : null;
  pedidos.push({ host: new URL(alvo).host, caminho: new URL(alvo).pathname, corpo });
  return responder(new URL(alvo).host, corpo);
};
process.on("exit", () => (globalThis.fetch = fetchReal));

const json = (status, corpo) => new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } });
const SAIDA = { legivel: true, titulo: "", paragrafos: ["Introdução literal.", "Conclusão literal."], ilegiveis: 0 };
const mensagemClaude = (texto) => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "claude-opus-5-5",
  content: [{ type: "text", text: texto }],
  stop_reason: "end_turn",
  stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
});
const conclusaoOpenAI = (texto) => ({
  id: "c1",
  object: "chat.completion",
  created: 0,
  model: "gpt-5-mini",
  choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: texto, refusal: null } }],
});

const IMAGEM = { tipo: "imagem", midia: "image/png", base64: "iVBORw0KGgo=" };
const PDF = { tipo: "pdf", midia: "application/pdf", base64: "JVBERi0xLjc=", paginas: 1 };

const { transcreverRedacao } = await import("../../src/redacao/extrair-aula-ia.ts");
const { SemProvedorExtracao } = await import("../../src/redacao/extrair-aula.ts");

beforeEach(() => {
  pedidos.length = 0;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.AI_PROVIDER;
});

test("sem chave nenhuma: SemProvedorExtracao e nenhum fetch", async () => {
  await assert.rejects(transcreverRedacao(IMAGEM), SemProvedorExtracao);
  assert.equal(pedidos.length, 0);
});

test("Claude: foto vai como bloco image em base64, só para api.anthropic.com, e volta validada", async () => {
  process.env.ANTHROPIC_API_KEY = "teste";
  responder = () => json(200, mensagemClaude(JSON.stringify(SAIDA)));
  const r = await transcreverRedacao(IMAGEM);
  assert.equal(r.fonte, "anthropic");
  assert.deepEqual(r.transcricao.paragrafos, SAIDA.paragrafos);
  assert.deepEqual(pedidos.map((p) => p.host), ["api.anthropic.com"]);
  const conteudo = pedidos[0].corpo.messages[0].content;
  assert.deepEqual(conteudo[0], { type: "image", source: { type: "base64", media_type: "image/png", data: IMAGEM.base64 } });
  assert.match(pedidos[0].corpo.system, /REDAÇÃO, não uma prova nem uma lista de questões/);
  assert.equal(pedidos[0].corpo.output_config.format.type, "json_schema");
});

test("Claude: PDF vai como bloco document", async () => {
  process.env.ANTHROPIC_API_KEY = "teste";
  responder = () => json(200, mensagemClaude(JSON.stringify(SAIDA)));
  await transcreverRedacao(PDF);
  assert.deepEqual(pedidos[0].corpo.messages[0].content[0], {
    type: "document",
    source: { type: "base64", media_type: "application/pdf", data: PDF.base64 },
  });
});

test("Claude recusa (400): cai para a OpenAI com file_data do PDF", async () => {
  process.env.ANTHROPIC_API_KEY = "teste";
  process.env.OPENAI_API_KEY = "teste";
  responder = (host) =>
    host === "api.anthropic.com"
      ? json(400, { type: "error", error: { type: "invalid_request_error", message: "ruim" } })
      : json(200, conclusaoOpenAI(JSON.stringify(SAIDA)));
  const r = await transcreverRedacao(PDF);
  assert.equal(r.fonte, "openai");
  assert.deepEqual(pedidos.map((p) => p.host), ["api.anthropic.com", "api.openai.com"]);
  const parte = pedidos[1].corpo.messages[1].content[0];
  assert.equal(parte.type, "file");
  assert.equal(parte.file.file_data, `data:application/pdf;base64,${PDF.base64}`);
  assert.equal(pedidos[1].corpo.response_format.type, "json_schema");
});

test("AI_PROVIDER=openai vai primeiro; foto como image_url data URL", async () => {
  process.env.ANTHROPIC_API_KEY = "teste";
  process.env.OPENAI_API_KEY = "teste";
  process.env.AI_PROVIDER = "openai";
  responder = () => json(200, conclusaoOpenAI(JSON.stringify(SAIDA)));
  await transcreverRedacao(IMAGEM);
  assert.deepEqual(pedidos.map((p) => p.host), ["api.openai.com"]);
  assert.equal(pedidos[0].corpo.messages[1].content[0].image_url.url, `data:image/png;base64,${IMAGEM.base64}`);
});

test("os dois falham: erro sem o texto do aluno na mensagem", async () => {
  process.env.ANTHROPIC_API_KEY = "teste";
  process.env.OPENAI_API_KEY = "teste";
  responder = () => json(401, { error: { message: "chave" } });
  await assert.rejects(transcreverRedacao(IMAGEM), (e) => {
    assert.doesNotMatch(e.message, /iVBORw0KGgo/);
    return !(e instanceof SemProvedorExtracao);
  });
  assert.deepEqual(pedidos.map((p) => p.host), ["api.anthropic.com", "api.openai.com"]);
});
