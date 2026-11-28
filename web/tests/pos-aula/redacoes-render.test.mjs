// V19 · HTML do bloco de redações no caderno: documento completo, <mark> só no trecho ligado,
// tentativas ao lado, texto escapado e nenhuma nota. Rodar da raiz: node --test "web/tests/**/*.test.mjs".
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import "./carregar-tsx.mjs";

const exigir = createRequire(new URL("../../package.json", import.meta.url));
const { createElement } = exigir("react");
const { renderToStaticMarkup } = exigir("react-dom/server");
const { DocumentosRedacao } = await import("../../app/aulas/[id]/caderno/redacoes.tsx");
const { montarDocumentos, normalizarRedacoes } = await import("../../src/components/aula/documento-redacao.ts");

const P1 = 'Eu escrevi <img src=x onerror="alert(1)"> no começo.';
const P2 = "Por isso, o governo deve investir em formação.";
const dados = (fonte) => ({
  id: "red-1",
  tema: "Escola & tecnologia",
  texto: `${P1}\n\n${P2}`,
  correcao: {
    fonte,
    pontuacao_total: 720,
    competencias: { 5: { nota: 120, comentario: "Proposta sem agente definido." } },
  },
});
const eventos = [
  {
    tipo: "desenhar",
    elementos: [
      {
        id: "g",
        tipo: "texto",
        conteudo: { redacao_id: "red-1", paragrafo: 2, texto: P2, grifo: "deve investir", competencia: "5", revisao: "o MEC deve <b>financiar</b>." },
      },
    ],
  },
];
const html = (fonte) =>
  renderToStaticMarkup(createElement(DocumentosRedacao, { documentos: montarDocumentos(normalizarRedacoes([dados(fonte)], "aluno-ana"), eventos) }));

test("documento completo, grifo único, tentativa ao lado e comentário real do TutorIA", () => {
  const h = html("tutoria");
  assert.match(h, /data-redacoes/);
  assert.match(h, /Escola &amp; tecnologia/);
  assert.equal((h.match(/<mark/g) ?? []).length, 1);
  assert.match(h, /<mark[^>]*>deve investir<\/mark>/);
  assert.match(h, /data-paragrafo="1"/);
  assert.match(h, /data-paragrafo="2"/);
  assert.match(h, /Tentativa 1: <\/span>o MEC deve &lt;b&gt;financiar&lt;\/b&gt;\./);
  assert.match(h, /Competência 5 · Proposta de intervenção/);
  assert.match(h, /Proposta sem agente definido\./);
  assert.doesNotMatch(h, /simulada/i);
});

test("sem HTML cru: tags do aluno saem escapadas", () => {
  const h = html("tutoria");
  assert.doesNotMatch(h, /<img/);
  assert.doesNotMatch(h, /<b>/);
  assert.match(h, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
});

test("correção simulada: sem diagnóstico, sem nota; aviso de orientação", () => {
  const h = html("simulada_fallback");
  assert.doesNotMatch(h, /Proposta sem agente definido/);
  assert.match(h, /Correção simulada/);
  assert.doesNotMatch(h, /720|120|nota/i);
});

test("modo demo sem banco (dados compartilhados): o componente server não mostra redação nenhuma", async () => {
  const { RedacoesDoCaderno } = await import("../../app/aulas/[id]/caderno/redacoes.tsx");
  const antes = process.env.DEMO_SEM_BANCO;
  process.env.DEMO_SEM_BANCO = "1";
  try {
    assert.equal(await RedacoesDoCaderno({ aulaId: "aula-demo", alunoId: "aluno-ana", eventosQuadro: eventos }), null);
  } finally {
    if (antes === undefined) delete process.env.DEMO_SEM_BANCO;
    else process.env.DEMO_SEM_BANCO = antes;
  }
});

test("sem redações: não ocupa espaço no caderno", () => {
  assert.equal(renderToStaticMarkup(createElement(DocumentosRedacao, { documentos: [] })), "");
});
