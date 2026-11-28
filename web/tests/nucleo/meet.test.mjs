// Rodar de web/: node --test "tests/**/*.test.mjs"
// D27: o link da aula vem de um espaço do Meet aberto; sem token ou com a API fora, Meet do Calendar.
import "../redacao/carregar.mjs";
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";

const { googleCalendar } = await import("../../src/nucleo/calendario.ts");
const { criarEspacoAberto, MEET_SPACES_URL } = await import("../../src/nucleo/meet.ts");

const ABERTO = "https://meet.google.com/abc-defg-hij";
const DO_CALENDAR = "https://meet.google.com/zzz-yyyy-xxx";
const json = (status, corpo) => new Response(JSON.stringify(corpo), { status });
const fetchOriginal = globalThis.fetch;
const envOriginal = { ...process.env };
let pedidos;

function simularGoogle({ meetStatus = 200 } = {}) {
  pedidos = [];
  globalThis.fetch = async (url, init = {}) => {
    const pedido = { url: String(url), metodo: init.method ?? "GET", corpo: init.body };
    pedidos.push(pedido);
    if (pedido.url.startsWith("https://oauth2.googleapis.com/token")) return json(200, { access_token: "tok" });
    if (pedido.url === MEET_SPACES_URL) {
      return meetStatus === 200
        ? json(200, { name: "spaces/x", meetingUri: ABERTO, config: { accessType: "OPEN" } })
        : json(meetStatus, { error: { code: meetStatus } });
    }
    if (pedido.url.includes("/calendar/v3/") && pedido.metodo === "POST") {
      const evento = JSON.parse(init.body);
      return json(200, { ...evento, ...(evento.conferenceData ? { hangoutLink: DO_CALENDAR } : {}) });
    }
    throw new Error(`pedido inesperado ${pedido.url}`);
  };
}

const entrada = {
  aulaId: "11111111-2222-3333-4444-555555555555",
  tema: "Funções",
  inicio: new Date("2026-12-01T15:00:00Z"),
  fim: new Date("2026-12-01T15:30:00Z"),
  emailAluno: "aluno@exemplo.test",
};
const eventoCriado = () => {
  const p = pedidos.find((x) => x.url.includes("/calendar/v3/") && x.metodo === "POST");
  return { url: p.url, corpo: JSON.parse(p.corpo) };
};

beforeEach(() => {
  Object.assign(process.env, {
    GOOGLE_CALENDAR_CLIENT_ID: "cliente",
    GOOGLE_CALENDAR_CLIENT_SECRET: "segredo",
    GOOGLE_CALENDAR_REFRESH_TOKEN: "rt-calendar",
    GOOGLE_MEET_REFRESH_TOKEN: "rt-meet",
  });
});
afterEach(() => {
  globalThis.fetch = fetchOriginal;
  for (const k of Object.keys(process.env)) if (!(k in envOriginal)) delete process.env[k];
  Object.assign(process.env, envOriginal);
});

test("com token do Meet: link da aula é o meetingUri do espaço OPEN, sem conferenceData", async () => {
  simularGoogle();
  const evento = await googleCalendar.criar(entrada);
  assert.equal(evento.link, ABERTO);

  const meet = pedidos.find((p) => p.url === MEET_SPACES_URL);
  assert.deepEqual(JSON.parse(meet.corpo), { config: { accessType: "OPEN", entryPointAccess: "ALL" } });
  const token = pedidos.find((p) => p.url.startsWith("https://oauth2") && String(p.corpo).includes("rt-meet"));
  assert.ok(token, "token do Meet usa GOOGLE_MEET_REFRESH_TOKEN");

  const { url, corpo } = eventoCriado();
  assert.equal(url.includes("conferenceDataVersion"), false);
  assert.equal("conferenceData" in corpo, false);
  assert.equal(corpo.location, ABERTO);
  assert.match(corpo.description, /meet\.google\.com\/abc-defg-hij/);
});

test("sem GOOGLE_MEET_REFRESH_TOKEN: não chama a Meet API e cai no Meet do Calendar", async () => {
  delete process.env.GOOGLE_MEET_REFRESH_TOKEN;
  simularGoogle();
  const evento = await googleCalendar.criar(entrada);
  assert.equal(evento.link, DO_CALENDAR);
  assert.equal(pedidos.some((p) => p.url === MEET_SPACES_URL), false);
  const { url, corpo } = eventoCriado();
  assert.ok(url.includes("conferenceDataVersion=1"));
  assert.equal(corpo.conferenceData.createRequest.conferenceSolutionKey.type, "hangoutsMeet");
  assert.equal("location" in corpo, false);
});

test("Meet API recusa (403): agendamento segue com o Meet do Calendar", async () => {
  simularGoogle({ meetStatus: 403 });
  const evento = await googleCalendar.criar(entrada);
  assert.equal(evento.link, DO_CALENDAR);
  assert.ok(eventoCriado().corpo.conferenceData);
});

test("Meet API fora (5xx): repete com backoff e devolve null sem lançar", async () => {
  let chamadasMeet = 0;
  const esperas = [];
  const fakeFetch = async (url) => {
    if (String(url) === MEET_SPACES_URL) return (chamadasMeet++, json(503, {}));
    return json(200, { access_token: "tok" });
  };
  const env = { GOOGLE_CALENDAR_CLIENT_ID: "c", GOOGLE_CALENDAR_CLIENT_SECRET: "s", GOOGLE_MEET_REFRESH_TOKEN: "r" };
  const uri = await criarEspacoAberto({ env, fetch: fakeFetch, retry: { esperar: async (ms) => esperas.push(ms), aleatorio: () => 0.5 } });
  assert.equal(uri, null);
  assert.equal(chamadasMeet, 3);
  assert.deepEqual(esperas, [400, 800]);
});

test("resposta sem meetingUri do Meet vira fallback", async () => {
  const env = { GOOGLE_CALENDAR_CLIENT_ID: "c", GOOGLE_CALENDAR_CLIENT_SECRET: "s", GOOGLE_MEET_REFRESH_TOKEN: "r" };
  const fakeFetch = async (url) =>
    String(url) === MEET_SPACES_URL ? json(200, { meetingUri: "https://evil.example/x" }) : json(200, { access_token: "tok" });
  assert.equal(await criarEspacoAberto({ env, fetch: fakeFetch }), null);
});
