// Ponte LiveKit → redutor do quadro (M3). Rodar da raiz: node --test "web/tests/**/*.test.mjs"
// Simula o caminho do useSala: payload do canal de dados → decodificarMensagem → canal.enviar → redutor.
import "./carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { atrasoReentrada, canalSala, reduzirQuadro, usaSala } = await import("../../src/quadro/canal-livekit.ts");
const { estadoInicial } = await import("../../src/quadro/estado.ts");
const { decodificarMensagem } = await import("../../src/sala/regras.ts");

const bytes = (obj) => new TextEncoder().encode(typeof obj === "string" ? obj : JSON.stringify(obj));
const texto = (id) => ({ id, tipo: "texto", conteudo: { texto: id } });
const ids = (e) => e.elementos.map((x) => x.elemento.id);

/** Monta a ponte como a TelaQuadro: aoQuadro do useSala = canal.enviar, canal entrega no redutor. */
function ponte() {
  const quadro = { estado: estadoInicial() };
  const canal = canalSala((bruto) => { quadro.estado = reduzirQuadro(quadro.estado, bruto); });
  const aoQuadro = (dados) => canal.enviar(dados);
  return { quadro, chegou: (payload) => aoQuadro(decodificarMensagem(bytes(payload))) };
}

const silenciar = (t) => t.mock.method(console, "warn", () => {});

test("mensagem válida do tópico quadro aparece no quadro", () => {
  const { quadro, chegou } = ponte();
  chegou({ v: 1, tipo: "desenhar", seq: 1, elementos: [{ id: "t", tipo: "titulo", conteudo: { texto: "Meiose" } }, texto("a")] });
  assert.deepEqual(ids(quadro.estado), ["t", "a"]);
  assert.equal(quadro.estado.ultimoSeq, 1);
});

test("mensagem inválida é ignorada e o estado não muda", (t) => {
  silenciar(t);
  const { quadro, chegou } = ponte();
  chegou({ v: 1, tipo: "desenhar", seq: 1, elementos: [texto("a")] });
  const antes = quadro.estado;
  chegou("isto não é JSON");
  chegou({ v: 1, tipo: "explodir" });
  chegou({ v: 1, tipo: "destacar" }); // sem id
  chegou([1, 2, 3]);
  assert.equal(quadro.estado, antes);
  assert.deepEqual(ids(quadro.estado), ["a"]);
});

test("seq repetido é ignorado", () => {
  const { quadro, chegou } = ponte();
  chegou({ v: 1, tipo: "desenhar", seq: 3, elementos: [texto("a")] });
  chegou({ v: 1, tipo: "desenhar", seq: 3, elementos: [texto("b")] });
  chegou({ v: 1, tipo: "limpar_quadro", seq: 2 });
  assert.deepEqual(ids(quadro.estado), ["a"]);
  chegou({ v: 1, tipo: "desenhar", seq: 4, elementos: [texto("b")] });
  assert.deepEqual(ids(quadro.estado), ["a", "b"]);
});

test("reconexão: o estado_completo republicado substitui o quadro, mesmo com seq menor", () => {
  const { quadro, chegou } = ponte();
  chegou({ v: 1, tipo: "desenhar", seq: 7, elementos: [texto("velho")] });
  chegou({ v: 1, tipo: "estado_completo", seq: 2, elementos: [texto("a"), texto("b")], roteiro: { passos: ["x", "y"], atual: 1 } });
  assert.deepEqual(ids(quadro.estado), ["a", "b"]);
  assert.deepEqual(quadro.estado.roteiro, { passos: ["x", "y"], atual: 1 });
  chegou({ v: 1, tipo: "desenhar", seq: 3, elementos: [texto("c")] });
  assert.deepEqual(ids(quadro.estado), ["a", "b", "c"]);
});

test("só a aula teste fica fora do LiveKit", () => {
  assert.equal(usaSala("teste"), false);
  assert.equal(usaSala("aula_demo"), true);
  assert.equal(usaSala("3f2c1a9e-0000-4000-8000-000000000000"), true);
});

test("reentrada na sala: backoff exponencial com teto de 30 s e jitter de até 20%", () => {
  assert.equal(atrasoReentrada(0, 0), 1000);
  assert.equal(atrasoReentrada(1, 0), 2000);
  assert.equal(atrasoReentrada(3, 0), 8000);
  assert.equal(atrasoReentrada(20, 0), 30000);
  assert.equal(atrasoReentrada(20, 1), 36000);
  assert.equal(atrasoReentrada(-1, 0), 1000);
});
