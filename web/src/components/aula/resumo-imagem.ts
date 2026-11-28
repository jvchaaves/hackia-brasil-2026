// D25 · Cartão de resumo da aula em imagem (/aulas/<id>/resumo-imagem, 1080×1350).
// Regras puras (sem Next, sem Supabase): quem pode ver, e o que entra no cartão.
// Acesso primeiro; só depois a aula é lida, e só com acesso o quadro e os artefatos.
// Só imports de tipo e relativos: roda direto no `node --test`.
import { VALIDADE_RESUMO_S, verificarPagina } from "../../chamada/assinatura";
import type { Resultado } from "../../lib/tipos";
import type { EstadoQuadro } from "../../quadro/tipos";
import type { PontoAtencao, Questao, Resumo, Topico } from "./artefatos";
import { verificarAcesso, type AulaDoCaderno, type LinhaQuadro, type MotivoNegado, listarEventosPaginado, ESTADOS_COM_CADERNO } from "./caderno";

export const PAPEL_RESUMO = "resumo";
/** Folga de relógio entre o worker que assina e o site que confere. */
const FOLGA_RELOGIO_S = 60;

/** Sessão do aluno (cookie) ou assinatura `t` (worker sem cookie). Com `t` na URL, só a assinatura vale. */
export type Credencial = { tipo: "sessao"; alunoId: string } | { tipo: "assinatura"; t: string };

export type MotivoResumoNegado =
  | MotivoNegado
  | "nao_configurado" // sem CHAMADA_CHAVE não há como conferir `t`
  | "assinatura_invalida"
  | "assinatura_expirada";

export type AcessoResumo = { ok: true } | { ok: false; motivo: MotivoResumoNegado };

/**
 * Confere `t` antes de qualquer leitura: HMAC do papel `resumo` para ESTA aula, dentro da validade,
 * e com expiração no máximo VALIDADE_RESUMO_S à frente (assinatura de longa duração não vale).
 */
export function verificarAssinaturaResumo(entrada: {
  chave: string | undefined;
  t: string;
  aulaId: string;
  agoraMs?: number;
}): AcessoResumo {
  const { chave, t, aulaId, agoraMs = Date.now() } = entrada;
  if (!chave) return { ok: false, motivo: "nao_configurado" };
  const r = verificarPagina({ chave, t, aulaId, papel: PAPEL_RESUMO, agoraMs });
  if (!r.ok) return { ok: false, motivo: r.motivo === "expirado" ? "assinatura_expirada" : "assinatura_invalida" };
  const expira = Number(t.split(".")[0]);
  if (expira - agoraMs / 1000 > VALIDADE_RESUMO_S + FOLGA_RELOGIO_S) return { ok: false, motivo: "assinatura_invalida" };
  return { ok: true };
}

/** Com a credencial já conferida: sessão = dono + entregue (igual ao caderno); assinatura = aula existe + entregue. */
export function verificarAcessoResumo(aula: AulaDoCaderno | null, credencial: Credencial): AcessoResumo {
  if (credencial.tipo === "sessao") return verificarAcesso(aula, credencial.alunoId);
  if (!aula) return { ok: false, motivo: "nao_encontrada" };
  if (!aula.estado || !ESTADOS_COM_CADERNO.has(aula.estado)) return { ok: false, motivo: "nao_entregue" };
  return { ok: true };
}

export interface DepsResumo<A extends AulaDoCaderno> {
  buscarAula: (aulaId: string) => Promise<Resultado<A | null>>;
  buscarPagina: (aulaId: string, de: number, ate: number) => Promise<Resultado<LinhaQuadro[]>>;
  listarArtefatos: (aulaId: string) => Promise<Resultado<Map<string, unknown>>>;
}

export type DadosResumo<A extends AulaDoCaderno> =
  | { tipo: "erro"; etapa: "aula" | "eventos" | "artefatos"; erro: string }
  | { tipo: "negado"; motivo: MotivoResumoNegado }
  | { tipo: "ok"; aula: A; eventos: unknown[]; artefatos: Map<string, unknown> };

/** Credencial → aula → acesso → só então quadro e artefatos, pelo id que veio do banco. */
export async function carregarResumo<A extends AulaDoCaderno>(
  aulaId: string,
  credencial: Credencial,
  deps: DepsResumo<A>,
  opcoes: { chave?: string; agoraMs?: number } = {},
): Promise<DadosResumo<A>> {
  if (credencial.tipo === "assinatura") {
    const a = verificarAssinaturaResumo({ chave: opcoes.chave, t: credencial.t, aulaId, agoraMs: opcoes.agoraMs });
    if (!a.ok) return { tipo: "negado", motivo: a.motivo };
  }
  const aulaRes = await deps.buscarAula(aulaId);
  if (!aulaRes.ok) return { tipo: "erro", etapa: "aula", erro: aulaRes.erro };
  const acesso = verificarAcessoResumo(aulaRes.dados, credencial);
  if (!acesso.ok) return { tipo: "negado", motivo: acesso.motivo };
  const aula = aulaRes.dados as A;
  const [ev, art] = await Promise.all([
    listarEventosPaginado((de, ate) => deps.buscarPagina(aula.id, de, ate)),
    deps.listarArtefatos(aula.id),
  ]);
  if (!ev.ok) return { tipo: "erro", etapa: "eventos", erro: ev.erro };
  if (!art.ok) return { tipo: "erro", etapa: "artefatos", erro: art.erro };
  return { tipo: "ok", aula, eventos: ev.dados.eventos, artefatos: art.dados };
}

// ---- Conteúdo do cartão ----

export const MAX_TOPICOS = 5;
export const MAX_MINIATURAS = 3;

/** Corta no limite de palavra e põe reticências. */
export function encurtar(texto: string, max: number): string {
  const t = texto.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max - 1);
  const espaco = corte.lastIndexOf(" ");
  return `${(espaco > max * 0.6 ? corte.slice(0, espaco) : corte).replace(/[\s,;:.–-]+$/, "")}…`;
}

const semMarkdown = (s: string) => s.replace(/\*\*|__|[*_`#>]/g, "").replace(/\s+/g, " ").trim();

export interface TopicoCartao {
  titulo: string;
  descricao: string;
}

/**
 * Até 5 tópicos: os do artefato `topicos`; faltando (menos de 3), completa com os subtítulos e
 * marcadores do `resumo`. Repetido (mesmo título) entra uma vez.
 */
export function topicosDoCartao(topicos: Topico[], resumo: Resumo | null, max = MAX_TOPICOS): TopicoCartao[] {
  const saida: TopicoCartao[] = [];
  const vistos = new Set<string>();
  const por = (titulo: string, descricao: string) => {
    const tt = encurtar(semMarkdown(titulo), 60);
    const chave = tt.toLowerCase();
    if (!tt || vistos.has(chave) || saida.length >= max) return;
    vistos.add(chave);
    saida.push({ titulo: tt, descricao: encurtar(semMarkdown(descricao), 110) });
  };
  for (const t of topicos) por(t.titulo, t.descricao);
  if (saida.length < 3 && resumo) {
    for (const linha of resumo.texto.split("\n")) {
      const l = linha.trim();
      const marcador = /^[-*•]\s+(.+)$/.exec(l);
      if (marcador) por(marcador[1], "");
    }
  }
  return saida;
}

/** A tarefa que fica: o primeiro exercício (só o enunciado, nunca o gabarito); sem exercício, o primeiro ponto de atenção. */
export function proximaTarefa(exercicios: Questao[], pontos: PontoAtencao[]): { rotulo: string; texto: string } | null {
  const ex = exercicios.find((q) => q.enunciado.trim());
  if (ex) return { rotulo: "Próxima tarefa", texto: encurtar(semMarkdown(ex.enunciado), 170) };
  const p = pontos.find((x) => x.ponto.trim());
  if (p) return { rotulo: "Para revisar", texto: encurtar(semMarkdown(p.ponto), 170) };
  return null;
}

/** As folhas com mais desenho (seta e destaque não contam), na ordem em que aconteceram, com o número da folha. */
export function folhasMaisDensas(folhas: EstadoQuadro[], max = MAX_MINIATURAS): { estado: EstadoQuadro; numero: number }[] {
  return folhas
    .map((estado, i) => ({ estado, numero: i + 1, peso: estado.elementos.filter((e) => e.area !== null).length }))
    .filter((f) => f.peso > 0)
    .sort((a, b) => b.peso - a.peso || a.numero - b.numero)
    .slice(0, max)
    .sort((a, b) => a.numero - b.numero)
    .map(({ estado, numero }) => ({ estado, numero }));
}

/** "27 de novembro de 2026", no fuso da escola. */
export function dataPorExtenso(iso: string | null | undefined, fuso = "America/Sao_Paulo"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("pt-BR", { timeZone: fuso, day: "numeric", month: "long", year: "numeric" });
}
