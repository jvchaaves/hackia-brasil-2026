// D25 · Cartão de resumo em imagem: acesso (sessão ou `t` do papel resumo) antes de qualquer leitura,
// e o que entra no cartão. Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import "./carregar-tsx.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { assinarPagina, assinarResumo, verificarPagina, consultasDasPaginas, VALIDADE_RESUMO_S } = await import(
  "../../src/chamada/assinatura.ts"
);
const r = await import("../../src/components/aula/resumo-imagem.ts");

const CHAVE = "chave-de-teste";
const AULA = "90000000-0000-4000-8000-000000000001";
const ANA = "aluno-ana";
const CAIO = "aluno-caio";
const agoraMs = Date.UTC(2026, 10, 28, 18, 0, 0);
const expira = Math.floor(agoraMs / 1000) + 600;
const aula = (estado = "entregue", aluno_id = ANA, id = AULA) => ({ id, aluno_id, estado });

/** Dependências falsas que registram toda leitura. */
function deps(aulaRes, { linhas = [], artefatos = new Map([["resumo", { texto: "x" }]]) } = {}) {
  const leituras = [];
  return {
    leituras,
    buscarAula: async (id) => (leituras.push(["aula", id]), aulaRes),
    buscarPagina: async (id, de, ate) => (leituras.push(["quadro", id]), { ok: true, dados: linhas.slice(de, ate + 1) }),
    listarArtefatos: async (id) => (leituras.push(["artefatos", id]), { ok: true, dados: artefatos }),
  };
}
const carregar = (credencial, d, opcoes = { chave: CHAVE, agoraMs }) => r.carregarResumo(AULA, credencial, d, opcoes);

// ---- assinatura do papel resumo ----

test("papel resumo: assina e confere sem quebrar mascote e quadro", () => {
  const t = assinarPagina(CHAVE, AULA, "resumo", expira);
  assert.deepEqual(verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel: "resumo", agoraMs }), { ok: true });
  assert.equal(verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel: "quadro", agoraMs }).ok, false);
  assert.equal(verificarPagina({ chave: CHAVE, t, aulaId: AULA, papel: "mascote", agoraMs }).ok, false);
  const q = consultasDasPaginas(CHAVE, AULA, undefined, agoraMs);
  assert.deepEqual(Object.keys(q), ["mascote", "quadro"]);
});

test("t do mascote ou do quadro não abre o resumo; t do resumo de outra aula também não", () => {
  const v = (t) => r.verificarAssinaturaResumo({ chave: CHAVE, t, aulaId: AULA, agoraMs });
  assert.deepEqual(v(assinarPagina(CHAVE, AULA, "mascote", expira)), { ok: false, motivo: "assinatura_invalida" });
  assert.deepEqual(v(assinarPagina(CHAVE, AULA, "quadro", expira)), { ok: false, motivo: "assinatura_invalida" });
  assert.deepEqual(v(assinarPagina(CHAVE, "outra-aula", "resumo", expira)), { ok: false, motivo: "assinatura_invalida" });
  assert.deepEqual(v(assinarPagina("outra-chave", AULA, "resumo", expira)), { ok: false, motivo: "assinatura_invalida" });
  assert.deepEqual(v("lixo"), { ok: false, motivo: "assinatura_invalida" });
  assert.deepEqual(v(""), { ok: false, motivo: "assinatura_invalida" });
});

test("assinarResumo vale 30 min; vencida é recusada; validade longa demais também", () => {
  const t = assinarResumo(CHAVE, AULA, agoraMs);
  assert.equal(VALIDADE_RESUMO_S, 1800);
  const v = (tt, ms = agoraMs) => r.verificarAssinaturaResumo({ chave: CHAVE, t: tt, aulaId: AULA, agoraMs: ms });
  assert.deepEqual(v(t), { ok: true });
  assert.deepEqual(v(t, agoraMs + VALIDADE_RESUMO_S * 1000), { ok: true });
  assert.deepEqual(v(t, agoraMs + VALIDADE_RESUMO_S * 1000 + 1000), { ok: false, motivo: "assinatura_expirada" });
  const longa = assinarPagina(CHAVE, AULA, "resumo", Math.floor(agoraMs / 1000) + 7 * 24 * 3600);
  assert.deepEqual(v(longa), { ok: false, motivo: "assinatura_invalida" });
});

test("sem CHAMADA_CHAVE, `t` nunca vale (falha fechada)", () => {
  const t = assinarResumo(CHAVE, AULA, agoraMs);
  for (const chave of [undefined, ""]) {
    assert.deepEqual(r.verificarAssinaturaResumo({ chave, t, aulaId: AULA, agoraMs }), { ok: false, motivo: "nao_configurado" });
  }
});

// ---- carregarResumo: nada é lido sem acesso ----

test("assinatura ruim: nem a aula é lida", async () => {
  for (const [t, opcoes, motivo] of [
    ["lixo", undefined, "assinatura_invalida"],
    [assinarPagina(CHAVE, AULA, "quadro", expira), undefined, "assinatura_invalida"],
    [assinarResumo(CHAVE, AULA, agoraMs - 3600_000), undefined, "assinatura_expirada"],
    [assinarResumo(CHAVE, AULA, agoraMs), { chave: undefined, agoraMs }, "nao_configurado"],
  ]) {
    const d = deps({ ok: true, dados: aula() });
    const res = await carregar({ tipo: "assinatura", t }, d, opcoes);
    assert.deepEqual(res, { tipo: "negado", motivo });
    assert.deepEqual(d.leituras, []);
  }
});

test("assinatura boa: aula entregue abre; não entregue ou inexistente não lê quadro nem artefatos", async () => {
  const t = assinarResumo(CHAVE, AULA, agoraMs);
  const ok = deps({ ok: true, dados: aula("entregue", CAIO) }, { linhas: [{ seq: 1, payload: { tipo: "limpar_quadro" } }] });
  const res = await carregar({ tipo: "assinatura", t }, ok);
  assert.equal(res.tipo, "ok");
  assert.deepEqual(res.eventos, [{ tipo: "limpar_quadro" }]);
  assert.deepEqual(ok.leituras, [["aula", AULA], ["quadro", AULA], ["artefatos", AULA]]);

  for (const [aulaRes, motivo] of [
    [{ ok: true, dados: aula("concluida") }, "nao_entregue"],
    [{ ok: true, dados: aula(null) }, "nao_entregue"],
    [{ ok: true, dados: null }, "nao_encontrada"],
  ]) {
    const d = deps(aulaRes);
    assert.deepEqual(await carregar({ tipo: "assinatura", t }, d), { tipo: "negado", motivo });
    assert.deepEqual(d.leituras, [["aula", AULA]]);
  }
});

test("sessão: mesma regra do caderno (dono estrito + entregue); negado não lê quadro nem artefatos", async () => {
  const casos = [
    [aula("entregue", CAIO), ANA, "outro_aluno"],
    [aula("entregue", null), ANA, "outro_aluno"],
    [aula(), "", "outro_aluno"],
    [aula("em_andamento"), ANA, "nao_entregue"],
    [null, ANA, "nao_encontrada"],
  ];
  for (const [dadosAula, alunoId, motivo] of casos) {
    const d = deps({ ok: true, dados: dadosAula });
    assert.deepEqual(await carregar({ tipo: "sessao", alunoId }, d), { tipo: "negado", motivo });
    assert.deepEqual(d.leituras, [["aula", AULA]]);
  }
  const d = deps({ ok: true, dados: aula() });
  assert.equal((await carregar({ tipo: "sessao", alunoId: ANA }, d)).tipo, "ok");
});

test("lê quadro e artefatos pelo id que veio do banco, não pelo da URL", async () => {
  const d = deps({ ok: true, dados: aula("entregue", ANA, "id-do-banco") });
  const res = await carregar({ tipo: "sessao", alunoId: ANA }, d);
  assert.equal(res.tipo, "ok");
  assert.deepEqual(d.leituras.slice(1).map(([, id]) => id), ["id-do-banco", "id-do-banco"]);
});

test("erro honesto por etapa, sem cartão parcial", async () => {
  const sessao = { tipo: "sessao", alunoId: ANA };
  assert.deepEqual(await carregar(sessao, deps({ ok: false, erro: "banco fora" })), { tipo: "erro", etapa: "aula", erro: "banco fora" });
  const semQuadro = { ...deps({ ok: true, dados: aula() }), buscarPagina: async () => ({ ok: false, erro: "timeout" }) };
  assert.deepEqual(await carregar(sessao, semQuadro), { tipo: "erro", etapa: "eventos", erro: "timeout" });
  const semArtefatos = { ...deps({ ok: true, dados: aula() }), listarArtefatos: async () => ({ ok: false, erro: "rls" }) };
  assert.deepEqual(await carregar(sessao, semArtefatos), { tipo: "erro", etapa: "artefatos", erro: "rls" });
});

// ---- conteúdo do cartão ----

const topico = (titulo, descricao = "") => ({ titulo, descricao, instante_ms: null, fala: null });

test("tópicos: no máximo 5, sem repetir; com menos de 3, completa com os marcadores do resumo", () => {
  const muitos = ["A", "B", "C", "D", "E", "F"].map((x) => topico(x, `sobre ${x}`));
  assert.deepEqual(r.topicosDoCartao(muitos, null).map((t) => t.titulo), ["A", "B", "C", "D", "E"]);
  const resumo = { titulo: "", capitulo: null, texto: "## Meiose I\n- Os **homólogos** se separam.\n- A\n* Crossing-over na prófase I" };
  const poucos = r.topicosDoCartao([topico("A", "x")], resumo);
  assert.deepEqual(poucos.map((t) => t.titulo), ["A", "Os homólogos se separam.", "Crossing-over na prófase I"]);
  assert.deepEqual(r.topicosDoCartao([], null), []);
});

test("próxima tarefa: primeiro exercício (sem gabarito); sem exercício, ponto de atenção", () => {
  const ex = [{ numero: 1, tipo: "aberta", enunciado: "Quantos cromossomos tem o gameta?", alternativas: [], gabarito: "23", explicacao: "", duvida_relacionada: null }];
  const pontos = [{ ponto: "Redução na meiose I", motivo: "errou a questão 2", sugestao_proxima_aula: "" }];
  const t1 = r.proximaTarefa(ex, pontos);
  assert.deepEqual(t1, { rotulo: "Próxima tarefa", texto: "Quantos cromossomos tem o gameta?" });
  assert.doesNotMatch(JSON.stringify(t1), /23/);
  const t2 = r.proximaTarefa([], pontos);
  assert.deepEqual(t2, { rotulo: "Para revisar", texto: "Redução na meiose I" });
  assert.doesNotMatch(JSON.stringify(t2), /errou/);
  assert.equal(r.proximaTarefa([], []), null);
});

test("miniaturas: as 3 folhas mais densas, na ordem da aula; seta e destaque não contam", () => {
  const el = (id) => ({ elemento: { id }, area: "sup_esq", ordem: 0 });
  const sobre = (id) => ({ elemento: { id }, area: null, ordem: 0 });
  const folha = (n, extras = 0) => ({ elementos: [...Array.from({ length: n }, (_, i) => el(`e${i}`)), ...Array.from({ length: extras }, (_, i) => sobre(`s${i}`))] });
  const folhas = [folha(2, 5), folha(4), folha(0, 2), folha(5), folha(4), folha(1)];
  assert.deepEqual(r.folhasMaisDensas(folhas).map((f) => f.numero), [2, 4, 5]);
  assert.deepEqual(r.folhasMaisDensas([folha(0, 3)]), []);
  assert.deepEqual(r.folhasMaisDensas(folhas, 2).map((f) => f.numero), [2, 4]);
});

test("encurtar e data por extenso", () => {
  assert.equal(r.encurtar("curto", 10), "curto");
  const longo = r.encurtar("uma frase bem comprida que não cabe no cartão", 20);
  assert.ok(longo.length <= 20 && longo.endsWith("…"), longo);
  assert.equal(r.dataPorExtenso("2026-11-27T18:00:00Z"), "27 de novembro de 2026");
  assert.equal(r.dataPorExtenso(null), "");
  assert.equal(r.dataPorExtenso("não é data"), "");
});
