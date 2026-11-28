// Testes das regras puras da sala do LiveKit (D08). Rodar: cd web && node --test "tests/**/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aceitarDadosDe,
  configLiveKit,
  decodificarMensagem,
  identidadeDe,
  mensagemMicrofone,
  nomeDaSala,
  permissoesDe,
  validadeSegundos,
  validarPedidoToken,
} from "../../src/sala/regras.ts";

test("pedido válido para os três papéis", () => {
  for (const papel of ["mascote", "quadro", "aluno"]) {
    assert.deepEqual(validarPedidoToken({ aula_id: "teste", papel }), { ok: true, pedido: { aula_id: "teste", papel } });
  }
  const uuid = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
  assert.equal(validarPedidoToken({ aula_id: uuid, papel: "aluno" }).ok, true);
});

test("pedido inválido: corpo, aula_id e papel", () => {
  assert.equal(validarPedidoToken(null).erro, "corpo_invalido");
  assert.equal(validarPedidoToken([]).erro, "corpo_invalido");
  assert.equal(validarPedidoToken("x").erro, "corpo_invalido");
  for (const aula_id of ["", "a b", "../x", "aula/1", "x".repeat(65), 12, undefined, "ção"]) {
    assert.equal(validarPedidoToken({ aula_id, papel: "aluno" }).erro, "aula_id_invalido", String(aula_id));
  }
  for (const papel of ["", "admin", "Aluno", undefined, 1]) {
    assert.equal(validarPedidoToken({ aula_id: "teste", papel }).erro, "papel_invalido", String(papel));
  }
});

test("sala e identidade seguem a D08", () => {
  assert.equal(nomeDaSala("teste"), "aula_teste");
  assert.equal(identidadeDe("mascote", "42"), "mascote-42");
  assert.equal(identidadeDe("quadro", "42"), "quadro-42");
  assert.equal(identidadeDe("aluno", "42"), "aluno-42");
});

test("permissões: quadro só assina; mascote publica mídia sem dados; aluno publica e assina", () => {
  assert.deepEqual(permissoesDe("quadro"), { canPublish: false, canSubscribe: true, canPublishData: false });
  assert.deepEqual(permissoesDe("mascote"), { canPublish: true, canSubscribe: true, canPublishData: false });
  assert.deepEqual(permissoesDe("aluno"), { canPublish: true, canSubscribe: true, canPublishData: true });
});

test("pedido com t opcional: guarda a assinatura; rejeita tipo errado ou longo demais", () => {
  assert.deepEqual(validarPedidoToken({ aula_id: "a1", papel: "mascote", t: "123.abc" }), {
    ok: true,
    pedido: { aula_id: "a1", papel: "mascote", t: "123.abc" },
  });
  for (const t of [undefined, null, ""]) {
    assert.deepEqual(validarPedidoToken({ aula_id: "a1", papel: "quadro", t }), { ok: true, pedido: { aula_id: "a1", papel: "quadro" } });
  }
  for (const t of [1, {}, ["x"], "x".repeat(129)]) {
    assert.equal(validarPedidoToken({ aula_id: "a1", papel: "quadro", t }).erro, "t_invalido", String(t));
  }
});

test("dados de quadro/mascote: em produção só do agente ou do servidor; fora dela, de qualquer um", () => {
  assert.equal(aceitarDadosDe({ isAgent: true }, true), true);
  assert.equal(aceitarDadosDe(undefined, true), true);
  assert.equal(aceitarDadosDe({ isAgent: false }, true), false);
  assert.equal(aceitarDadosDe({ isAgent: false }, false), true);
});

test("validade: 10 min para as páginas do bot, 1 h para o aluno", () => {
  assert.equal(validadeSegundos("mascote"), 600);
  assert.equal(validadeSegundos("quadro"), 600);
  assert.equal(validadeSegundos("aluno"), 3600);
});

test("config do LiveKit lista o que falta", () => {
  assert.deepEqual(configLiveKit({}), { ok: false, faltando: ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"] });
  assert.deepEqual(configLiveKit({ LIVEKIT_URL: "wss://x", LIVEKIT_API_KEY: " ", LIVEKIT_API_SECRET: "s" }), { ok: false, faltando: ["LIVEKIT_API_KEY"] });
  assert.deepEqual(configLiveKit({ LIVEKIT_URL: "wss://x", LIVEKIT_API_KEY: "k", LIVEKIT_API_SECRET: "s" }), { ok: true, url: "wss://x", apiKey: "k", apiSecret: "s" });
});

test("mensagem de dados: JSON vira objeto; texto fica texto", () => {
  const bytes = (s) => new TextEncoder().encode(s);
  assert.deepEqual(decodificarMensagem(bytes('{"estado":"falando"}')), { estado: "falando" });
  assert.equal(decodificarMensagem(bytes("oi")), "oi");
});

test("erro do microfone em português", () => {
  assert.match(mensagemMicrofone("PermissionDenied"), /bloqueou o microfone/);
  assert.match(mensagemMicrofone("NotFound"), /Nenhum microfone/);
  assert.match(mensagemMicrofone(undefined), /não vai te ouvir/);
});
