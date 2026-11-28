// Rodar de web/: node --test "tests/**/*.test.mjs"
import "./carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { corpoCriarBot, comRetry, PresencaRecall, RECALL_BASE, estadoDoCodigo } = await import("../../src/chamada/recall.ts");
const { PresencaSimulada } = await import("../../src/chamada/simulada.ts");
const { tipoDePresenca } = await import("../../src/chamada/index.ts");

const semEspera = { esperar: async () => {}, aleatorio: () => 0.5 };
const json = (status, corpo) => new Response(corpo === undefined ? null : JSON.stringify(corpo), { status });

test("corpo do Create Bot: variante, câmera, tela, retenção zero e metadata", () => {
  const corpo = corpoCriarBot(
    {
      aulaId: "abc 1",
      meetingUrl: "https://meet.google.com/aaa-bbbb-ccc",
      joinAt: "2026-11-28T15:00:00.000Z",
      consultas: { mascote: "?t=xyz", quadro: "t=abc" },
    },
    { urlPublica: "https://tutor.exemplo.app/", nome: "Lumi" },
  );
  assert.deepEqual(corpo, {
    meeting_url: "https://meet.google.com/aaa-bbbb-ccc",
    bot_name: "Lumi",
    join_at: "2026-11-28T15:00:00.000Z",
    variant: { google_meet: "web_4_core" },
    output_media: {
      camera: { kind: "webpage", config: { url: "https://tutor.exemplo.app/tutor/abc%201?t=xyz" } },
      screenshare: { kind: "webpage", config: { url: "https://tutor.exemplo.app/quadro/abc%201?t=abc" } },
    },
    recording_config: { retention: null },
    metadata: { aula_id: "abc 1" },
  });
});

test("sem join_at nem nome: bot imediato chamado Tutor, sem query", () => {
  const corpo = corpoCriarBot({ aulaId: "a1", meetingUrl: "https://meet.google.com/x" }, { urlPublica: "https://p.app" });
  assert.equal(corpo.bot_name, "Tutor");
  assert.equal("join_at" in corpo, false);
  assert.equal(corpo.output_media.camera.config.url, "https://p.app/tutor/a1");
});

test("retry: repete 5xx e 429 até 3 vezes, com backoff crescente", async () => {
  const esperas = [];
  let chamadas = 0;
  const r = await comRetry(async () => (++chamadas < 3 ? json(chamadas === 1 ? 503 : 429) : json(201, {})), {
    esperar: async (ms) => esperas.push(ms),
    aleatorio: () => 0.5,
  });
  assert.equal(r.status, 201);
  assert.equal(chamadas, 3);
  assert.deepEqual(esperas, [400, 800]);
});

test("retry: não repete 4xx e devolve a última resposta 5xx após 3 tentativas", async () => {
  let chamadas = 0;
  const r400 = await comRetry(async () => (chamadas++, json(400)), semEspera);
  assert.equal(r400.status, 400);
  assert.equal(chamadas, 1);
  chamadas = 0;
  const r500 = await comRetry(async () => (chamadas++, json(500)), semEspera);
  assert.equal(r500.status, 500);
  assert.equal(chamadas, 3);
});

test("retry: erro de rede repete e, persistindo, vira ErroPresenca 502", async () => {
  let chamadas = 0;
  await assert.rejects(
    comRetry(async () => {
      chamadas++;
      throw new TypeError("fetch failed");
    }, semEspera),
    (e) => e.status === 502 && e.codigo === "recall_sem_rede",
  );
  assert.equal(chamadas, 3);
});

test("PresencaRecall: autentica com Token na região us-west-2 e lê o estado", async () => {
  const pedidos = [];
  const fetch = async (url, init) => {
    pedidos.push({ url, init });
    if (init.method === "POST") return json(201, { id: "bot-1", join_at: "2026-11-28T15:00:00Z", status_changes: [] });
    return json(200, { id: "bot-1", status_changes: [{ code: "joining_call" }, { code: "in_call_recording" }] });
  };
  const recall = new PresencaRecall({ chave: "k", urlPublica: "https://p.app", fetch, retry: semEspera });
  const criado = await recall.entrar({ aulaId: "a1", meetingUrl: "https://meet.google.com/x", joinAt: "2026-11-28T15:00:00Z" });
  assert.deepEqual(criado, { botId: "bot-1", status: "agendado" });
  assert.equal(pedidos[0].url, `${RECALL_BASE}/bot/`);
  assert.equal(RECALL_BASE, "https://us-west-2.recall.ai/api/v1");
  assert.equal(pedidos[0].init.headers.Authorization, "Token k");
  assert.equal(JSON.parse(pedidos[0].init.body).metadata.aula_id, "a1");
  const st = await recall.status("bot-1");
  assert.deepEqual(st, { botId: "bot-1", status: "gravando", codigo: "in_call_recording" });
  assert.equal(pedidos[1].url, `${RECALL_BASE}/bot/bot-1/`);
});

test("PresencaRecall.sair: leave_call; se o bot ainda não entrou (400), apaga o agendado", async () => {
  const rotas = [];
  const fetch = async (url, init) => {
    rotas.push(`${init.method} ${url.replace(RECALL_BASE, "")}`);
    return init.method === "POST" ? json(400) : json(204);
  };
  const recall = new PresencaRecall({ chave: "k", urlPublica: "https://p.app", fetch, retry: semEspera });
  assert.deepEqual(await recall.sair("b2"), { botId: "b2", status: "encerrado" });
  assert.deepEqual(rotas, ["POST /bot/b2/leave_call/", "DELETE /bot/b2/"]);
});

test("PresencaRecall: falta de chave ou de URL pública falha cedo", () => {
  assert.throws(() => new PresencaRecall({ chave: "", urlPublica: "https://p.app" }), (e) => e.codigo === "recall_sem_chave");
  assert.throws(() => new PresencaRecall({ chave: "k", urlPublica: "" }), (e) => e.codigo === "sem_url_publica");
});

test("códigos do Recall viram estados do bot", () => {
  assert.equal(estadoDoCodigo("in_waiting_room"), "sala_de_espera");
  assert.equal(estadoDoCodigo("fatal"), "falhou");
  assert.equal(estadoDoCodigo("novo_codigo_qualquer"), "desconhecido");
});

test("simulada: entrar, status e sair sem rede", async () => {
  const sim = new PresencaSimulada(new Map());
  const bot = await sim.entrar({ aulaId: "a1", meetingUrl: "https://meet.google.com/x" });
  assert.equal(bot.status, "na_chamada");
  assert.equal((await sim.status(bot.botId)).status, "na_chamada");
  assert.equal((await sim.sair(bot.botId)).status, "saiu");
  await assert.rejects(sim.status("nao-existe"), (e) => e.status === 404);
});

test("escolha da implementação por PRESENCA e RECALL_API_KEY", () => {
  assert.equal(tipoDePresenca({}), "simulada");
  assert.equal(tipoDePresenca({ RECALL_API_KEY: "k" }), "recall");
  assert.equal(tipoDePresenca({ RECALL_API_KEY: "k", PRESENCA: "simulada" }), "simulada");
  assert.equal(tipoDePresenca({ PRESENCA: "recall" }), "recall");
});
