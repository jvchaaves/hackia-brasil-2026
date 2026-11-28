// V19 · Redações revisadas na aula, para o caderno privado. Regras puras (sem Next, sem Supabase).
// Acesso primeiro, eventos `aula.redacao_corrigida` depois; grifo só com ligação determinística.
// Só imports de tipo e relativos: roda no `node --test` (com tests/quadro/carregar.mjs).
import type { Resultado } from "../../lib/tipos";
import { verificarAcesso, type AulaDoCaderno, type MotivoNegado } from "./caderno";

export const TIPO_EVENTO_REDACAO = "aula.redacao_corrigida";
/** Teto de redações lidas por aula. */
export const MAX_REDACOES = 20;
const MAX_TRECHO = 1000;
const MAX_TENTATIVA = 4000;

/** Só o que o caderno mostra. Notas e diagnóstico simulado ficam fora de propósito. */
export interface RedacaoDaAula {
  id: string;
  tema: string;
  texto: string;
  /** `tutoria` | `simulada` | `simulada_fallback`; null quando não veio. */
  fonte: string | null;
  /** Comentário por competência ("1".."5"), só quando a fonte é o TutorIA. */
  comentarios: Record<string, string>;
}

export interface Segmento {
  texto: string;
  grifado: boolean;
}

export interface GrifoDoParagrafo {
  trecho: string;
  /** "1".."5" ou null. */
  competencia: string | null;
  tentativas: string[];
}

export interface ParagrafoDoDocumento {
  /** 1-based, a mesma numeração de `conteudo.paragrafo`. */
  numero: number;
  segmentos: Segmento[];
  grifos: GrifoDoParagrafo[];
}

export interface DocumentoRedacao {
  id: string;
  tema: string;
  fonte: string | null;
  comentarios: Record<string, string>;
  paragrafos: ParagrafoDoDocumento[];
}

const COMPETENCIAS = new Set(["1", "2", "3", "4", "5"]);

function objeto(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function textoNaoVazio(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v : null;
}

function competencia(v: unknown): string | null {
  const c = typeof v === "number" ? String(v) : typeof v === "string" ? v.trim() : "";
  return COMPETENCIAS.has(c) ? c : null;
}

/**
 * Parágrafos da redação, numerados a partir de 1: quebra de linha (CRLF vira LF),
 * espaço das pontas removido, linhas vazias descartadas. O agente usa a mesma regra.
 */
export function paragrafosDaRedacao(texto: string): string[] {
  return texto
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Posições de `trecho` em `texto`, contando sobreposições (para "único" ser único mesmo). */
function posicoes(texto: string, trecho: string): number[] {
  const achados: number[] = [];
  if (!trecho) return achados;
  for (let i = texto.indexOf(trecho); i !== -1; i = texto.indexOf(trecho, i + 1)) achados.push(i);
  return achados;
}

/**
 * `dados` dos eventos `aula.redacao_corrigida` (`{id,tema,texto,correcao}`), em ordem de gravação.
 * Mesmo id repetido: vale o primeiro. `dados.aluno_id` de outro aluno: descartado.
 */
export function normalizarRedacoes(dadosEventos: unknown[], alunoId: string): RedacaoDaAula[] {
  const vistos = new Set<string>();
  const lista: RedacaoDaAula[] = [];
  for (const bruto of dadosEventos) {
    const d = objeto(bruto);
    if (!d) continue;
    if (d.aluno_id !== undefined && d.aluno_id !== null && d.aluno_id !== alunoId) continue;
    const id = textoNaoVazio(d.id);
    const texto = textoNaoVazio(d.texto);
    if (!id || !texto || vistos.has(id)) continue;
    if (paragrafosDaRedacao(texto).length === 0) continue;
    vistos.add(id);
    const correcao = objeto(d.correcao);
    const fonte = typeof correcao?.fonte === "string" ? correcao.fonte : null;
    const comentarios: Record<string, string> = {};
    const competencias = objeto(correcao?.competencias);
    if (fonte === "tutoria" && competencias) {
      for (const c of COMPETENCIAS) {
        const comentario = textoNaoVazio(objeto(competencias[c])?.comentario);
        if (comentario) comentarios[c] = comentario.trim();
      }
    }
    lista.push({ id, tema: typeof d.tema === "string" ? d.tema.trim() : "", texto, fonte, comentarios });
  }
  return lista;
}

/** Pedido de grifo como veio do quadro (elemento `texto` com `conteudo.grifo`). */
export interface MarcaDoQuadro {
  grifo: string;
  redacaoId?: unknown;
  paragrafo?: unknown;
  texto?: unknown;
  /** `texto` é um recorte do parágrafo (parágrafo longo); exige redacao_id e paragrafo. */
  recorte: boolean;
  competencia: string | null;
  revisao: string | null;
}

/** Elementos `texto` com `grifo` dos eventos `desenhar` do quadro, na ordem dos eventos. */
export function extrairMarcas(eventosQuadro: unknown[]): MarcaDoQuadro[] {
  const marcas: MarcaDoQuadro[] = [];
  for (const ev of Array.isArray(eventosQuadro) ? eventosQuadro : []) {
    const e = objeto(ev);
    if (!e || e.tipo !== "desenhar" || !Array.isArray(e.elementos)) continue;
    for (const el of e.elementos) {
      const elemento = objeto(el);
      if (!elemento || elemento.tipo !== "texto") continue;
      const c = objeto(elemento.conteudo);
      const grifo = c && textoNaoVazio(c.grifo);
      if (!c || !grifo || grifo.length > MAX_TRECHO) continue;
      const revisao = textoNaoVazio(c.revisao);
      marcas.push({
        grifo,
        redacaoId: c.redacao_id,
        paragrafo: c.paragrafo,
        texto: c.texto,
        recorte: c.recorte === true,
        competencia: competencia(c.competencia),
        revisao: revisao && revisao.length <= MAX_TENTATIVA ? revisao.trim() : null,
      });
    }
  }
  return marcas;
}

export interface GrifoLigado {
  redacaoId: string;
  /** Índice 0-based do parágrafo. */
  paragrafo: number;
  inicio: number;
  fim: number;
}

/**
 * Liga uma marca a exatamente um ponto do documento; ambíguo ou divergente → null.
 * - `redacao_id`, quando vem, precisa ser string de uma redação desta aula.
 * - `paragrafo`, quando vem, precisa ser inteiro 1..n.
 * - `texto`, quando vem, precisa ser o parágrafo literal (pontas aparadas).
 * - o `grifo` aparece uma única vez no parágrafo, e só um par (redação, parágrafo) aceita.
 */
export function ligarMarca(marca: MarcaDoQuadro, redacoes: RedacaoDaAula[]): GrifoLigado | null {
  if (marca.redacaoId !== undefined && typeof marca.redacaoId !== "string") return null;
  if (marca.paragrafo !== undefined && !(Number.isInteger(marca.paragrafo) && (marca.paragrafo as number) >= 1)) return null;
  if (marca.texto !== undefined && typeof marca.texto !== "string") return null;
  // Recorte de parágrafo longo: só vale com documento e parágrafo explícitos; o grifo é conferido no parágrafo real.
  if (marca.recorte && (typeof marca.redacaoId !== "string" || marca.paragrafo === undefined)) return null;
  const textoMarca = typeof marca.texto === "string" && !marca.recorte ? paragrafosDaRedacao(marca.texto) : null;
  if (textoMarca && textoMarca.length !== 1) return null;

  const candidatas = marca.redacaoId === undefined ? redacoes : redacoes.filter((r) => r.id === marca.redacaoId);
  const achados: GrifoLigado[] = [];
  for (const r of candidatas) {
    const paragrafos = paragrafosDaRedacao(r.texto);
    const indices = marca.paragrafo === undefined ? paragrafos.map((_, i) => i) : [(marca.paragrafo as number) - 1];
    for (const i of indices) {
      const p = paragrafos[i];
      if (p === undefined) continue;
      if (textoMarca && textoMarca[0] !== p) continue;
      const pos = posicoes(p, marca.grifo);
      if (pos.length === 0) continue;
      if (pos.length > 1) return null; // repetido no parágrafo: não dá para saber qual
      achados.push({ redacaoId: r.id, paragrafo: i, inicio: pos[0], fim: pos[0] + marca.grifo.length });
    }
  }
  return achados.length === 1 ? achados[0] : null;
}

/** Trechos grifados (intervalos sobrepostos viram um só) intercalados com o texto normal. */
function segmentar(paragrafo: string, intervalos: Array<[number, number]>): Segmento[] {
  const juntos: Array<[number, number]> = [];
  for (const [a, b] of [...intervalos].sort((x, y) => x[0] - y[0] || x[1] - y[1])) {
    const ultimo = juntos[juntos.length - 1];
    if (ultimo && a <= ultimo[1]) ultimo[1] = Math.max(ultimo[1], b);
    else juntos.push([a, b]);
  }
  const segmentos: Segmento[] = [];
  let cursor = 0;
  for (const [a, b] of juntos) {
    if (a > cursor) segmentos.push({ texto: paragrafo.slice(cursor, a), grifado: false });
    segmentos.push({ texto: paragrafo.slice(a, b), grifado: true });
    cursor = b;
  }
  if (cursor < paragrafo.length) segmentos.push({ texto: paragrafo.slice(cursor), grifado: false });
  return segmentos;
}

/** Documento completo de cada redação, com os grifos ligados e as tentativas do aluno ao lado. */
export function montarDocumentos(redacoes: RedacaoDaAula[], eventosQuadro: unknown[]): DocumentoRedacao[] {
  type Acumulado = GrifoLigado & GrifoDoParagrafo;
  const grifos = new Map<string, Acumulado>();
  for (const marca of extrairMarcas(eventosQuadro)) {
    const lig = ligarMarca(marca, redacoes);
    if (!lig) continue;
    const chave = `${lig.redacaoId}|${lig.paragrafo}|${lig.inicio}|${lig.fim}`;
    let g = grifos.get(chave);
    if (!g) {
      g = { ...lig, trecho: marca.grifo, competencia: null, tentativas: [] };
      grifos.set(chave, g);
    }
    if (marca.competencia) g.competencia = marca.competencia;
    if (marca.revisao && !g.tentativas.includes(marca.revisao)) g.tentativas.push(marca.revisao);
  }

  return redacoes.map((r) => ({
    id: r.id,
    tema: r.tema,
    fonte: r.fonte,
    comentarios: r.comentarios,
    paragrafos: paragrafosDaRedacao(r.texto).map((p, i) => {
      const doParagrafo = [...grifos.values()]
        .filter((g) => g.redacaoId === r.id && g.paragrafo === i)
        .sort((a, b) => a.inicio - b.inicio || a.fim - b.fim);
      return {
        numero: i + 1,
        segmentos: segmentar(p, doParagrafo.map((g) => [g.inicio, g.fim])),
        grifos: doParagrafo.map(({ trecho, competencia, tentativas }) => ({ trecho, competencia, tentativas })),
      };
    }),
  }));
}

export interface DepsRedacoes<A extends AulaDoCaderno> {
  /** Modo demo sem banco: dados compartilhados entre visitantes, então nada é lido. */
  demo: boolean;
  buscarAula: (aulaId: string) => Promise<Resultado<A | null>>;
  /** `dados` dos eventos `aula.redacao_corrigida` desta aula, em ordem de gravação. */
  buscarEventosRedacao: (aulaId: string) => Promise<Resultado<unknown[]>>;
}

export type RedacoesDaAula =
  | { tipo: "fora" }
  | { tipo: "negado"; motivo: MotivoNegado }
  | { tipo: "erro"; etapa: "aula" | "redacoes"; erro: string }
  | { tipo: "ok"; documentos: DocumentoRedacao[] };

/** Demo → nada. Aula → dono/estado → só então as redações, pelo id que veio do banco. */
export async function carregarRedacoesDaAula<A extends AulaDoCaderno>(
  alunoId: string,
  aulaId: string,
  eventosQuadro: unknown[],
  deps: DepsRedacoes<A>,
): Promise<RedacoesDaAula> {
  if (deps.demo) return { tipo: "fora" };
  const aulaRes = await deps.buscarAula(aulaId);
  if (!aulaRes.ok) return { tipo: "erro", etapa: "aula", erro: aulaRes.erro };
  const acesso = verificarAcesso(aulaRes.dados, alunoId);
  if (!acesso.ok) return { tipo: "negado", motivo: acesso.motivo };
  const aula = aulaRes.dados as A;
  const evRes = await deps.buscarEventosRedacao(aula.id);
  if (!evRes.ok) return { tipo: "erro", etapa: "redacoes", erro: evRes.erro };
  const redacoes = normalizarRedacoes(evRes.dados.slice(0, MAX_REDACOES * 5), alunoId).slice(0, MAX_REDACOES);
  return { tipo: "ok", documentos: montarDocumentos(redacoes, eventosQuadro) };
}
