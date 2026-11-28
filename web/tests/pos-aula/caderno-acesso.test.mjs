// V18 · Caderno pós-aula: acesso antes do quadro, paginação e ordem. Rodar da raiz: node --test "web/tests/**/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  carregarCaderno,
  listarEventosPaginado,
  verificarAcesso,
  ESTADOS_COM_CADERNO,
} from "../../src/components/aula/caderno.ts";

const ANA = "aluno-ana";
const CAIO = "aluno-caio";
const aula = (estado = "entregue", aluno_id = ANA) => ({ id: "aula-1", aluno_id, estado });

/** Dependências falsas que registram cada consulta ao quadro. */
function deps(aulaRes, linhas = []) {
  const consultas = [];
  return {
    consultas,
    buscarAula: async () => aulaRes,
    buscarPagina: async (aulaId, de, ate) => {
      consultas.push({ aulaId, de, ate });
      return { ok: true, dados: linhas.slice(de, ate + 1) };
    },
  };
}

test("só a aula entregue tem caderno; na dúvida, o mais restritivo", () => {
  assert.deepEqual([...ESTADOS_COM_CADERNO], ["entregue"]);
  for (const estado of ["solicitada", "agendada", "em_andamento", "interrompida", "concluida", "cancelada", null]) {
    assert.deepEqual(verificarAcesso(aula(estado), ANA), { ok: false, motivo: "nao_entregue" }, String(estado));
  }
  assert.deepEqual(verificarAcesso(aula(), ANA), { ok: true });
});

test("dono estrito: outro aluno, aula sem aluno ou sessão vazia não leem", () => {
  assert.equal(verificarAcesso(aula("entregue", CAIO), ANA).motivo, "outro_aluno");
  assert.equal(verificarAcesso(aula("entregue", null), ANA).motivo, "outro_aluno");
  assert.equal(verificarAcesso(aula("entregue", ""), "").motivo, "outro_aluno");
  assert.equal(verificarAcesso(aula(), "").motivo, "outro_aluno");
  assert.equal(verificarAcesso(null, ANA).motivo, "nao_encontrada");
});

test("aluno sem acesso: quadro_eventos nunca é consultado", async () => {
  const casos = [
    { ok: true, dados: aula("entregue", CAIO) },
    { ok: true, dados: aula("entregue", null) },
    { ok: true, dados: aula("concluida") },
    { ok: true, dados: null },
  ];
  for (const aulaRes of casos) {
    const d = deps(aulaRes, [{ seq: 1, payload: { tipo: "limpar_quadro" } }]);
    const r = await carregarCaderno(ANA, "aula-1", d);
    assert.equal(r.tipo, "negado");
    assert.equal("eventos" in r, false);
    assert.deepEqual(d.consultas, []);
  }
});

test("erro ao ler a aula é erro honesto e também não lê o quadro", async () => {
  const d = deps({ ok: false, erro: "banco fora" });
  assert.deepEqual(await carregarCaderno(ANA, "aula-1", d), { tipo: "erro", etapa: "aula", erro: "banco fora" });
  assert.deepEqual(d.consultas, []);
});

test("dono com aula entregue: lê o quadro da aula dele, pelo id que veio do banco", async () => {
  const linhas = [
    { seq: 10, payload: { tipo: "desenhar", elementos: [] } },
    { seq: 20, payload: { tipo: "limpar_quadro" } },
  ];
  const d = deps({ ok: true, dados: aula() }, linhas);
  const r = await carregarCaderno(ANA, "aula-1", d);
  assert.equal(r.tipo, "ok");
  assert.deepEqual(r.eventos, linhas.map((l) => l.payload));
  assert.equal(r.truncado, false);
  assert.deepEqual(d.consultas.map((c) => c.aulaId), ["aula-1"]);
});

test("falha ao ler o quadro vira erro da etapa eventos, sem caderno parcial", async () => {
  const r = await carregarCaderno(ANA, "aula-1", {
    buscarAula: async () => ({ ok: true, dados: aula() }),
    buscarPagina: async () => ({ ok: false, erro: "timeout" }),
  });
  assert.deepEqual(r, { tipo: "erro", etapa: "eventos", erro: "timeout" });
});

test("paginação: percorre todas as páginas com range inclusivo até a página curta", async () => {
  const linhas = Array.from({ length: 7 }, (_, i) => ({ seq: i, payload: { n: i } }));
  const pedidos = [];
  const r = await listarEventosPaginado(
    async (de, ate) => {
      pedidos.push([de, ate]);
      return { ok: true, dados: linhas.slice(de, ate + 1) };
    },
    { tamanho: 3, maxPaginas: 10 },
  );
  assert.deepEqual(pedidos, [[0, 2], [3, 5], [6, 8]]);
  assert.deepEqual(r.dados.eventos.map((p) => p.n), [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(r.dados.truncado, false);
});

test("paginação: página cheia exata pede mais uma e para na vazia", async () => {
  const linhas = Array.from({ length: 6 }, (_, i) => ({ seq: i, payload: i }));
  const pedidos = [];
  const r = await listarEventosPaginado(
    async (de, ate) => (pedidos.push(de), { ok: true, dados: linhas.slice(de, ate + 1) }),
    { tamanho: 3 },
  );
  assert.deepEqual(pedidos, [0, 3, 6]);
  assert.equal(r.dados.eventos.length, 6);
});

test("paginação: acima do teto avisa que ficou incompleto", async () => {
  const r = await listarEventosPaginado(
    async (de, ate) => ({ ok: true, dados: Array.from({ length: ate - de + 1 }, (_, i) => ({ seq: de + i, payload: de + i })) }),
    { tamanho: 2, maxPaginas: 3 },
  );
  assert.equal(r.dados.truncado, true);
  assert.deepEqual(r.dados.eventos, [0, 1, 2, 3, 4, 5]);
});

test("ordem por seq e repetido de reconexão aparece uma vez", async () => {
  const r = await listarEventosPaginado(async () => ({
    ok: true,
    dados: [
      { seq: 30, payload: "c" },
      { seq: 10, payload: "a" },
      { seq: 20, payload: "b" },
      { seq: 20, payload: "b-repetido" },
      { seq: null, payload: "sem-seq" },
    ],
  }));
  assert.deepEqual(r.dados.eventos, ["a", "b", "c"]);
});

test("contrato com reconstruirCaderno: eventos lidos em ordem viram folhas para <Quadro>", async () => {
  await import("../quadro/carregar.mjs");
  const { reconstruirCaderno } = await import("../../src/quadro/caderno.ts");
  const titulo = (id, texto) => ({ id, tipo: "titulo", conteudo: { texto } });
  const linhas = [
    { seq: 30, payload: { v: 1, seq: 30, tipo: "desenhar", elementos: [titulo("t2", "Folha dois")] } },
    { seq: 10, payload: { v: 1, seq: 10, tipo: "desenhar", elementos: [titulo("t1", "Folha um")] } },
    { seq: 20, payload: { v: 1, seq: 20, tipo: "limpar_quadro" } },
    { seq: 25, payload: { lixo: true } },
  ];
  const r = await carregarCaderno(ANA, "aula-1", deps({ ok: true, dados: aula() }, linhas));
  const folhas = reconstruirCaderno(r.eventos);
  assert.deepEqual(
    folhas.map((f) => f.elementos.map((e) => e.elemento.conteudo.texto)),
    [["Folha um"], ["Folha dois"]],
  );
  assert.deepEqual(reconstruirCaderno([]), []);
});
