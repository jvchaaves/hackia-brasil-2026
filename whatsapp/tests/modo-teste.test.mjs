import assert from "node:assert/strict";
import test from "node:test";
import { configurarTeste, receberNoTeste } from "../modo-teste.mjs";

const url = new URL("http://127.0.0.1:3000/api/whatsapp");
const telefone = "+15550100001";
const outro = "+15550100002";
const prefixo = "TUTOR-1B2C3D4E";
const mensagem = `${prefixo} Quero reforço de biologia`;
const env = {
  WHATSAPP_MODO_TESTE: "1",
  WHATSAPP_TESTE_TELEFONE: telefone,
  WHATSAPP_TESTE_PREFIXO: prefixo,
};

test("modo de teste exige configuração explícita, um contato e API local", () => {
  assert.equal(configurarTeste({}, url), null);
  assert.throws(() => configurarTeste({ ...env, WHATSAPP_MODO_TESTE: "true" }, url));
  assert.throws(() => configurarTeste({ ...env, WHATSAPP_MODO_TESTE: "0" }, url));
  assert.throws(() => configurarTeste({ ...env, WHATSAPP_TESTE_TELEFONE: `${telefone},${outro}` }, url));
  assert.throws(() => configurarTeste({ ...env, WHATSAPP_TESTE_PREFIXO: "oi" }, url));
  assert.throws(() => configurarTeste({ ...env, WHATSAPP_TESTE_ENVIAR: "sim" }, url));
  assert.throws(() => configurarTeste(env, new URL("https://example.test/api/whatsapp")));
  assert.throws(() => configurarTeste(env, new URL("http://usuario@127.0.0.1/api/whatsapp")));
});

test("por padrão observa só a mensagem de teste, sem consultar a API nem responder", async () => {
  let recepcoes = 0;
  const receber = receberNoTeste(configurarTeste(env, url), {
    responder: () => assert.fail("consultou a API"),
    enviar: () => assert.fail("enviou uma resposta"),
    registrar: texto => {
      assert.ok(!texto.includes(telefone) && !texto.includes(mensagem));
      recepcoes += 1;
    },
  });
  await receber(outro, mensagem);
  await receber(telefone, "Conversa pessoal");
  await receber(telefone, prefixo + " ");
  await receber(telefone, mensagem);
  assert.equal(recepcoes, 1);
});

test("envio explícito responde só ao contato autorizado, com limite por sessão", async () => {
  const chamadas = [];
  const respostas = [];
  const receber = receberNoTeste(configurarTeste({ ...env, WHATSAPP_TESTE_ENVIAR: "1" }, url), {
    responder: async (...args) => {
      chamadas.push(args);
      return { resposta: "Resposta de teste" };
    },
    enviar: async (...args) => respostas.push(args),
  });
  await receber(outro, mensagem);
  await receber(telefone, prefixo + "EXTRA Olá");
  await Promise.all(Array.from({ length: 11 }, () => receber(telefone, mensagem)));
  assert.deepEqual(chamadas, Array(10).fill([telefone, "Quero reforço de biologia"]));
  assert.deepEqual(respostas, Array(10).fill([telefone, "Resposta de teste"]));
});

test("uma falha da API no teste não produz mensagem de erro no WhatsApp", async () => {
  const receber = receberNoTeste(configurarTeste({ ...env, WHATSAPP_TESTE_ENVIAR: "1" }, url), {
    responder: async () => { throw new Error("API fora"); },
    enviar: () => assert.fail("enviou uma resposta"),
  });
  await assert.rejects(() => receber(telefone, mensagem), /API fora/);
});
