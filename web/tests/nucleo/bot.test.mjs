// Rodar de web/: node --test "tests/**/*.test.mjs"
// D11/D27: aula preparada agenda o Sapio no Meet com join_at = horário − 15 s, sem APIs reais.
import "../redacao/carregar.mjs";
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

const { agendarBotDaAula, joinAtDaAula, cenarioDaDisciplina, ANTECEDENCIA_BOT_MS } = await import("../../src/nucleo/bot.ts");
const { PresencaSimulada } = await import("../../src/chamada/simulada.ts");
const { PresencaRecall } = await import("../../src/chamada/recall.ts");

const AGORA = Date.parse("2026-11-28T15:00:00Z");
const AULA_ID = "11111111-2222-3333-4444-555555555555";
const json = (status, corpo) => new Response(JSON.stringify(corpo), { status });
const fetchOriginal = globalThis.fetch;
afterEach(() => { globalThis.fetch = fetchOriginal; });

function aula(campos = {}) {
  return {
    id: AULA_ID,
    aluno_id: "aluno-1",
    estado: "preparada",
    link: "https://meet.google.com/abc-defg-hij",
    horario: new Date(AGORA + 60 * 60_000).toISOString(),
    recall_bot_id: null,
    disciplina: "Matemática",
    ...campos,
  };
}

function cenario({ dados = aula(), consentimento = true, gravar = true, bots = new Map(), env = {} } = {}) {
  const chamada = new PresencaSimulada(bots);
  const gravados = [];
  const deps = {
    carregar: async () => dados,
    consentimento: async () => consentimento,
    gravar: async (aulaId, botId, anterior) => (gravados.push({ aulaId, botId, anterior }), gravar),
    presenca: () => chamada,
    env,
    agoraMs: AGORA,
  };
  return { deps, chamada, gravados, bots };
}

test("join_at = horário − 15 s quando falta mais de 10 min", async () => {
  const { deps, bots, gravados } = cenario();
  const r = await agendarBotDaAula(AULA_ID, deps);
  const esperado = new Date(AGORA + 60 * 60_000 - ANTECEDENCIA_BOT_MS).toISOString();
  assert.equal(r.ok, true);
  assert.equal(r.joinAt, esperado);
  const [bot] = [...bots.values()];
  assert.equal(bot.pedido.joinAt, esperado);
  assert.equal(bot.pedido.meetingUrl, "https://meet.google.com/abc-defg-hij");
  assert.equal(bot.status, "agendado");
  assert.deepEqual(gravados, [{ aulaId: AULA_ID, botId: r.botId, anterior: null }]);
});

test("menos de 10 min para a aula: entra já, sem join_at", async () => {
  const { deps, bots } = cenario({ dados: aula({ horario: new Date(AGORA + 5 * 60_000).toISOString() }) });
  const r = await agendarBotDaAula(AULA_ID, deps);
  assert.equal(r.ok, true);
  assert.equal(r.joinAt, undefined);
  assert.equal([...bots.values()][0].pedido.joinAt, undefined);
});

test("joinAtDaAula: limite de 10 min exatos", () => {
  const horario = new Date(AGORA + 10 * 60_000 + ANTECEDENCIA_BOT_MS);
  assert.equal(joinAtDaAula(horario, AGORA), new Date(AGORA + 10 * 60_000).toISOString());
  assert.equal(joinAtDaAula(new Date(horario.getTime() - 1), AGORA), undefined);
});

test("idempotente: bot não final já gravado não cria outro", async () => {
  const bots = new Map([["bot-velho", { botId: "bot-velho", status: "agendado", pedido: {} }]]);
  const { deps, gravados } = cenario({ dados: aula({ recall_bot_id: "bot-velho" }), bots });
  const r = await agendarBotDaAula(AULA_ID, deps);
  assert.deepEqual(r, { ok: false, motivo: "bot_existente", botId: "bot-velho" });
  assert.equal(bots.size, 1);
  assert.equal(gravados.length, 0);
});

test("bot antigo final (ou que sumiu) é substituído por um novo", async () => {
  const bots = new Map([["bot-velho", { botId: "bot-velho", status: "encerrado", pedido: {} }]]);
  const { deps, gravados } = cenario({ dados: aula({ recall_bot_id: "bot-velho" }), bots });
  const r = await agendarBotDaAula(AULA_ID, deps);
  assert.equal(r.ok, true);
  assert.equal(gravados[0].anterior, "bot-velho");

  const sumiu = cenario({ dados: aula({ recall_bot_id: "nao-existe" }) });
  assert.equal((await agendarBotDaAula(AULA_ID, sumiu.deps)).ok, true);
});

test("remarcação (substituir): tira o bot ativo e agenda outro", async () => {
  const bots = new Map([["bot-velho", { botId: "bot-velho", status: "agendado", pedido: {} }]]);
  const { deps } = cenario({ dados: aula({ recall_bot_id: "bot-velho" }), bots });
  const r = await agendarBotDaAula(AULA_ID, { ...deps, substituir: true });
  assert.equal(r.ok, true);
  assert.equal(bots.get("bot-velho").status, "encerrado");
  assert.equal(bots.size, 2);
});

test("corrida: outro processo gravou antes, o bot recém-criado sai", async () => {
  const { deps, bots } = cenario({ gravar: false });
  const r = await agendarBotDaAula(AULA_ID, deps);
  assert.equal(r.ok, false);
  assert.equal(r.motivo, "corrida");
  assert.equal(bots.get(r.botId).status, "encerrado");
});

test("sem consentimento, fora de `preparada` ou sem Meet: nenhum bot", async () => {
  for (const [opcoes, motivo] of [
    [{ consentimento: false }, "consentimento"],
    [{ dados: aula({ estado: "agendada" }) }, "estado_agendada"],
    [{ dados: aula({ estado: "cancelada" }) }, "estado_cancelada"],
    [{ dados: aula({ link: null }) }, "sem_meet"],
    [{ dados: aula({ link: "https://zoom.us/j/1" }) }, "sem_meet"],
    [{ dados: aula({ horario: new Date(AGORA - 31 * 60_000).toISOString() }) }, "aula_passada"],
    [{ dados: null }, "aula_nao_encontrada"],
  ]) {
    const { deps, bots } = cenario(opcoes);
    const r = await agendarBotDaAula(AULA_ID, deps);
    assert.equal(r.ok, false);
    assert.equal(r.motivo, motivo);
    assert.equal(bots.size, 0, motivo);
  }
});

test("falha do Recall não lança", async () => {
  const { deps } = cenario();
  const r = await agendarBotDaAula(AULA_ID, { ...deps, presenca: () => ({ entrar: async () => { throw new Error("rede"); } }) });
  assert.deepEqual(r, { ok: false, motivo: "erro" });
});

test("URL do mascote leva fundo da disciplina e assinatura; quadro só a assinatura", async () => {
  const corpos = [];
  const fetchRecall = async (_url, init) => (corpos.push(JSON.parse(init.body)), json(201, { id: "bot-1", join_at: "x" }));
  const { deps } = cenario({ env: { CHAMADA_CHAVE: "chave-teste" } });
  const r = await agendarBotDaAula(AULA_ID, {
    ...deps,
    presenca: () => new PresencaRecall({ chave: "k", urlPublica: "https://sapio.exemplo.app", nome: "Sapio", fetch: fetchRecall }),
  });
  assert.equal(r.ok, true);
  const camera = new URL(corpos[0].output_media.camera.config.url);
  const tela = new URL(corpos[0].output_media.screenshare.config.url);
  assert.equal(camera.pathname, `/tutor/${AULA_ID}`);
  assert.equal(camera.searchParams.get("fundo"), "lousa");
  assert.match(camera.searchParams.get("t"), /^\d+\.[A-Za-z0-9_-]{43}$/);
  assert.equal(tela.searchParams.get("fundo"), null);
  assert.ok(tela.searchParams.get("t"));
  assert.equal(corpos[0].join_at, r.joinAt);
});

test("padrão do ambiente: bot_name vem de TUTOR_NOME, senão Sapio", async () => {
  const corpos = [];
  globalThis.fetch = async (_url, init) => (corpos.push(JSON.parse(init.body)), json(201, { id: `bot-${corpos.length}` }));
  const base = { RECALL_API_KEY: "k", URL_PUBLICA: "https://sapio.exemplo.app" };
  const { deps } = cenario();
  delete deps.presenca;
  await agendarBotDaAula(AULA_ID, { ...deps, env: base });
  await agendarBotDaAula(AULA_ID, { ...deps, env: { ...base, TUTOR_NOME: "Coruja" } });
  assert.equal(corpos[0].bot_name, "Sapio");
  assert.equal(corpos[1].bot_name, "Coruja");
  assert.equal(new URL(corpos[0].output_media.camera.config.url).searchParams.get("fundo"), "lousa");
});

test("cenário pela disciplina, igual ao agente (D26)", () => {
  assert.equal(cenarioDaDisciplina("Matemática"), "lousa");
  assert.equal(cenarioDaDisciplina("FÍSICA"), "lousa");
  assert.equal(cenarioDaDisciplina("Química"), "lousa");
  assert.equal(cenarioDaDisciplina("Biologia"), "projetor");
  assert.equal(cenarioDaDisciplina("Ciências"), "projetor");
  for (const d of ["Português", "Redação", "Literatura", "História", "Geografia", "Filosofia", "Sociologia", "Inglês"]) {
    assert.equal(cenarioDaDisciplina(d), "biblioteca", d);
  }
  assert.equal(cenarioDaDisciplina("Artes"), "quadro_branco");
  assert.equal(cenarioDaDisciplina(null), "quadro_branco");
});
