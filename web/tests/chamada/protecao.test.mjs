// Issues #1 e #2 do pentest. Rodar de web/: node --test "tests/**/*.test.mjs"
import "./carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { assinarPagina, verificarPagina, expiraDaPagina, consultasDasPaginas, VALIDADE_PAGINA_S } = await import(
  "../../src/chamada/assinatura.ts"
);
const { acessoChamada, acessoPagina, meetingUrlValida, aulaIdSeguro, ehPaginaDeTeste } = await import("../../src/chamada/protecao.ts");

const CHAVE = "chave-de-teste";
const AULA = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const agoraMs = Date.UTC(2026, 10, 28, 15, 0, 0);
const expira = Math.floor(agoraMs / 1000) + 600;

// ---- assinatura das páginas ----

test("assinatura válida: mesma aula, mesmo papel, dentro da validade", () => {
  const t = assinarPagina(CHAVE, AULA, "mascote", expira);
  assert.match(t, /^\d+\.[A-Za-z0-9_-]{43}$/);
  assert.deepEqual(verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel: "mascote", agoraMs }), { ok: true });
});

test("assinatura com papel trocado é recusada", () => {
  const t = assinarPagina(CHAVE, AULA, "mascote", expira);
  assert.deepEqual(verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel: "quadro", agoraMs }), { ok: false, motivo: "assinatura" });
  assert.equal(verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel: "aluno", agoraMs }).ok, false);
});

test("assinatura de outra aula é recusada", () => {
  const t = assinarPagina(CHAVE, "outra-aula", "quadro", expira);
  assert.deepEqual(verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel: "quadro", agoraMs }), { ok: false, motivo: "assinatura" });
});

test("assinatura expirada é recusada; no último segundo ainda vale", () => {
  const t = assinarPagina(CHAVE, AULA, "quadro", expira);
  assert.deepEqual(verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel: "quadro", agoraMs: expira * 1000 }), { ok: true });
  assert.deepEqual(verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel: "quadro", agoraMs: expira * 1000 + 1000 }), {
    ok: false,
    motivo: "expirado",
  });
});

test("assinatura adulterada é recusada: expiração esticada, hmac trocado, outra chave, formato", () => {
  const t = assinarPagina(CHAVE, AULA, "mascote", expira);
  const [, mac] = t.split(".");
  const v = (tt, chave = CHAVE) => verificarPagina({ chave, t: tt, aulaId: AULA, papel: "mascote", agoraMs });
  assert.deepEqual(v(`${expira + 99999}.${mac}`), { ok: false, motivo: "assinatura" });
  const trocado = mac.slice(0, -1) + (mac.at(-1) === "A" ? "B" : "A");
  assert.deepEqual(v(`${expira}.${trocado}`), { ok: false, motivo: "assinatura" });
  assert.deepEqual(v(t, "outra-chave"), { ok: false, motivo: "assinatura" });
  for (const ruim of ["", "abc", `${expira}`, `${expira}.`, `x.${mac}`, `${expira}.${mac}=`, `${expira}.${mac}.x`]) {
    assert.deepEqual(v(ruim), { ok: false, motivo: "formato" }, ruim);
  }
});

test("segredo é derivado: o hmac não usa a CHAMADA_CHAVE crua", async () => {
  const { createHmac } = await import("node:crypto");
  const crua = createHmac("sha256", CHAVE).update(`${AULA}.mascote.${expira}`).digest("base64url");
  assert.notEqual(assinarPagina(CHAVE, AULA, "mascote", expira), `${expira}.${crua}`);
});

test("validade: join_at + 3 h, ou agora + 3 h sem join_at", () => {
  assert.equal(VALIDADE_PAGINA_S, 10800);
  const joinAt = "2026-11-28T18:00:00.000Z";
  assert.equal(expiraDaPagina(joinAt, agoraMs), Date.parse(joinAt) / 1000 + 10800);
  assert.equal(expiraDaPagina(undefined, agoraMs), agoraMs / 1000 + 10800);
  assert.equal(expiraDaPagina("lixo", agoraMs), agoraMs / 1000 + 10800);
});

test("consultas por papel: cada página leva o seu t, que só vale para ela", () => {
  const q = consultasDasPaginas(CHAVE, AULA, undefined, agoraMs);
  assert.match(q.mascote, /^t=\d+\./);
  assert.notEqual(q.mascote, q.quadro);
  const t = (s) => decodeURIComponent(s.slice(2));
  assert.equal(verificarPagina({ chave: CHAVE, t: t(q.mascote), aulaId: AULA, papel: "mascote", agoraMs }).ok, true);
  assert.equal(verificarPagina({ chave: CHAVE, t: t(q.quadro), aulaId: AULA, papel: "quadro", agoraMs }).ok, true);
  assert.equal(verificarPagina({ chave: CHAVE, t: t(q.mascote), aulaId: AULA, papel: "quadro", agoraMs }).ok, false);
});

test("URLs do bot no Recall: cada página leva o t do seu papel, válido até join_at + 3 h", async () => {
  const { corpoCriarBot } = await import("../../src/chamada/recall.ts");
  const joinAt = "2026-11-28T18:00:00.000Z";
  const corpo = corpoCriarBot(
    { aulaId: AULA, meetingUrl: "https://meet.google.com/aaa-bbbb-ccc", joinAt, consultas: consultasDasPaginas(CHAVE, AULA, joinAt, agoraMs) },
    { urlPublica: "https://tutor.exemplo.app" },
  );
  const camera = new URL(corpo.output_media.camera.config.url);
  const tela = new URL(corpo.output_media.screenshare.config.url);
  assert.equal(camera.pathname, `/tutor/${AULA}`);
  assert.equal(tela.pathname, `/quadro/${AULA}`);
  const tCam = camera.searchParams.get("t");
  const tTela = tela.searchParams.get("t");
  const fim = Date.parse(joinAt) + 3 * 3600 * 1000;
  const v = (t, papel, ms) => verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel, agoraMs: ms }).ok;
  assert.equal(v(tCam, "mascote", fim), true);
  assert.equal(v(tTela, "quadro", fim), true);
  assert.equal(v(tCam, "quadro", fim), false);
  assert.equal(v(tCam, "mascote", fim + 1000), false);
});

// ---- token do LiveKit para as páginas do bot ----

test("acessoPagina: com chave exige t válido; sem t 401, t ruim 403", () => {
  const base = { chave: CHAVE, aulaId: AULA, papel: "mascote", producao: true, agoraMs };
  assert.deepEqual(acessoPagina({ ...base, t: undefined }), { ok: false, status: 401, erro: "assinatura_ausente" });
  assert.deepEqual(acessoPagina({ ...base, t: assinarPagina(CHAVE, AULA, "mascote", expira) }), { ok: true });
  assert.deepEqual(acessoPagina({ ...base, t: assinarPagina(CHAVE, AULA, "quadro", expira) }), {
    ok: false,
    status: 403,
    erro: "assinatura_invalida",
  });
  assert.deepEqual(acessoPagina({ ...base, t: assinarPagina(CHAVE, AULA, "mascote", expira - 3600) }), {
    ok: false,
    status: 403,
    erro: "assinatura_expirada",
  });
});

test("acessoPagina: sem CHAMADA_CHAVE, 503 em produção; aberto com aviso fora dela", () => {
  const base = { chave: undefined, t: undefined, aulaId: AULA, papel: "quadro" };
  assert.deepEqual(acessoPagina({ ...base, producao: true }), { ok: false, status: 503, erro: "pagina_nao_configurada" });
  assert.deepEqual(acessoPagina({ ...base, chave: "", producao: true }), { ok: false, status: 503, erro: "pagina_nao_configurada" });
  const dev = acessoPagina({ ...base, producao: false });
  assert.equal(dev.ok, true);
  assert.match(dev.aviso, /CHAMADA_CHAVE ausente/);
});

test("página de teste só fora de produção e só com aula 'teste'", () => {
  assert.equal(ehPaginaDeTeste("teste", false), true);
  assert.equal(ehPaginaDeTeste("teste", true), false);
  assert.equal(ehPaginaDeTeste(AULA, false), false);
});

// ---- rotas /api/chamada/* (falha fechada) ----

test("acessoChamada: com chave, cabeçalho certo passa; errado ou ausente 401", () => {
  for (const presenca of ["recall", "simulada"]) {
    for (const producao of [true, false]) {
      const base = { chave: CHAVE, producao, presenca };
      assert.deepEqual(acessoChamada({ ...base, recebida: CHAVE }), { ok: true });
      assert.deepEqual(acessoChamada({ ...base, recebida: null }), { ok: false, status: 401, erro: "nao_autorizado" });
      assert.deepEqual(acessoChamada({ ...base, recebida: "errada" }), { ok: false, status: 401, erro: "nao_autorizado" });
    }
  }
});

test("acessoChamada: sem chave falha fechada (503), salvo dev com presença simulada", () => {
  const sem = (producao, presenca) => acessoChamada({ chave: undefined, recebida: null, producao, presenca });
  assert.deepEqual(sem(true, "recall"), { ok: false, status: 503, erro: "chamada_nao_configurada" });
  assert.deepEqual(sem(true, "simulada"), { ok: false, status: 503, erro: "chamada_nao_configurada" });
  assert.deepEqual(sem(false, "recall"), { ok: false, status: 503, erro: "chamada_nao_configurada" });
  assert.equal(sem(false, "simulada").ok, true);
  assert.deepEqual(acessoChamada({ chave: "", recebida: "", producao: true, presenca: "recall" }), {
    ok: false,
    status: 503,
    erro: "chamada_nao_configurada",
  });
});

test("meeting_url: só https://meet.google.com/<código>", () => {
  for (const ok of ["https://meet.google.com/aaa-bbbb-ccc", "https://meet.google.com/aaa-bbbb-ccc?authuser=0", "https://MEET.google.com/x"]) {
    assert.equal(meetingUrlValida(ok), true, ok);
  }
  for (const ruim of [
    "",
    "meet.google.com/aaa-bbbb-ccc",
    "http://meet.google.com/aaa-bbbb-ccc",
    "https://meet.google.com",
    "https://meet.google.com/",
    "https://meet.google.com.evil.com/aaa",
    "https://evil.com/meet.google.com/aaa",
    "https://evilmeet.google.com/aaa",
    "https://zoom.us/j/123",
    "https://meet.google.com:8443/aaa",
    "https://user:pw@meet.google.com/aaa",
    "https://meet.google.com@evil.com/aaa",
    "javascript:alert(1)",
  ]) {
    assert.equal(meetingUrlValida(ruim), false, ruim);
  }
});

test("aula_id da chamada: mesmo formato do token do LiveKit", () => {
  assert.equal(aulaIdSeguro(AULA), true);
  assert.equal(aulaIdSeguro("teste"), true);
  for (const ruim of ["", "a b", "../x", "x".repeat(65), "a?t=1"]) assert.equal(aulaIdSeguro(ruim), false, ruim);
});
