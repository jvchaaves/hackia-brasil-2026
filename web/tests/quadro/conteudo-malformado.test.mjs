// O quadro é a tela que o Meet transmite: um elemento com tipo errado dentro do conteúdo (objeto no lugar de
// texto, ligacoes que não é lista, x do gráfico que não é par) derrubaria a renderização da página inteira
// (app/error.tsx: "Algo deu errado") e a conexão com a sala. O validador descarta só o elemento.
// Espelha agente/ferramentas.py::_validar_tipos_do_conteudo. Rodar: node --test "web/tests/**/*.test.mjs"
import "./carregar.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

const { validarEvento } = await import("../../src/quadro/estado.ts");
const { EXEMPLOS } = await import("../../src/quadro/exemplos.ts");

const desenhar = (...elementos) => validarEvento({ tipo: "desenhar", elementos });
const ids = (ev) => ev.elementos.map((e) => e.id);

const MALFORMADOS = [
  { id: "a", tipo: "diagrama", conteudo: { forma: "fluxo", nos: [{ id: "x", texto: "x" }], ligacoes: "x->y" } },
  { id: "a", tipo: "diagrama", conteudo: { forma: "fluxo", nos: [{ id: "x", texto: { a: 1 } }] } },
  { id: "a", tipo: "diagrama", conteudo: { forma: "fluxo", nos: "x" } },
  { id: "a", tipo: "grafico_funcao", conteudo: { expressao: "x^2", x: 5 } },
  { id: "a", tipo: "grafico_funcao", conteudo: { expressao: "x^2", pontos: [null] } },
  { id: "a", tipo: "grafico_funcao", conteudo: { expressao: 7 } },
  { id: "a", tipo: "titulo", conteudo: { texto: { x: 1 } } },
  { id: "a", tipo: "texto", conteudo: { itens: [{ x: 1 }] } },
  { id: "a", tipo: "formula", conteudo: { tex: "x", legenda: { x: 1 } } },
  { id: "a", tipo: "figura", conteudo: { peca: "celula", legenda: ["a"] } },
  { id: "a", tipo: "figura", conteudo: { peca: "celula", rotulos: "nucleo" } },
  { id: "a", tipo: "figura", conteudo: { peca: "fracao", partes: "tres" } },
  { id: "a", tipo: "seta", conteudo: { de: 1, para: "b" } },
  { id: "a", tipo: "seta", conteudo: { de: "a", para: "b", rotulo: { x: 1 } } },
  { id: "a", tipo: "destaque", conteudo: { alvo: { x: 1 } } },
];

for (const el of MALFORMADOS) {
  test(`descarta ${el.tipo} malformado: ${JSON.stringify(el.conteudo).slice(0, 60)}`, () => {
    const ev = desenhar(el, { id: "ok", tipo: "titulo", conteudo: { texto: "Meiose" } });
    assert.deepEqual(ids(ev), ["ok"]);
  });
}

test("conteúdo correto de cada tipo continua passando", () => {
  const certos = [
    { id: "a", tipo: "grafico_funcao", conteudo: { expressao: "x^2 - 4", x: [-3, 3], y: [-5, 5], pontos: [{ x: 2, y: 0, rotulo: "raiz" }], rotulo: "f" } },
    { id: "b", tipo: "diagrama", conteudo: { forma: "mapa", nos: [{ id: "n", texto: "meiose" }], ligacoes: [{ de: "n", para: "n", rotulo: "r" }] } },
    { id: "c", tipo: "figura", conteudo: { peca: "fracao", partes: 4, pintadas: 1, legenda: "um quarto", rotulos: { nucleo: "núcleo" } } },
    { id: "d", tipo: "seta", conteudo: { de: "a", para: "b", rotulo: "vira" } },
    { id: "e", tipo: "formula", conteudo: { tex: "2n \\to n", legenda: "meiose" } },
    { id: "f", tipo: "texto", conteudo: { itens: ["um", "dois"] } },
    { id: "g", tipo: "destaque", conteudo: { alvo: "a", estilo: "caixa" } },
  ];
  assert.deepEqual(ids(desenhar(...certos)), ["a", "b", "c", "d", "e", "f", "g"]);
});

test("todos os exemplos da página de teste continuam válidos", () => {
  for (const ex of EXEMPLOS) {
    for (const bruto of ex.eventos) {
      const ev = validarEvento(bruto);
      assert.ok(ev, `${ex.nome ?? "exemplo"}: evento inválido`);
      if (Array.isArray(bruto.elementos)) assert.equal(ev.elementos.length, bruto.elementos.length, `${ex.nome ?? "exemplo"}: elemento descartado`);
    }
  }
});
