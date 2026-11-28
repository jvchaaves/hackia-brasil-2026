// T40 · Bucket em memória do rate-limit e teto de gatilhos em voo.
// Rodar: cd web && node --test "tests/**/*.test.mjs"
import "../redacao/carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const rl = await import("../../src/lib/ratelimit.ts");

test("limite: deixa passar até max e recusa a partir do max+1", () => {
  rl.zerarLimites();
  const t0 = 1_000_000;
  const r = Array.from({ length: 7 }, () => rl.limite("x", 5, 60_000, t0));
  assert.deepEqual(r, [true, true, true, true, true, false, false]);
});

test("limite: janela vence e reabre", () => {
  rl.zerarLimites();
  for (let i = 0; i < 3; i++) rl.limite("y", 3, 1000, 0);
  assert.equal(rl.limite("y", 3, 1000, 999), false);
  assert.equal(rl.limite("y", 3, 1000, 1000), true);
});

test("limite: chaves independentes", () => {
  rl.zerarLimites();
  assert.equal(rl.limite("a", 1, 1000, 0), true);
  assert.equal(rl.limite("a", 1, 1000, 0), false);
  assert.equal(rl.limite("b", 1, 1000, 0), true);
});

test("checarLimite: por aluno, 429 {ok:false, erro:'limite'} na 31ª pergunta da hora", async () => {
  rl.zerarLimites();
  const h = new Headers({ "x-forwarded-for": "1.2.3.4" });
  for (let i = 0; i < 30; i++) assert.equal(rl.checarLimite("conversa", "ana", h), null);
  const r = rl.checarLimite("conversa", "ana", h);
  assert.equal(r.status, 429);
  assert.ok(Number(r.headers.get("retry-after")) > 0);
  const corpo = await r.json();
  assert.equal(corpo.ok, false);
  assert.equal(corpo.erro, "limite");
  // outro aluno no mesmo IP não é afetado
  assert.equal(rl.checarLimite("conversa", "bruno", h), null);
});

test("checarLimite: sem aluno, cai no IP do x-forwarded-for", () => {
  rl.zerarLimites();
  const ip1 = new Headers({ "x-forwarded-for": "9.9.9.9, 10.0.0.1" });
  const ip2 = new Headers({ "x-forwarded-for": "8.8.8.8" });
  for (let i = 0; i < 20; i++) assert.equal(rl.checarLimite("professorCronograma", null, ip1), null);
  assert.equal(rl.checarLimite("professorCronograma", null, ip1)?.status, 429);
  assert.equal(rl.checarLimite("professorCronograma", null, ip2), null);
  assert.equal(rl.ipDe(new Headers()), "anonimo");
});

test("dispararFila: com 5 em voo, a 6ª é adiada sem lançar", async () => {
  process.env.SUPABASE_URL = "http://x";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "x";
  delete process.env.DEMO_SEM_BANCO;
  const { dispararFila, MAX_FILAS_EM_VOO } = await import("../../src/ia/workers.ts");
  assert.equal(MAX_FILAS_EM_VOO, 5);
  let chamadas = 0;
  const soltar = [];
  const lenta = () => { chamadas++; return new Promise((r) => soltar.push(() => r({ ok: true, fila: "t", processados: [] }))); };
  const voando = Array.from({ length: 5 }, (_, i) => dispararFila(`t${i}`, lenta));
  await new Promise((r) => setImmediate(r));
  assert.equal(chamadas, 5);
  await dispararFila("t5", lenta); // retorna na hora, sem chamar o worker
  assert.equal(chamadas, 5);
  soltar.forEach((f) => f());
  await Promise.all(voando);
  await dispararFila("t6", async () => { chamadas++; return { ok: true, fila: "t6", processados: [] }; });
  assert.equal(chamadas, 6, "libera depois que as em voo terminam");
});
