// V19 · regras da redação na aula. Rodar de web/: node --test "tests/**/*.test.mjs"
import "../chamada/carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { enviarRedacao, lerRedacao, enviarLink, urlComTls, linkDaRedacao, mensagemDoLink, validarCorpo, acessoInterno, Trava, LIMITES } =
  await import("../../src/redacao/aula.ts");

const AULA = "3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b";
const OUTRA = "9a9a9a9a-1111-4222-8333-444455556666";
const ANA = "aaaaaaaa-0000-4000-8000-000000000001";
const BETO = "bbbbbbbb-0000-4000-8000-000000000002";
const RED = "cccccccc-0000-4000-8000-000000000003";
const CHAVE = "chave-de-teste";

const correcao = (fonte = "tutoria") => ({
  competencias: { 1: { nota: 160, comentario: "c1" }, 2: { nota: 160, comentario: "c2" }, 3: { nota: 120, comentario: "c3" }, 4: { nota: 160, comentario: "c4" }, 5: { nota: 120, comentario: "c5" } },
  pontuacao_total: 720,
  feedback_geral: "ok",
  fonte,
});

/** Dependências falsas que registram o que foi chamado (gastar = corrigir, gravar = persistir). */
function falsoEnvio(sob = {}) {
  const chamadas = { corrigir: 0, persistir: [], avisar: [] };
  const deps = {
    alunoId: async () => ANA,
    semBanco: () => false,
    buscarAula: async (id) => (id === AULA ? { id: AULA, aluno_id: ANA, estado: "em_andamento", recall_bot_id: "bot-1" } : null),
    corretor: () => ({ nome: "tutoria", url: "https://tutoria.exemplo.app" }),
    correcoesRecentes: async () => 0,
    corrigir: async () => {
      chamadas.corrigir++;
      return correcao();
    },
    persistir: async (reg) => {
      chamadas.persistir.push(reg);
      return RED;
    },
    avisarSala: async (aulaId, id) => {
      chamadas.avisar.push({ aulaId, id });
      return true;
    },
    trava: new Trava(),
    ...sob,
  };
  return { deps, chamadas };
}

const corpoOk = { tema: "Desafios da mobilidade urbana no Brasil", texto: "Primeiro parágrafo.\n\nSegundo parágrafo." };
const json = (v) => async () => v;

// ---------- POST do aluno ----------

test("envio ok: corrige, persiste {aula,tema,texto,correcao}, avisa a sala com só o id e responde {id,entregue,fonte}", async () => {
  const { deps, chamadas } = falsoEnvio();
  const r = await enviarRedacao(deps, AULA, json({ ...corpoOk, aluno_id: BETO, bot_id: "x" }));
  assert.equal(r.status, 201);
  assert.deepEqual(r.corpo, { id: RED, entregue: true, fonte: "tutoria" });
  assert.equal(chamadas.corrigir, 1);
  assert.equal(chamadas.persistir[0].aula.aluno_id, ANA, "aluno vem da sessão, nunca do corpo");
  assert.equal(chamadas.persistir[0].texto, corpoOk.texto, "parágrafos preservados");
  assert.deepEqual(chamadas.avisar, [{ aulaId: AULA, id: RED }]);
});

test("sem sessão: 401 sem gastar nem gravar", async () => {
  const { deps, chamadas } = falsoEnvio({ alunoId: async () => null });
  const r = await enviarRedacao(deps, AULA, json(corpoOk));
  assert.equal(r.status, 401);
  assert.equal(chamadas.corrigir, 0);
  assert.equal(chamadas.persistir.length, 0);
});

test("aula de outro aluno: 403 sem gastar nem gravar", async () => {
  const { deps, chamadas } = falsoEnvio({ alunoId: async () => BETO });
  const r = await enviarRedacao(deps, AULA, json(corpoOk));
  assert.deepEqual(r, { status: 403, corpo: { erro: "outro_aluno" } });
  assert.equal(chamadas.corrigir + chamadas.persistir.length + chamadas.avisar.length, 0);
});

test("aula inexistente ou id fora do formato: 404 sem consultar o corretor", async () => {
  const { deps, chamadas } = falsoEnvio();
  assert.equal((await enviarRedacao(deps, OUTRA, json(corpoOk))).status, 404);
  assert.equal((await enviarRedacao(deps, "../../x", json(corpoOk))).status, 404);
  assert.equal(chamadas.corrigir, 0);
});

test("modo demo sem banco: falha honesta 503, sem aluno padrão compartilhado", async () => {
  const { deps, chamadas } = falsoEnvio({ semBanco: () => true });
  const r = await enviarRedacao(deps, AULA, json(corpoOk));
  assert.deepEqual(r, { status: 503, corpo: { erro: "redacao_requer_banco" } });
  assert.equal(chamadas.corrigir, 0);
});

test("aula sem chamada viva: 409", async () => {
  const { deps, chamadas } = falsoEnvio({ buscarAula: async () => ({ id: AULA, aluno_id: ANA, estado: "entregue", recall_bot_id: null }) });
  assert.equal((await enviarRedacao(deps, AULA, json(corpoOk))).status, 409);
  assert.equal(chamadas.corrigir, 0);
});

test("TutorIA por http público: limitação aceita na demo, corrige e avisa no log", async () => {
  const http = falsoEnvio({ corretor: () => ({ nome: "tutoria", url: "http://tutoria.exemplo.app:8000" }) });
  const avisar = console.warn;
  const avisos = [];
  console.warn = (m) => avisos.push(String(m));
  try {
    assert.equal((await enviarRedacao(http.deps, AULA, json(corpoOk))).status, 201);
  } finally {
    console.warn = avisar;
  }
  assert.equal(http.chamadas.corrigir, 1);
  assert.ok(avisos.some((m) => m.includes("sem TLS")) && !avisos.some((m) => m.includes(corpoOk.texto)));
  const local = falsoEnvio({ corretor: () => ({ nome: "tutoria", url: "http://localhost:8000" }) });
  assert.equal((await enviarRedacao(local.deps, AULA, json(corpoOk))).status, 201);
  const simulada = falsoEnvio({ corretor: () => ({ nome: "simulada" }) });
  assert.equal((await enviarRedacao(simulada.deps, AULA, json(corpoOk))).status, 201);
});

test("corpo inválido: 400 sem gastar", async () => {
  const { deps, chamadas } = falsoEnvio();
  assert.equal((await enviarRedacao(deps, AULA, json({ texto: "x" }))).corpo.erro, "tema_obrigatorio");
  assert.equal((await enviarRedacao(deps, AULA, json({ tema: "t", texto: "   " }))).corpo.erro, "texto_obrigatorio");
  assert.equal((await enviarRedacao(deps, AULA, json({ tema: "t", texto: "a".repeat(LIMITES.texto + 1) }))).corpo.erro, "texto_longo");
  assert.equal((await enviarRedacao(deps, AULA, async () => { throw new SyntaxError("x"); })).corpo.erro, "json_invalido");
  assert.equal(chamadas.corrigir, 0);
});

test("limite por hora: 429 sem gastar", async () => {
  const { deps, chamadas } = falsoEnvio({ correcoesRecentes: async () => LIMITES.correcoesPorHora });
  assert.deepEqual(await enviarRedacao(deps, AULA, json(corpoOk)), { status: 429, corpo: { erro: "limite_de_correcoes" } });
  assert.equal(chamadas.corrigir, 0);
});

test("duas correções simultâneas da mesma aula: a segunda leva 409 e só uma gasta", async () => {
  let liberar;
  const segura = new Promise((r) => (liberar = r));
  const { deps, chamadas } = falsoEnvio({
    corrigir: async () => {
      chamadas.corrigir++;
      await segura;
      return correcao();
    },
  });
  const primeira = enviarRedacao(deps, AULA, json(corpoOk));
  await new Promise((r) => setImmediate(r));
  assert.equal((await enviarRedacao(deps, AULA, json(corpoOk))).corpo.erro, "correcao_em_andamento");
  liberar();
  assert.equal((await primeira).status, 201);
  assert.equal(chamadas.corrigir, 1);
  assert.equal((await enviarRedacao(deps, AULA, json(corpoOk))).status, 201, "trava solta depois");
});

test("persistência falhou: 503 e a sala não é avisada; aviso falhou: entregue=false", async () => {
  const p = falsoEnvio({ persistir: async () => { throw new Error("db"); } });
  assert.deepEqual(await enviarRedacao(p.deps, AULA, json(corpoOk)), { status: 503, corpo: { erro: "persistencia" } });
  assert.equal(p.chamadas.avisar.length, 0);
  const a = falsoEnvio({ avisarSala: async () => { throw new Error("lk"); } });
  assert.deepEqual((await enviarRedacao(a.deps, AULA, json(corpoOk))).corpo, { id: RED, entregue: false, fonte: "tutoria" });
});

test("fallback simulado é informado na fonte", async () => {
  const { deps } = falsoEnvio({ corrigir: async () => correcao("simulada_fallback") });
  assert.equal((await enviarRedacao(deps, AULA, json(corpoOk))).corpo.fonte, "simulada_fallback");
});

// ---------- GET interno ----------

const reg = { id: RED, tema: "T", texto: "X", correcao: correcao() };

test("GET interno: sem CHAMADA_CHAVE no servidor é 503 (falha fechada), chave errada 401", async () => {
  const buscarRedacao = async () => reg;
  assert.equal((await lerRedacao({ chave: undefined, buscarRedacao }, CHAVE, AULA, RED)).status, 503);
  assert.equal((await lerRedacao({ chave: "", buscarRedacao }, "", AULA, RED)).status, 503);
  assert.equal((await lerRedacao({ chave: CHAVE, buscarRedacao }, null, AULA, RED)).status, 401);
  assert.equal((await lerRedacao({ chave: CHAVE, buscarRedacao }, "outra", AULA, RED)).status, 401);
});

test("GET interno: aula_id obrigatório, id opcional; nunca devolve redação de outra aula", async () => {
  const pedidos = [];
  const buscarRedacao = async (a, i) => {
    pedidos.push([a, i]);
    if (a !== AULA) return null;
    if (i !== null && i !== RED) return null;
    return { aula_id: AULA, dados: { ...reg, extra: "nao" } };
  };
  assert.equal((await lerRedacao({ chave: CHAVE, buscarRedacao }, CHAVE, null, RED)).status, 400);
  assert.equal((await lerRedacao({ chave: CHAVE, buscarRedacao }, CHAVE, AULA, "nao-uuid")).status, 400);
  assert.equal(pedidos.length, 0);
  assert.deepEqual(await lerRedacao({ chave: CHAVE, buscarRedacao }, CHAVE, AULA, RED), { status: 200, corpo: reg });
  assert.deepEqual(await lerRedacao({ chave: CHAVE, buscarRedacao }, CHAVE, AULA, null), { status: 200, corpo: reg }, "sem id: a última desta aula");
  assert.deepEqual(pedidos.at(-1), [AULA, null]);
  assert.equal((await lerRedacao({ chave: CHAVE, buscarRedacao }, CHAVE, OUTRA, RED)).status, 404, "redação de outra aula não vaza");
  const vazado = async () => ({ aula_id: OUTRA, dados: reg });
  assert.equal((await lerRedacao({ chave: CHAVE, buscarRedacao: vazado }, CHAVE, AULA, null)).status, 404, "banco devolveu outra aula: 404");
});

// ---------- POST interno (link no chat) ----------

function falsoLink(sob = {}) {
  const chamadas = { chat: [], registrados: 0 };
  const deps = {
    chave: CHAVE,
    producao: true,
    urlPublica: "https://tutor.exemplo.app/qualquer/caminho?x=1",
    recallPronto: () => true,
    buscarAula: async (id) => (id === AULA ? { id: AULA, aluno_id: ANA, estado: "em_andamento", recall_bot_id: "bot-do-banco" } : null),
    linksEnviados: async () => ({ total: 0, ultimoMs: null }),
    enviarChat: async (bot, msg) => {
      chamadas.chat.push({ bot, msg });
      return { ok: true };
    },
    registrarLink: async () => {
      chamadas.registrados++;
    },
    trava: new Trava(),
    agoraMs: () => 1_000_000,
    ...sob,
  };
  return { deps, chamadas };
}

test("link: usa o bot do banco e a origem da URL_PUBLICA, ignorando bot/url/mensagem do cliente", async () => {
  const { deps, chamadas } = falsoLink();
  const r = await enviarLink(deps, CHAVE, json({ aula_id: AULA, bot_id: "bot-do-cliente", url: "https://mal.exemplo", mensagem: "spam" }));
  assert.deepEqual(r, { status: 200, corpo: { ok: true, enviado: true } });
  assert.equal(chamadas.chat[0].bot, "bot-do-banco");
  assert.match(chamadas.chat[0].msg, new RegExp(`https://tutor\\.exemplo\\.app/aulas/${AULA}/redacao$`));
  assert.ok(!chamadas.chat[0].msg.includes("mal.exemplo") && !chamadas.chat[0].msg.includes("spam"));
  assert.ok(chamadas.chat[0].msg.length <= LIMITES.mensagemChat);
  assert.equal(chamadas.registrados, 1);
});

test("link: falha fechada sem chave e com chave errada", async () => {
  assert.equal((await enviarLink(falsoLink({ chave: undefined }).deps, CHAVE, json({ aula_id: AULA }))).status, 503);
  const { deps, chamadas } = falsoLink();
  assert.equal((await enviarLink(deps, "errada", json({ aula_id: AULA }))).status, 401);
  assert.equal(chamadas.chat.length, 0);
});

test("link: anti-spam por intervalo e por total, contados no banco", async () => {
  const recente = falsoLink({ linksEnviados: async () => ({ total: 1, ultimoMs: 1_000_000 - 10_000 }) });
  assert.deepEqual(await enviarLink(recente.deps, CHAVE, json({ aula_id: AULA })), { status: 429, corpo: { erro: "link_recente" } });
  const muitos = falsoLink({ linksEnviados: async () => ({ total: LIMITES.linksPorAula, ultimoMs: 0 }) });
  assert.equal((await enviarLink(muitos.deps, CHAVE, json({ aula_id: AULA }))).corpo.erro, "limite_de_links");
  const antigo = falsoLink({ linksEnviados: async () => ({ total: 1, ultimoMs: 1_000_000 - LIMITES.intervaloLinkMs }) });
  assert.equal((await enviarLink(antigo.deps, CHAVE, json({ aula_id: AULA }))).status, 200);
  assert.equal(recente.chamadas.chat.length + muitos.chamadas.chat.length, 0);
});

test("link: URL_PUBLICA sem TLS em produção, Recall simulado, aula sem bot ou encerrada são recusados", async () => {
  assert.equal((await enviarLink(falsoLink({ urlPublica: "http://tutor.exemplo.app" }).deps, CHAVE, json({ aula_id: AULA }))).corpo.erro, "url_publica_invalida");
  assert.equal((await enviarLink(falsoLink({ urlPublica: undefined }).deps, CHAVE, json({ aula_id: AULA }))).corpo.erro, "url_publica_invalida");
  assert.equal((await enviarLink(falsoLink({ recallPronto: () => false }).deps, CHAVE, json({ aula_id: AULA }))).corpo.erro, "recall_nao_configurado");
  const semBot = falsoLink({ buscarAula: async () => ({ id: AULA, aluno_id: ANA, estado: "em_andamento", recall_bot_id: null }) });
  assert.equal((await enviarLink(semBot.deps, CHAVE, json({ aula_id: AULA }))).corpo.erro, "sem_bot");
  const encerrada = falsoLink({ buscarAula: async () => ({ id: AULA, aluno_id: ANA, estado: "concluida", recall_bot_id: "b" }) });
  assert.equal((await enviarLink(encerrada.deps, CHAVE, json({ aula_id: AULA }))).status, 409);
  assert.equal((await enviarLink(falsoLink().deps, CHAVE, json({ aula_id: OUTRA }))).status, 404);
  assert.equal((await enviarLink(falsoLink().deps, CHAVE, json({ aula_id: "nao-uuid" }))).status, 400);
});

test("link: erro do Recall vira o status mapeado e não registra envio", async () => {
  const { deps, chamadas } = falsoLink({ enviarChat: async () => ({ ok: false, status: 409, erro: "bot_fora_da_chamada" }) });
  assert.deepEqual(await enviarLink(deps, CHAVE, json({ aula_id: AULA })), { status: 409, corpo: { erro: "bot_fora_da_chamada" } });
  assert.equal(chamadas.registrados, 0);
});

// ---------- Regras puras ----------

test("urlComTls: https sim; http só localhost; credenciais e lixo não", () => {
  assert.equal(urlComTls("https://tutoria.exemplo.app"), true);
  assert.equal(urlComTls("http://localhost:8000"), true);
  assert.equal(urlComTls("http://127.0.0.1:8000"), true);
  assert.equal(urlComTls("http://[::1]:8000"), true);
  assert.equal(urlComTls("http://54.1.2.3:8000"), false);
  assert.equal(urlComTls("http://localhost.exemplo.app"), false);
  assert.equal(urlComTls("https://u:s@tutoria.exemplo.app"), false);
  assert.equal(urlComTls(undefined), false);
  assert.equal(urlComTls("ftp://x"), false);
});

test("linkDaRedacao: só a origem; http localhost só fora de produção", () => {
  assert.equal(linkDaRedacao("https://t.app/a/b?c=1#d", AULA, true), `https://t.app/aulas/${AULA}/redacao`);
  assert.equal(linkDaRedacao("http://localhost:3000", AULA, false), `http://localhost:3000/aulas/${AULA}/redacao`);
  assert.equal(linkDaRedacao("http://localhost:3000", AULA, true), null);
  assert.equal(linkDaRedacao("javascript:alert(1)", AULA, false), null);
  assert.ok(mensagemDoLink("https://t.app/" + "a".repeat(600)).length <= LIMITES.mensagemChat);
});

test("validarCorpo normaliza quebras de linha sem juntar parágrafos", () => {
  assert.deepEqual(validarCorpo({ tema: "  T ", texto: "  a\r\n\r\nb  " }), { ok: true, tema: "T", texto: "a\n\nb" });
  assert.equal(validarCorpo([]).ok, false);
  assert.equal(validarCorpo(null).ok, false);
});

test("acessoInterno compara em tempo constante e falha fechada", () => {
  assert.equal(acessoInterno(CHAVE, CHAVE), null);
  assert.equal(acessoInterno(undefined, CHAVE).status, 503);
  assert.equal(acessoInterno(CHAVE, CHAVE + "x").status, 401);
});
