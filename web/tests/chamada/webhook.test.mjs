// Rodar de web/: node --test "tests/**/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verificarAssinatura, estadoDoEvento, caminho } from "../../src/chamada/webhook.ts";

const chave = Buffer.from("segredo-de-teste-com-32-bytes!!!");
const segredo = `whsec_${chave.toString("base64")}`;
const agora = 1_795_000_000;
const corpo = JSON.stringify({ event: "bot.in_call_recording", data: { bot: { id: "b1", metadata: { aula_id: "a1" } } } });
const assinar = (id, ts, c) => createHmac("sha256", chave).update(`${id}.${ts}.${c}`).digest("base64");
const cab = (obj) => new Headers(obj);

test("assinatura válida com cabeçalhos webhook-* (contas novas)", () => {
  const h = cab({ "webhook-id": "msg_1", "webhook-timestamp": String(agora), "webhook-signature": `v1,${assinar("msg_1", agora, corpo)}` });
  assert.deepEqual(verificarAssinatura({ segredo, cabecalhos: h, corpo, agoraMs: agora * 1000 }), { ok: true });
});

test("assinatura válida com svix-* e várias assinaturas no cabeçalho", () => {
  const h = cab({ "svix-id": "msg_2", "svix-timestamp": String(agora), "svix-signature": `v1,AAAA v1,${assinar("msg_2", agora, corpo)}` });
  assert.deepEqual(verificarAssinatura({ segredo, cabecalhos: h, corpo, agoraMs: agora * 1000 }), { ok: true });
});

test("assinatura inválida: corpo alterado ou segredo errado", () => {
  const h = cab({ "webhook-id": "msg_1", "webhook-timestamp": String(agora), "webhook-signature": `v1,${assinar("msg_1", agora, corpo)}` });
  assert.deepEqual(verificarAssinatura({ segredo, cabecalhos: h, corpo: corpo + " ", agoraMs: agora * 1000 }), { ok: false, motivo: "assinatura" });
  const outro = `whsec_${Buffer.from("outro").toString("base64")}`;
  assert.deepEqual(verificarAssinatura({ segredo: outro, cabecalhos: h, corpo, agoraMs: agora * 1000 }), { ok: false, motivo: "assinatura" });
  assert.deepEqual(verificarAssinatura({ segredo: "sem-prefixo", cabecalhos: h, corpo, agoraMs: agora * 1000 }), { ok: false, motivo: "segredo" });
});

test("timestamp com mais de 5 minutos (passado ou futuro) é recusado", () => {
  const velho = agora - 301;
  const h = cab({ "webhook-id": "m", "webhook-timestamp": String(velho), "webhook-signature": `v1,${assinar("m", velho, corpo)}` });
  assert.deepEqual(verificarAssinatura({ segredo, cabecalhos: h, corpo, agoraMs: agora * 1000 }), { ok: false, motivo: "timestamp" });
  const futuro = agora + 301;
  const h2 = cab({ "webhook-id": "m", "webhook-timestamp": String(futuro), "webhook-signature": `v1,${assinar("m", futuro, corpo)}` });
  assert.equal(verificarAssinatura({ segredo, cabecalhos: h2, corpo, agoraMs: agora * 1000 }).ok, false);
  const limite = agora - 299;
  const h3 = cab({ "webhook-id": "m", "webhook-timestamp": String(limite), "webhook-signature": `v1,${assinar("m", limite, corpo)}` });
  assert.equal(verificarAssinatura({ segredo, cabecalhos: h3, corpo, agoraMs: agora * 1000 }).ok, true);
});

test("sem cabeçalhos de assinatura é recusado", () => {
  assert.deepEqual(verificarAssinatura({ segredo, cabecalhos: cab({}), corpo, agoraMs: agora * 1000 }), { ok: false, motivo: "cabecalhos" });
});

test("evento do Recall → estado da aula", () => {
  assert.equal(estadoDoEvento("bot.in_call_recording"), "em_andamento");
  assert.equal(estadoDoEvento("bot.in_call_not_recording"), "em_andamento");
  assert.equal(estadoDoEvento("bot.call_ended"), "concluida");
  assert.equal(estadoDoEvento("bot.done"), "concluida");
  assert.equal(estadoDoEvento("bot.fatal"), "falhou");
  assert.equal(estadoDoEvento("bot.joining_call"), null);
  assert.equal(estadoDoEvento("bot.in_waiting_room"), null);
});

test("caminho respeita o mapa do núcleo", () => {
  assert.deepEqual(caminho("preparada", "em_andamento"), ["aguardando_aluno", "em_andamento"]);
  assert.deepEqual(caminho("aguardando_aluno", "em_andamento"), ["em_andamento"]);
  assert.deepEqual(caminho("interrompida", "em_andamento"), ["em_andamento"]);
  assert.deepEqual(caminho("em_andamento", "em_andamento"), []);
  assert.deepEqual(caminho("em_andamento", "concluida"), ["concluida"]);
  assert.deepEqual(caminho("concluida", "concluida"), []);
  assert.deepEqual(caminho("preparada", "falhou"), ["falhou"]);
  assert.equal(caminho("concluida", "em_andamento"), null);
  assert.equal(caminho("falhou", "concluida"), null);
  assert.equal(caminho("aguardando_aluno", "concluida"), null);
});
