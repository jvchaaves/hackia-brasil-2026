// T36 · Portal do professor: leituras e gravação de `cronograma_itens`.
// Fica aqui (e não em src/lib/dados.ts) para não mexer em arquivo de outra frente.
// No modo demo, lê o dataset da Ana/Caio e grava só em memória (some ao reiniciar).
import { connection } from "next/server";
import { z } from "zod";
import { supabaseServer } from "@/src/lib/supabase";
import { demoSemBanco } from "@/src/lib/demo";
import { DISCIPLINAS, ESCOLA, PROFESSORES, TURMAS, dataset } from "@/src/lib/demo/dados";
import { falha, ok, type Resultado } from "@/src/lib/tipos";

export interface TurmaProfessor {
  id: string;
  serie: string;
  turno: string;
  escola: string;
}

export interface RegistroCronograma {
  id: string;
  data: string;
  topico: string;
  disciplina: string;
  professor: string | null;
}

/**
 * Marca os itens postados por aqui na coluna `professor`. O prompt do preparador usa essa
 * marca para saber que o texto depois de " — " no tópico é o que o professor mostrou em aula.
 */
export const MARCA_PORTAL = "(portal do professor)";
export const SEPARADOR_RESUMO = " — ";

const DIA = 24 * 60 * 60 * 1000;
export const hojeEscola = (deslocDias = 0) =>
  new Date(Date.now() + deslocDias * DIA).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Hoje (ou deslocado) em dd/mm/aaaa, o formato do campo de data do formulário. */
export const dataBr = (deslocDias = 0) => {
  const [a, m, d] = hojeEscola(deslocDias).split("-");
  return `${d}/${m}/${a}`;
};

/** T39: aceita dd/mm/aaaa (formulário) ou AAAA-MM-DD (JSON) e devolve AAAA-MM-DD. */
function dataIso(d: string): string {
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(d);
  return br ? `${br[3]}-${br[2]}-${br[1]}` : d;
}

/** Entrada do POST. Data: dd/mm/aaaa ou AAAA-MM-DD real, de 60 dias atrás até 30 à frente (fuso da escola). */
export const EntradaCronograma = z.object({
  turma_id: z.string().regex(UUID, "turma"),
  disciplina_id: z.string().regex(UUID, "disciplina"),
  topico: z.string().trim().min(2, "topico").max(120, "topico"),
  resumo: z.string().trim().max(500, "resumo").optional().default(""),
  professor: z.string().trim().max(80, "professor").optional().default(""),
  data: z
    .string()
    .trim()
    .optional()
    .transform((d) => (d ? dataIso(d) : hojeEscola()))
    .refine((d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d, "data")
    .refine((d) => d >= hojeEscola(-60) && d <= hojeEscola(30), "data"),
});
export type EntradaCronograma = z.infer<typeof EntradaCronograma>;

/** Linha gravada em `cronograma_itens`. Sem coluna de material no schema: o resumo vai no tópico. */
export function linhaCronograma(e: EntradaCronograma) {
  const resumo = e.resumo.replace(/\s+/g, " ");
  return {
    turma_id: e.turma_id,
    disciplina_id: e.disciplina_id,
    data: e.data,
    topico: resumo ? `${e.topico}${SEPARADOR_RESUMO}${resumo}` : e.topico,
    professor: `${e.professor || "Professor"} ${MARCA_PORTAL}`,
    prova: false,
  };
}

// ---- T41 · Contas de professor ----

export interface Professor {
  id: string;
  nome: string;
  escola_id: string;
  escola: string;
  disciplina_id: string;
  disciplina: string;
}

type LinhaProfessor = {
  id: string;
  nome: string;
  escola_id: string;
  disciplina_id: string;
  escolas?: { nome?: string } | { nome?: string }[] | null;
  disciplinas?: { nome?: string } | { nome?: string }[] | null;
};
const nomeEmbed = (e: LinhaProfessor["escolas"]) => (Array.isArray(e) ? e[0]?.nome : e?.nome) ?? "";
const deLinha = (p: LinhaProfessor): Professor => ({
  id: p.id,
  nome: p.nome,
  escola_id: p.escola_id,
  escola: nomeEmbed(p.escolas) || "Escola",
  disciplina_id: p.disciplina_id,
  disciplina: nomeEmbed(p.disciplinas) || "Disciplina",
});
const professorDemo = (p: (typeof PROFESSORES)[number]): Professor => ({
  id: p.id,
  nome: p.nome,
  escola_id: p.escola_id,
  escola: ESCOLA.nome,
  disciplina_id: p.disciplina_id,
  disciplina: DISCIPLINAS.find((d) => d.id === p.disciplina_id)?.nome ?? "Disciplina",
});
const CAMPOS_PROFESSOR = "id, nome, escola_id, disciplina_id, escolas(nome), disciplinas(nome)";

/** Lista de /professor/entrar: nome, disciplina e escola (sem e-mail, como a lista de alunos). */
export async function listarProfessores(): Promise<Resultado<Professor[]>> {
  if (demoSemBanco()) {
    await connection();
    return ok(PROFESSORES.map(professorDemo));
  }
  try {
    const { data, error } = await supabaseServer().from("professores").select(CAMPOS_PROFESSOR).order("nome").limit(200);
    if (error) return falha(error.message);
    return ok(((data ?? []) as LinhaProfessor[]).map(deLinha));
  } catch (e) {
    return falha(e);
  }
}

/** Professor pelo id (o da sessão). `dados: null` se não existe. */
export async function buscarProfessor(id: string): Promise<Resultado<Professor | null>> {
  if (demoSemBanco()) {
    await connection();
    const p = PROFESSORES.find((x) => x.id === id);
    return ok(p ? professorDemo(p) : null);
  }
  if (!UUID.test(id)) return ok(null);
  try {
    const { data, error } = await supabaseServer().from("professores").select(CAMPOS_PROFESSOR).eq("id", id).maybeSingle();
    if (error) return falha(error.message);
    return ok(data ? deLinha(data as LinhaProfessor) : null);
  } catch (e) {
    return falha(e);
  }
}

/** Turmas da escola do professor (o professor só registra e vê as turmas da escola dele). */
export async function listarTurmas(escolaId: string): Promise<Resultado<TurmaProfessor[]>> {
  if (demoSemBanco()) {
    await connection();
    return ok(
      TURMAS.filter((t) => t.escola_id === escolaId).map((t) => ({ id: t.id, serie: t.serie, turno: t.turno, escola: ESCOLA.nome })),
    );
  }
  try {
    const { data, error } = await supabaseServer()
      .from("turmas")
      .select("id, serie, turno, escolas(nome)")
      .eq("escola_id", escolaId)
      .order("serie");
    if (error) return falha(error.message);
    return ok(
      (data ?? []).map((t) => {
        const esc = (t as { escolas?: { nome?: string } | { nome?: string }[] | null }).escolas;
        const nome = Array.isArray(esc) ? esc[0]?.nome : esc?.nome;
        return { id: t.id as string, serie: t.serie as string, turno: t.turno as string, escola: nome ?? "Escola" };
      }),
    );
  } catch (e) {
    return falha(e);
  }
}

// Modo demo: o que o professor registrou fica em `globalThis`, não no dataset. A rota
// e as páginas são bundles separados no build, cada um com sua cópia do módulo do
// dataset; um push lá não era visto pelas páginas. Some ao reiniciar o servidor e não
// é compartilhado entre instâncias da Vercel.
type ItemDemoPortal = { id: string; turma_id: string; disciplina_id: string | null; data: string; topico: string; professor?: string };
const chaveDemo = Symbol.for("tutor.professor.demo");
export function itensDemoPortal(): ItemDemoPortal[] {
  const g = globalThis as unknown as Record<symbol, ItemDemoPortal[] | undefined>;
  return (g[chaveDemo] ??= []);
}
/** Cronograma demo do seed + o que foi registrado pelo portal neste processo. */
export function cronogramaDemo(): ItemDemoPortal[] {
  return [...dataset().CRONOGRAMA, ...itensDemoPortal()];
}

/** Últimos registros da turma (opcionalmente de uma disciplina), mais recentes primeiro. */
export async function listarRegistros(turmaId: string, disciplinaId?: string, limite = 10): Promise<Resultado<RegistroCronograma[]>> {
  if (demoSemBanco()) {
    await connection();
    const nomes = new Map(DISCIPLINAS.map((d) => [d.id, d.nome]));
    const itens = cronogramaDemo()
      .filter((c) => c.turma_id === turmaId && (!disciplinaId || c.disciplina_id === disciplinaId))
      .sort((a, b) => b.data.localeCompare(a.data))
      .slice(0, limite)
      .map((c) => ({
        id: c.id,
        data: c.data,
        topico: c.topico,
        disciplina: nomes.get(c.disciplina_id ?? "") ?? "",
        professor: c.professor ?? null,
      }));
    return ok(itens);
  }
  try {
    let q = supabaseServer()
      .from("cronograma_itens")
      .select("id, data, topico, professor, disciplinas(nome)")
      .eq("turma_id", turmaId);
    if (disciplinaId) q = q.eq("disciplina_id", disciplinaId);
    const { data, error } = await q.order("data", { ascending: false }).limit(limite);
    if (error) return falha(error.message);
    return ok(
      (data ?? []).map((c) => {
        const d = (c as { disciplinas?: { nome?: string } | { nome?: string }[] | null }).disciplinas;
        return {
          id: c.id as string,
          data: c.data as string,
          topico: c.topico as string,
          professor: (c.professor as string | null) ?? null,
          disciplina: (Array.isArray(d) ? d[0]?.nome : d?.nome) ?? "",
        };
      }),
    );
  } catch (e) {
    return falha(e);
  }
}

export class ErroCronograma extends Error {
  constructor(public readonly codigo: "turma" | "disciplina" | "banco", public readonly status: number) {
    super(codigo);
  }
}

/** A turma existe e é da escola informada? Erro de banco vira ErroCronograma("banco"). */
export async function turmaDaEscola(turmaId: string, escolaId: string): Promise<boolean> {
  if (demoSemBanco()) return TURMAS.some((t) => t.id === turmaId && t.escola_id === escolaId);
  if (!UUID.test(turmaId)) return false;
  const { data, error } = await supabaseServer().from("turmas").select("id").eq("id", turmaId).eq("escola_id", escolaId).maybeSingle();
  if (error) throw new ErroCronograma("banco", 503);
  return data !== null;
}

/** Grava o item. No modo demo, só em memória (`persistido: false`). */
export async function registrarCronograma(e: EntradaCronograma): Promise<{ id: string; persistido: boolean }> {
  const linha = linhaCronograma(e);
  if (demoSemBanco()) {
    if (!TURMAS.some((t) => t.id === e.turma_id)) throw new ErroCronograma("turma", 400);
    if (!DISCIPLINAS.some((d) => d.id === e.disciplina_id)) throw new ErroCronograma("disciplina", 400);
    const id = crypto.randomUUID();
    itensDemoPortal().push({ id, turma_id: linha.turma_id, disciplina_id: linha.disciplina_id, data: linha.data, topico: linha.topico, professor: linha.professor });
    return { id, persistido: false };
  }
  const { data, error } = await supabaseServer().from("cronograma_itens").insert(linha).select("id").single();
  if (error) {
    // 23503 = FK: turma ou disciplina inexistente.
    if (error.code === "23503") throw new ErroCronograma(error.message.includes("disciplina") ? "disciplina" : "turma", 400);
    throw new ErroCronograma("banco", 503);
  }
  return { id: (data as { id: string }).id, persistido: true };
}
