// V19 · Regras da tela /aulas/<id>/redacao. Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import "./carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { avisoDaFonte, conferirArquivoLocal, corpoDoEnvio, interpretarEnvio, interpretarExtracao, mensagemDeRede, pendencias } = await import(
  "../../src/redacao/extrair-aula-tela.ts"
);

const TEXTO = "A educação é um direito.\n\nMas o acesso ainda é desigual no país.";
const rascunho = (extra = {}) => ({ tema: "Educação no Brasil", texto: TEXTO, veioDeLeitura: false, conferido: false, ...extra });

test("envio ok: {id, entregue, fonte} do contrato V19", () => {
  assert.deepEqual(interpretarEnvio(200, { id: "r1", entregue: true, fonte: "tutoria" }), { tipo: "ok", id: "r1", entregue: true, fonte: "tutoria" });
  assert.equal(interpretarEnvio(201, { id: "r1", entregue: false, fonte: "simulada_fallback" }).entregue, false);
});

test("envio 2xx fora do contrato não vira sucesso", () => {
  for (const corpo of [null, {}, { id: "", entregue: true, fonte: "tutoria" }, { id: "r", entregue: "sim", fonte: "tutoria" }, { id: "r", entregue: true, fonte: "outra" }]) {
    assert.equal(interpretarEnvio(200, corpo).tipo, "erro", JSON.stringify(corpo));
  }
});

test("envio com erro: usa a frase do servidor, não o código; 401 pede para entrar", () => {
  const r = interpretarEnvio(401, { erro: "nao_autenticado", mensagem: "Entre com seu aluno." });
  assert.equal(r.mensagem, "Entre com seu aluno.");
  assert.equal(r.sessao, true);
  assert.equal(r.codigo, "nao_autenticado");
  assert.equal(interpretarEnvio(400, { ok: false, erro: "dados", detalhe: "Mande tema e texto." }).mensagem, "Mande tema e texto.");
  assert.equal(interpretarEnvio(502, { erro: "corretor_fora" }).mensagem, "Não consegui enviar a redação (erro 502).");
  assert.equal(interpretarEnvio(500, null).tipo, "erro");
});

test("extração: normaliza parágrafos e recusa formato estranho", () => {
  const r = interpretarExtracao(200, { texto: "A\r\n\r\nB", paragrafos: 2, tipo: "imagem", fonte: "anthropic", ilegiveis: 1 });
  assert.deepEqual(r, { tipo: "ok", texto: "A\n\nB", paragrafos: 2, origem: "imagem", fonte: "anthropic", ilegiveis: 1 });
  assert.equal(interpretarExtracao(200, { texto: "", tipo: "imagem", fonte: "anthropic" }).tipo, "erro");
  assert.equal(interpretarExtracao(200, { texto: "x", tipo: "questoes", fonte: "anthropic" }).tipo, "erro");
  const e = interpretarExtracao(503, { erro: "extracao_indisponivel", mensagem: "Digite o texto." });
  assert.equal(e.mensagem, "Digite o texto.");
  assert.equal(interpretarExtracao(413, {}).mensagem, "O arquivo é grande demais (máximo de 3 MB).");
});

test("pendências: tema obrigatório (nunca adivinhado), texto mínimo, [ilegível] e conferência da leitura", () => {
  assert.deepEqual(pendencias(rascunho()), []);
  assert.equal(pendencias(rascunho({ tema: "  " })).length, 1);
  assert.equal(pendencias(rascunho({ texto: "curto" })).length, 1);
  assert.equal(pendencias(rascunho({ texto: `${TEXTO} [ilegível]` })).length, 1);
  assert.equal(pendencias(rascunho({ veioDeLeitura: true })).length, 1);
  assert.deepEqual(pendencias(rascunho({ veioDeLeitura: true, conferido: true })), []);
  assert.equal(pendencias(rascunho({ tema: "x".repeat(301) })).length, 1);
});

test("corpo do envio: só {tema, texto}, com parágrafos preservados", () => {
  const corpo = corpoDoEnvio({ tema: "  Educação \n no Brasil ", texto: "Intro.\r\n\r\n\r\nConclusão.  " });
  assert.deepEqual(corpo, { tema: "Educação no Brasil", texto: "Intro.\n\nConclusão." });
  assert.deepEqual(Object.keys(corpo), ["tema", "texto"]);
});

test("fonte simulada nunca é apresentada como avaliação", () => {
  assert.equal(avisoDaFonte("tutoria"), null);
  assert.match(avisoDaFonte("simulada").detalhe, /não há nota/);
  assert.match(avisoDaFonte("simulada_fallback").detalhe, /não há nota/);
});

test("arquivo no navegador e falhas de rede", () => {
  assert.equal(conferirArquivoLocal({ size: 10, type: "image/jpeg", name: "a.jpg" }), null);
  assert.match(conferirArquivoLocal({ size: 4 * 1024 * 1024, type: "image/jpeg", name: "a.jpg" }), /3 MB/);
  assert.match(conferirArquivoLocal({ size: 10, type: "", name: "IMG_1.HEIC" }), /HEIC/);
  assert.match(conferirArquivoLocal({ size: 0, type: "text/plain", name: "a.txt" }), /vazio/);
  assert.match(mensagemDeRede(Object.assign(new Error(), { name: "TimeoutError" }), "ler"), /demorou/);
  assert.match(mensagemDeRede(new TypeError("fetch failed"), "enviar"), /conexão/);
});
