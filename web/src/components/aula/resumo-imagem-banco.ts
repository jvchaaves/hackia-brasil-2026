// D25 · Leitura do cartão de resumo (só servidor). As regras ficam em ./resumo-imagem.ts.
import { connection } from "next/server";
import { buscarAula, listarArtefatos } from "@/src/components/aula/dados";
import { demoSemBanco } from "@/src/lib/demo";
import { ok, type Aula, type Resultado } from "@/src/lib/tipos";
import { EXEMPLOS } from "@/src/quadro/exemplos";
import type { EventoQuadro } from "@/src/quadro/tipos";
import { paginaQuadro } from "./caderno-banco";
import type { LinhaQuadro } from "./caderno";
import { carregarResumo, type Credencial, type DadosResumo } from "./resumo-imagem";

/** Aula `entregue` de meiose do dataset demo (src/lib/demo/dados.ts, AULA_MEIOSE). */
export const AULA_DEMO_MEIOSE = "90000000-0000-4000-8000-000000000001";

/**
 * Modo demo sem banco não tem `quadro_eventos`: três folhas de meiose no formato D15, para o cartão
 * da apresentação não sair vazio. A do meio é o exemplo da /quadro/teste.
 */
function eventosDemoMeiose(): EventoQuadro[] {
  const meioseII = EXEMPLOS.find((e) => e.nome.startsWith("Meiose"))?.eventos ?? [];
  return [
    { v: 1, tipo: "desenhar", elementos: [{ id: "a1", tipo: "titulo", conteudo: { texto: "Meiose I: a redução" } }] },
    { v: 1, tipo: "desenhar", elementos: [{ id: "a2", tipo: "figura", area: "sup_esq", conteudo: { peca: "cromossomo", legenda: "par de homólogos", rotulos: { centromero: "centrômero" } } }] },
    { v: 1, tipo: "desenhar", elementos: [{ id: "a3", tipo: "formula", area: "sup_centro", conteudo: { tex: "2n = 46 \\Rightarrow n = 23", legenda: "célula humana" } }] },
    { v: 1, tipo: "desenhar", elementos: [{ id: "a4", tipo: "texto", area: "sup_dir", conteudo: { itens: ["homólogos se separam", "metade dos cromossomos", "acontece na meiose I"] } }] },
    {
      v: 1,
      tipo: "desenhar",
      elementos: [{
        id: "a5", tipo: "diagrama", area: "inferior",
        conteudo: { forma: "fluxo", nos: [{ id: "a", texto: "Célula 2n" }, { id: "b", texto: "Meiose I" }, { id: "c", texto: "2 células n" }, { id: "d", texto: "Meiose II" }, { id: "e", texto: "4 gametas" }] },
      }],
    },
    { v: 1, tipo: "destacar", id: "a3", estilo: "caixa" },
    ...meioseII,
    { v: 1, tipo: "limpar_quadro" },
    { v: 1, tipo: "desenhar", elementos: [{ id: "c1", tipo: "titulo", conteudo: { texto: "Crossing-over" } }] },
    { v: 1, tipo: "desenhar", elementos: [{ id: "c2", tipo: "figura", area: "esquerda", conteudo: { peca: "cromossomo", legenda: "troca de pedaços na prófase I" } }] },
    { v: 1, tipo: "desenhar", elementos: [{ id: "c3", tipo: "texto", area: "centro", conteudo: { itens: ["mistura genes do pai e da mãe", "não é mutação", "irmãos não são iguais"] } }] },
    { v: 1, tipo: "destacar", id: "c3", estilo: "sublinhado" },
  ];
}

async function paginaDemo(aulaId: string, de: number, ate: number): Promise<Resultado<LinhaQuadro[]>> {
  if (aulaId !== AULA_DEMO_MEIOSE) return ok([]);
  return ok(eventosDemoMeiose().map((payload, seq) => ({ seq, payload })).slice(de, ate + 1));
}

/** Credencial já resolvida pela página. Sem banco: id que o dataset não tem vira a aula demo de meiose. */
export async function lerResumo(aulaId: string, credencial: Credencial): Promise<DadosResumo<Aula>> {
  // A validade de `t` usa o relógio: só na requisição (cacheComponents recusa Date.now() no prerender).
  await connection();
  const demo = demoSemBanco();
  return carregarResumo<Aula>(
    aulaId,
    credencial,
    {
      buscarAula: async (id) => {
        const r = await buscarAula(id);
        return demo && r.ok && !r.dados ? buscarAula(AULA_DEMO_MEIOSE) : r;
      },
      buscarPagina: demo ? paginaDemo : paginaQuadro,
      listarArtefatos,
    },
    { chave: process.env.CHAMADA_CHAVE },
  );
}
