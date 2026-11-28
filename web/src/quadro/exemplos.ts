import type { EventoQuadro } from "./tipos";

/** Eventos de exemplo: o mesmo formato que o agente vai publicar. Usados na /quadro/teste. */
export const EXEMPLOS: { nome: string; eventos: EventoQuadro[] }[] = [
  {
    nome: "Meiose (biologia)",
    eventos: [
      { v: 1, tipo: "limpar_quadro" },
      { v: 1, tipo: "roteiro", passos: ["Ponte", "Sondagem", "Blocos", "Checagem", "Fechamento"], atual: 2 },
      { v: 1, tipo: "desenhar", elementos: [{ id: "t1", tipo: "titulo", conteudo: { texto: "Meiose: fase 2" } }] },
      {
        v: 1, tipo: "desenhar",
        elementos: [{ id: "f1", tipo: "figura", area: "sup_esq", conteudo: { peca: "celula", legenda: "célula com 2n", rotulos: { nucleo: "núcleo", membrana: "membrana", mitocondria: "mitocôndria" } } }],
      },
      {
        v: 1, tipo: "desenhar",
        elementos: [{ id: "f2", tipo: "figura", area: "sup_centro", conteudo: { peca: "cromossomo", legenda: "cromátides-irmãs", rotulos: { centromero: "centrômero" } } }],
      },
      { v: 1, tipo: "desenhar", elementos: [{ id: "s1", tipo: "seta", conteudo: { de: "f1", para: "f2", rotulo: "duplica" } }] },
      {
        v: 1, tipo: "desenhar",
        elementos: [{
          id: "d1", tipo: "diagrama", area: "inferior",
          conteudo: { forma: "fluxo", nos: [
            { id: "a", texto: "Prófase II" }, { id: "b", texto: "Metáfase II" },
            { id: "c", texto: "Anáfase II" }, { id: "d", texto: "Telófase II" },
          ] },
        }],
      },
      { v: 1, tipo: "desenhar", elementos: [{ id: "x1", tipo: "texto", area: "sup_dir", conteudo: { itens: ["4 células-filhas", "cada uma com n", "variabilidade genética"] } }] },
      { v: 1, tipo: "destacar", id: "x1", estilo: "caixa" },
    ],
  },
  {
    nome: "Bhaskara (matemática)",
    eventos: [
      { v: 1, tipo: "limpar_quadro" },
      { v: 1, tipo: "desenhar", elementos: [{ id: "t1", tipo: "titulo", conteudo: { texto: "Equação do 2º grau" } }] },
      { v: 1, tipo: "desenhar", elementos: [{ id: "m1", tipo: "formula", area: "sup_esq", conteudo: { tex: "\\Delta = b^2 - 4ac", legenda: "discriminante" } }] },
      { v: 1, tipo: "desenhar", elementos: [{ id: "m2", tipo: "formula", area: "inf_esq", conteudo: { tex: "x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}" } }] },
      {
        v: 1, tipo: "desenhar",
        elementos: [{
          id: "g1", tipo: "grafico_funcao", area: "direita",
          conteudo: { expressao: "y = x^2 - 4", x: [-4, 4], y: [-5, 8], pontos: [{ x: -2, y: 0, rotulo: "x₁ = −2" }, { x: 2, y: 0, rotulo: "x₂ = 2" }] },
        }],
      },
      { v: 1, tipo: "desenhar", elementos: [{ id: "x1", tipo: "texto", area: "centro", conteudo: { itens: ["Δ > 0: duas raízes", "Δ = 0: uma raiz", "Δ < 0: nenhuma real"] } }] },
      { v: 1, tipo: "destacar", id: "g1", estilo: "circulo" },
      { v: 1, tipo: "destacar", id: "m1", estilo: "caixa" },
    ],
  },
  {
    nome: "Peças e diagramas",
    eventos: [
      { v: 1, tipo: "limpar_quadro" },
      { v: 1, tipo: "desenhar", elementos: [{ id: "t1", tipo: "titulo", conteudo: { texto: "Biblioteca de peças" } }] },
      { v: 1, tipo: "desenhar", elementos: [{ id: "p1", tipo: "figura", area: "sup_esq", conteudo: { peca: "triangulo", rotulos: { a: "3", b: "4", c: "5" }, legenda: "a² + b² = c²" } }] },
      { v: 1, tipo: "desenhar", elementos: [{ id: "p2", tipo: "figura", area: "sup_centro", conteudo: { peca: "atomo", legenda: "modelo de Bohr", rotulos: { nucleo: "núcleo", eletron: "elétron" } } }] },
      { v: 1, tipo: "desenhar", elementos: [{ id: "p3", tipo: "figura", area: "sup_dir", conteudo: { peca: "fracao", partes: 4, pintadas: 3, legenda: "3/4" } }] },
      {
        v: 1, tipo: "desenhar",
        elementos: [{
          id: "d1", tipo: "diagrama", area: "inf_esq",
          conteudo: { forma: "ciclo", nos: [{ id: "a", texto: "Evaporação" }, { id: "b", texto: "Condensação" }, { id: "c", texto: "Chuva" }, { id: "d", texto: "Infiltração" }] },
        }],
      },
      {
        v: 1, tipo: "desenhar",
        elementos: [{
          id: "d2", tipo: "diagrama", area: "inf_centro",
          conteudo: { forma: "mapa", nos: [{ id: "c", texto: "Ecologia" }, { id: "a", texto: "Cadeia alimentar" }, { id: "b", texto: "Ciclos" }, { id: "d", texto: "Biomas" }] },
        }],
      },
    ],
  },
];
