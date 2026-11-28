// V19 · Redações no caderno: acesso antes da leitura, ligação determinística dos grifos e tentativas.
// Rodar da raiz: node --test "web/tests/**/*.test.mjs". Dados fictícios.
import { test } from "node:test";
import assert from "node:assert/strict";
import "../quadro/carregar.mjs";

const {
  carregarRedacoesDaAula,
  extrairMarcas,
  ligarMarca,
  montarDocumentos,
  normalizarRedacoes,
  paragrafosDaRedacao,
  TIPO_EVENTO_REDACAO,
} = await import("../../src/components/aula/documento-redacao.ts");

const ANA = "aluno-ana";
const CAIO = "aluno-caio";
const P1 = "A tecnologia muda a escola. A escola precisa mudar junto.";
const P2 = "Por isso, o governo deve investir em formação de professores.";
const P3 = "Em suma, a escola muda.";
const TEXTO = `${P1}\r\n\r\n  ${P2}  \n${P3}\n`;

const correcao = (fonte) => ({
  fonte,
  pontuacao_total: 720,
  feedback_geral: "geral",
  competencias: {
    1: { nota: 160, comentario: "Boa escrita formal." },
    3: { nota: 120, comentario: "Argumento pouco desenvolvido." },
  },
});
const dados = (extra = {}) => ({ id: "red-1", tema: "Escola e tecnologia", texto: TEXTO, correcao: correcao("tutoria"), ...extra });
const aula = (estado = "entregue", aluno_id = ANA) => ({ id: "aula-1", aluno_id, estado });
const texto = (id, conteudo) => ({ id, tipo: "texto", conteudo });
const desenhar = (...elementos) => ({ v: 1, tipo: "desenhar", elementos });

function deps(aulaRes, eventos = [dados()], demo = false) {
  const leituras = [];
  return {
    leituras,
    demo,
    buscarAula: async () => aulaRes,
    buscarEventosRedacao: async (aulaId) => (leituras.push(aulaId), { ok: true, dados: eventos }),
  };
}

const redacoes = (lista = [dados()]) => normalizarRedacoes(lista, ANA);
const marca = (conteudo) => extrairMarcas([desenhar(texto("g", conteudo))])[0];

test("contrato do evento", () => {
  assert.equal(TIPO_EVENTO_REDACAO, "aula.redacao_corrigida");
});

test("sem posse, sem entrega, sem aula ou em demo: eventos de redação nunca são lidos", async () => {
  const casos = [
    [{ ok: true, dados: aula("entregue", CAIO) }, false, "negado"],
    [{ ok: true, dados: aula("entregue", null) }, false, "negado"],
    [{ ok: true, dados: aula("concluida") }, false, "negado"],
    [{ ok: true, dados: null }, false, "negado"],
    [{ ok: false, erro: "banco fora" }, false, "erro"],
    [{ ok: true, dados: aula() }, true, "fora"],
  ];
  for (const [aulaRes, demo, tipo] of casos) {
    const d = deps(aulaRes, [dados()], demo);
    const r = await carregarRedacoesDaAula(ANA, "aula-1", [], d);
    assert.equal(r.tipo, tipo);
    assert.equal("documentos" in r, false);
    assert.deepEqual(d.leituras, []);
  }
  const vazio = deps({ ok: true, dados: aula() });
  assert.equal((await carregarRedacoesDaAula("", "aula-1", [], vazio)).tipo, "negado");
  assert.deepEqual(vazio.leituras, []);
});

test("dono com aula entregue lê pelo id do banco; erro de leitura é honesto", async () => {
  const d = deps({ ok: true, dados: { ...aula(), id: "aula-banco" } });
  const r = await carregarRedacoesDaAula(ANA, "aula-1", [], d);
  assert.equal(r.tipo, "ok");
  assert.deepEqual(d.leituras, ["aula-banco"]);
  assert.equal(r.documentos[0].paragrafos.length, 3);

  const falhou = await carregarRedacoesDaAula(ANA, "aula-1", [], {
    demo: false,
    buscarAula: async () => ({ ok: true, dados: aula() }),
    buscarEventosRedacao: async () => ({ ok: false, erro: "timeout" }),
  });
  assert.deepEqual(falhou, { tipo: "erro", etapa: "redacoes", erro: "timeout" });
});

test("parágrafos: CRLF, pontas e linhas vazias; numeração 1-based", () => {
  assert.deepEqual(paragrafosDaRedacao(TEXTO), [P1, P2, P3]);
  const doc = montarDocumentos(redacoes(), [])[0];
  assert.deepEqual(doc.paragrafos.map((p) => p.numero), [1, 2, 3]);
  assert.deepEqual(doc.paragrafos.map((p) => p.segmentos), [P1, P2, P3].map((t) => [{ texto: t, grifado: false }]));
});

test("normalização: outro aluno, inválidos e repetidos ficam fora; notas nunca saem", () => {
  const lista = normalizarRedacoes(
    [
      dados(),
      dados({ texto: "versão repetida diferente" }),
      dados({ id: "red-caio", aluno_id: CAIO }),
      { id: "red-vazia", tema: "x", texto: "  \n " },
      { tema: "sem id", texto: "abc" },
      null,
      "lixo",
      dados({ id: "red-ana", aluno_id: ANA, correcao: correcao("simulada") }),
    ],
    ANA,
  );
  assert.deepEqual(lista.map((r) => r.id), ["red-1", "red-ana"]);
  assert.equal(lista[0].texto, TEXTO);
  assert.deepEqual(lista[0].comentarios, { 1: "Boa escrita formal.", 3: "Argumento pouco desenvolvido." });
  assert.deepEqual(lista[1].comentarios, {}, "simulada: sem diagnóstico");
  const json = JSON.stringify(montarDocumentos(lista, []));
  assert.equal(/nota|pontuacao|720|160|feedback_geral/.test(json), false);
});

test("ligação por redacao_id + paragrafo (1-based) com grifo único", () => {
  const r = redacoes();
  assert.deepEqual(ligarMarca(marca({ redacao_id: "red-1", paragrafo: 2, texto: P2, grifo: "investir" }), r), {
    redacaoId: "red-1",
    paragrafo: 1,
    inicio: P2.indexOf("investir"),
    fim: P2.indexOf("investir") + "investir".length,
  });
  assert.ok(ligarMarca(marca({ redacao_id: "red-1", paragrafo: 2, grifo: "investir" }), r));
});

test("sem ligação determinística, não marca", () => {
  const r = redacoes([dados(), dados({ id: "red-2", texto: `${P1}\nOutro fim.` })]);
  const nulos = {
    "grifo repetido no parágrafo": { redacao_id: "red-1", paragrafo: 1, grifo: "escola" },
    "grifo fora do parágrafo indicado": { redacao_id: "red-1", paragrafo: 1, grifo: "investir" },
    "paragrafo além do fim": { redacao_id: "red-1", paragrafo: 4, grifo: "muda" },
    "paragrafo zero": { redacao_id: "red-1", paragrafo: 0, grifo: "tecnologia" },
    "paragrafo não inteiro": { redacao_id: "red-1", paragrafo: "1", grifo: "tecnologia" },
    "texto diverge do parágrafo": { redacao_id: "red-1", paragrafo: 1, texto: "A tecnologia muda a escola.", grifo: "tecnologia" },
    "redacao_id desconhecido": { redacao_id: "red-x", paragrafo: 1, grifo: "tecnologia" },
    "redacao_id não string": { redacao_id: 1, paragrafo: 1, grifo: "tecnologia" },
    "texto igual em duas redações": { texto: P1, grifo: "tecnologia" },
    "grifo sem metadados em duas redações": { grifo: "tecnologia" },
    "grifo com caixa diferente": { redacao_id: "red-1", paragrafo: 1, grifo: "Tecnologia muda" },
    "grifo inventado": { redacao_id: "red-1", grifo: "trecho que o aluno não escreveu" },
  };
  for (const [caso, conteudo] of Object.entries(nulos)) assert.equal(ligarMarca(marca(conteudo), r), null, caso);
  assert.ok(ligarMarca(marca({ grifo: "governo" }), r), "único em todo o conjunto liga");
  assert.ok(ligarMarca(marca({ redacao_id: "red-2", grifo: "Outro" }), r));
  assert.ok(ligarMarca(marca({ texto: P2, grifo: "governo" }), redacoes()), "texto literal do parágrafo, sem índice");
});

test("extração: só elementos texto com grifo de eventos desenhar", () => {
  const eventos = [
    { tipo: "limpar_quadro" },
    { tipo: "destacar", id: "g" },
    { tipo: "estado_completo", elementos: [texto("x", { grifo: "governo" })] },
    desenhar({ id: "t", tipo: "titulo", conteudo: { texto: "Título", grifo: "governo" } }, texto("vazio", { texto: P2, grifo: "  " })),
    desenhar(texto("ok", { texto: P2, grifo: "governo", competencia: 3, revisao: "  Nova versão.  " })),
    { lixo: true },
    null,
  ];
  assert.deepEqual(extrairMarcas(eventos), [
    { grifo: "governo", redacaoId: undefined, paragrafo: undefined, texto: P2, recorte: false, competencia: "3", revisao: "Nova versão." },
  ]);
  assert.equal(extrairMarcas([desenhar(texto("c", { grifo: "governo", competencia: "9" }))])[0].competencia, null);
});

test("tentativas do aluno ao lado do grifo, em ordem, sem repetir; mesmo id que corrige vira um grifo só", () => {
  const base = { redacao_id: "red-1", paragrafo: 2, texto: P2, grifo: "deve investir", competencia: "5" };
  const eventos = [
    desenhar(texto("g1", base)),
    desenhar(texto("g1", { ...base, revisao: "o Estado deve financiar a formação." })),
    { tipo: "limpar_quadro" },
    desenhar(texto("g9", { ...base, revisao: "o Estado deve financiar a formação." })),
    desenhar(texto("g9", { ...base, revisao: "o MEC deve financiar a formação continuada." })),
    desenhar(texto("c1", { redacao_id: "red-1", paragrafo: 3, grifo: "Em suma", competencia: "4" })),
  ];
  const doc = montarDocumentos(redacoes(), eventos)[0];
  assert.deepEqual(doc.paragrafos[0].grifos, []);
  assert.deepEqual(doc.paragrafos[1].grifos, [
    {
      trecho: "deve investir",
      competencia: "5",
      tentativas: ["o Estado deve financiar a formação.", "o MEC deve financiar a formação continuada."],
    },
  ]);
  const i = P2.indexOf("deve investir");
  assert.deepEqual(doc.paragrafos[1].segmentos, [
    { texto: P2.slice(0, i), grifado: false },
    { texto: "deve investir", grifado: true },
    { texto: P2.slice(i + "deve investir".length), grifado: false },
  ]);
  assert.deepEqual(doc.paragrafos[2].segmentos[0], { texto: "Em suma", grifado: true });
  assert.equal(doc.paragrafos[2].grifos[0].tentativas.length, 0);
});

test("grifos sobrepostos viram um trecho grifado; documento continua completo", () => {
  const eventos = [
    desenhar(texto("a", { redacao_id: "red-1", paragrafo: 2, grifo: "o governo deve" })),
    desenhar(texto("b", { redacao_id: "red-1", paragrafo: 2, grifo: "deve investir" })),
  ];
  const p = montarDocumentos(redacoes(), eventos)[0].paragrafos[1];
  assert.deepEqual(p.segmentos.filter((s) => s.grifado).map((s) => s.texto), ["o governo deve investir"]);
  assert.equal(p.segmentos.map((s) => s.texto).join(""), P2);
  assert.equal(p.grifos.length, 2);
});

test("marcação HTML no texto é só texto: segmentos guardam a string literal", () => {
  const html = 'Eu escrevi <script>alert("x")</script> e <b>negrito</b>.';
  const lista = normalizarRedacoes([dados({ texto: html })], ANA);
  const p = montarDocumentos(lista, [desenhar(texto("h", { redacao_id: "red-1", grifo: "<b>negrito</b>" }))])[0].paragrafos[0];
  assert.equal(p.segmentos.map((s) => s.texto).join(""), html);
  assert.deepEqual(p.segmentos.find((s) => s.grifado), { texto: "<b>negrito</b>", grifado: true });
});

test("grifo de redação de outra aula ou aluno não aparece: só liga às redações carregadas", async () => {
  const eventos = [desenhar(texto("g", { redacao_id: "red-caio", paragrafo: 1, grifo: "tecnologia" }))];
  const d = deps({ ok: true, dados: aula() }, [dados(), dados({ id: "red-caio", aluno_id: CAIO })]);
  const r = await carregarRedacoesDaAula(ANA, "aula-1", eventos, d);
  assert.deepEqual(r.documentos.map((doc) => doc.id), ["red-1"]);
  assert.equal(r.documentos[0].paragrafos.every((p) => p.grifos.length === 0), true);
});

test("recorte de parágrafo longo: liga só com redacao_id e paragrafo, conferindo o grifo no parágrafo real", () => {
  const redacoes = normalizarRedacoes([dados(), dados({ id: "red-2" })], ANA);
  const marca = (c) => extrairMarcas([desenhar(texto("g", c))])[0];
  const recorte = { grifo: "formação de professores", texto: "…investir em formação de professores…", recorte: true };
  assert.deepEqual(ligarMarca(marca({ ...recorte, redacao_id: "red-2", paragrafo: 2 }), redacoes)?.redacaoId, "red-2");
  assert.equal(ligarMarca(marca({ ...recorte, paragrafo: 2 }), redacoes), null, "recorte sem documento não casa");
  assert.equal(ligarMarca(marca({ ...recorte, redacao_id: "red-2" }), redacoes), null, "recorte sem parágrafo não casa");
  assert.equal(ligarMarca(marca({ ...recorte, redacao_id: "red-2", paragrafo: 1 }), redacoes), null, "grifo fora do parágrafo real");
  assert.equal(ligarMarca(marca({ ...recorte, recorte: false, redacao_id: "red-2", paragrafo: 2 }), redacoes), null, "sem recorte o texto precisa ser o parágrafo");
  assert.equal(ligarMarca(marca({ grifo: "formação de professores", paragrafo: 2 }), redacoes), null, "mesmo texto em duas versões: ambíguo");
});
