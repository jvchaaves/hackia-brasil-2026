// Opt-in (não casa com tests/**/*.test.mjs). Prova que os stubs falam o dialeto que o servidor Next usa,
// usando o próprio @supabase/supabase-js do projeto. Rodar de web/: node tests/e2e-redacao/verificar-stubs.mjs
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { iniciarBanco, iniciarLivekit, iniciarTutoria } from "./stubs.mjs";
import { AULA_ANA, AULA_CAIO, ANA, semente } from "./fixtures.mjs";

const banco = await iniciarBanco(semente());
const tutoria = await iniciarTutoria();
const livekit = await iniciarLivekit();
let falhas = 0;
const passo = async (nome, fn) => {
  try {
    await fn();
    console.log(`PASS  ${nome}`);
  } catch (e) {
    falhas++;
    console.log(`FAIL  ${nome}\n      ${e.message}`);
  }
};

try {
  const db = createClient(banco.url, "chave-falsa", { auth: { persistSession: false, autoRefreshToken: false } });

  await passo("maybeSingle por id acha a aula", async () => {
    const { data, error } = await db.from("aulas").select("id, aluno_id, estado").eq("id", AULA_ANA).maybeSingle();
    assert.equal(error, null);
    assert.deepEqual(data, { id: AULA_ANA, aluno_id: ANA, estado: "em_andamento" });
  });
  await passo("maybeSingle sem linha devolve null, sem erro", async () => {
    const { data, error } = await db.from("aulas").select("id").eq("id", "b0000000-0000-4000-8000-0000000000ff").maybeSingle();
    assert.equal(error, null);
    assert.equal(data, null);
  });
  await passo("id que não é uuid dá 22P02, como o Postgres", async () => {
    const { error } = await db.from("aulas").select("id").eq("id", "nao-e-uuid").maybeSingle();
    assert.equal(error?.code, "22P02");
  });
  await passo("insert + select('id') devolve o id gerado e persiste", async () => {
    const { data, error } = await db
      .from("eventos")
      .insert({ tipo: "aula.redacao_corrigida", aula_id: AULA_ANA, dados: { x: 1 } })
      .select("id")
      .maybeSingle();
    assert.equal(error, null);
    assert.match(data.id, /^[0-9a-f-]{36}$/);
    assert.equal(banco.tabelas.eventos.length, 1);
    assert.deepEqual(banco.tabelas.eventos[0].dados, { x: 1 });
  });
  await passo("filtro in, order e range (paginação do caderno)", async () => {
    const { data } = await db.from("aulas").select("id").in("id", [AULA_ANA, AULA_CAIO]).order("id", { ascending: false }).range(0, 0);
    assert.deepEqual(data, [{ id: AULA_CAIO }]);
  });
  await passo("count exato com HEAD e filtro jsonb `dados->>id` (o que a rota V19 usa)", async () => {
    const { count, error } = await db.from("eventos").select("id", { count: "exact", head: true }).eq("tipo", "aula.redacao_corrigida").eq("aula_id", AULA_ANA).gte("criado_em", "2000-01-01T00:00:00.000Z");
    assert.equal(error, null);
    assert.equal(count, 1);
    const vazio = await db.from("eventos").select("id", { count: "exact", head: true }).eq("tipo", "outro");
    assert.equal(vazio.count, 0);
    const { data } = await db.from("eventos").select("dados").eq("dados->>x", "1").order("criado_em", { ascending: false }).limit(1).maybeSingle();
    assert.deepEqual(data, { dados: { x: 1 } });
    const nada = await db.from("eventos").select("dados").eq("dados->>x", "2").limit(1).maybeSingle();
    assert.equal(nada.data, null);
  });
  await passo("TutorIA: ok, erro e contrato de entrada", async () => {
    const corpo = JSON.stringify({ essay_theme: "t", essay_text: "x" });
    const ok = await fetch(`${tutoria.url}/redacao/correcao`, { method: "POST", headers: { "content-type": "application/json" }, body: corpo });
    assert.equal(ok.status, 200);
    assert.equal((await ok.json()).pontuacao_total, 720);
    const mal = await fetch(`${tutoria.url}/redacao/correcao`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    assert.equal(mal.status, 422);
    tutoria.modo = "erro";
    const erro = await fetch(`${tutoria.url}/redacao/correcao`, { method: "POST", body: corpo });
    assert.equal(erro.status, 500);
    assert.equal(tutoria.chamadas.length, 3);
  });
  await passo("LiveKit: SendData chega decodificado", async () => {
    const payload = Buffer.from(JSON.stringify({ id: "abc" })).toString("base64");
    await fetch(`${livekit.url}/twirp/livekit.RoomService/SendData`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer x" },
      body: JSON.stringify({ room: "aula_1", data: payload, kind: 0, topic: "redacao" }),
    });
    assert.deepEqual(livekit.pacotes().map((p) => [p.room, p.topic, p.dados]), [["aula_1", "redacao", { id: "abc" }]]);
  });
} finally {
  await Promise.all([banco.fechar(), tutoria.fechar(), livekit.fechar()]);
}
console.log(falhas ? `\n${falhas} falha(s)` : "\nstubs ok");
process.exit(falhas ? 1 : 0);
