// V18 · Caderno pós-aula: regras puras (sem Next, sem Supabase) para a página
// privada /aulas/<id>/caderno. Acesso primeiro, `quadro_eventos` depois.
// Só imports de tipo e relativos: roda direto no `node --test`.
import type { Resultado } from "../../lib/tipos";

/** Estados em que o caderno é do aluno. Na dúvida, o mais restritivo: só depois da entrega. */
export const ESTADOS_COM_CADERNO: ReadonlySet<string> = new Set(["entregue"]);

/** Linhas por consulta ao Supabase (o PostgREST corta em 1000 por padrão). */
export const TAMANHO_PAGINA = 500;
/** Teto de páginas: 20 × 500 = 10 mil eventos; acima disso o caderno avisa que ficou incompleto. */
export const MAX_PAGINAS = 20;

export interface AulaDoCaderno {
  id: string;
  aluno_id: string | null;
  estado: string | null;
}

export type MotivoNegado = "nao_encontrada" | "outro_aluno" | "nao_entregue";

export type Acesso = { ok: true } | { ok: false; motivo: MotivoNegado };

/** Dono estrito: aula sem aluno não é de ninguém. */
export function verificarAcesso(aula: AulaDoCaderno | null, alunoId: string): Acesso {
  if (!aula) return { ok: false, motivo: "nao_encontrada" };
  if (!alunoId || !aula.aluno_id || aula.aluno_id !== alunoId) return { ok: false, motivo: "outro_aluno" };
  if (!aula.estado || !ESTADOS_COM_CADERNO.has(aula.estado)) return { ok: false, motivo: "nao_entregue" };
  return { ok: true };
}

export interface LinhaQuadro {
  seq: number;
  payload: unknown;
}

/** Busca as linhas `de..ate` (inclusivo, como `.range()` do Supabase), em ordem de `seq`. */
export type BuscarPagina = (de: number, ate: number) => Promise<Resultado<LinhaQuadro[]>>;

export interface EventosDoCaderno {
  eventos: unknown[];
  truncado: boolean;
}

/** Lê todas as páginas em ordem de `seq`; repetido (reconexão) fica uma vez só, o primeiro gravado. */
export async function listarEventosPaginado(
  buscar: BuscarPagina,
  { tamanho = TAMANHO_PAGINA, maxPaginas = MAX_PAGINAS } = {},
): Promise<Resultado<EventosDoCaderno>> {
  const linhas: LinhaQuadro[] = [];
  let truncado = false;
  for (let pagina = 0; ; pagina++) {
    if (pagina >= maxPaginas) {
      truncado = true;
      break;
    }
    const de = pagina * tamanho;
    const res = await buscar(de, de + tamanho - 1);
    if (!res.ok) return res;
    linhas.push(...res.dados);
    if (res.dados.length < tamanho) break;
  }
  const vistos = new Set<number>();
  const eventos = linhas
    .filter((l) => l && typeof l.seq === "number" && Number.isFinite(l.seq))
    .sort((a, b) => a.seq - b.seq)
    .filter((l) => {
      if (vistos.has(l.seq)) return false;
      vistos.add(l.seq);
      return true;
    })
    .map((l) => l.payload);
  return { ok: true, dados: { eventos, truncado } };
}

export interface DepsCaderno<A extends AulaDoCaderno> {
  buscarAula: (aulaId: string) => Promise<Resultado<A | null>>;
  buscarPagina: (aulaId: string, de: number, ate: number) => Promise<Resultado<LinhaQuadro[]>>;
}

export type Caderno<A extends AulaDoCaderno> =
  | { tipo: "erro"; etapa: "aula" | "eventos"; erro: string }
  | { tipo: "negado"; motivo: MotivoNegado }
  | { tipo: "ok"; aula: A; eventos: unknown[]; truncado: boolean };

/** Aula → dono/estado → só então `quadro_eventos`. Negado nunca consulta o quadro. */
export async function carregarCaderno<A extends AulaDoCaderno>(
  alunoId: string,
  aulaId: string,
  deps: DepsCaderno<A>,
): Promise<Caderno<A>> {
  const aulaRes = await deps.buscarAula(aulaId);
  if (!aulaRes.ok) return { tipo: "erro", etapa: "aula", erro: aulaRes.erro };
  const acesso = verificarAcesso(aulaRes.dados, alunoId);
  if (!acesso.ok) return { tipo: "negado", motivo: acesso.motivo };
  const aula = aulaRes.dados as A;
  const evRes = await listarEventosPaginado((de, ate) => deps.buscarPagina(aula.id, de, ate));
  if (!evRes.ok) return { tipo: "erro", etapa: "eventos", erro: evRes.erro };
  return { tipo: "ok", aula, ...evRes.dados };
}
