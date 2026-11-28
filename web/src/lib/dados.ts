import { demo, demoSemBanco } from "./demo";
import { supabaseServer } from "./supabase";
import {
  falha,
  ok,
  type Aluno,
  type Aula,
  type CronogramaItem,
  type Disciplina,
  type Resultado,
} from "./tipos";

// Leituras do núcleo (spec 01) usadas pelas telas. Tudo defensivo: se o
// Supabase não estiver configurado ou a tabela ainda não existir, devolve
// { ok: false, erro } em vez de lançar — a tela mostra o estado de erro.

export async function buscarAluno(id: string): Promise<Resultado<Aluno | null>> {
  if (demoSemBanco()) return demo.buscarAluno(id);
  try {
    const { data, error } = await supabaseServer()
      .from("alunos")
      .select("id, nome, email, turma_id")
      .eq("id", id)
      .maybeSingle();
    if (error) return falha(error.message);
    return ok((data as Aluno | null) ?? null);
  } catch (e) {
    return falha(e);
  }
}

export async function listarAlunos(): Promise<Resultado<Aluno[]>> {
  if (demoSemBanco()) return demo.listarAlunos();
  try {
    const { data, error } = await supabaseServer()
      .from("alunos")
      .select("id, nome, email, turma_id")
      .order("nome");
    if (error) return falha(error.message);
    return ok((data ?? []) as Aluno[]);
  } catch (e) {
    return falha(e);
  }
}

export async function listarDisciplinas(): Promise<Resultado<Disciplina[]>> {
  if (demoSemBanco()) return demo.listarDisciplinas();
  try {
    const { data, error } = await supabaseServer()
      .from("disciplinas")
      .select("id, nome")
      .order("nome");
    if (error) return falha(error.message);
    return ok((data ?? []) as Disciplina[]);
  } catch (e) {
    return falha(e);
  }
}

export async function listarAulasDoAluno(
  alunoId: string,
): Promise<Resultado<Aula[]>> {
  if (demoSemBanco()) return demo.listarAulasDoAluno(alunoId);
  try {
    const { data, error } = await supabaseServer()
      .from("aulas")
      .select(
        "id, aluno_id, disciplina_id, tema, horario, estado, link, modo, sala, origem",
      )
      .eq("aluno_id", alunoId)
      .order("horario", { ascending: true })
      .limit(100);
    if (error) return falha(error.message);
    return ok((data ?? []) as Aula[]);
  } catch (e) {
    return falha(e);
  }
}

// contexto_recente(aluno, disciplina) da spec 01, versão simples:
// itens do cronograma da turma nos últimos 14 dias e nos próximos 7.
export async function listarTemasCronograma(
  turmaId: string,
  disciplinaId: string,
): Promise<Resultado<CronogramaItem[]>> {
  try {
    const hoje = new Date();
    const de = new Date(hoje.getTime() - 14 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const ate = new Date(hoje.getTime() + 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    if (demoSemBanco()) return demo.listarTemasCronograma(turmaId, disciplinaId, de, ate);
    const { data, error } = await supabaseServer()
      .from("cronograma_itens")
      .select("id, turma_id, disciplina_id, data, topico")
      .eq("turma_id", turmaId)
      .eq("disciplina_id", disciplinaId)
      .gte("data", de)
      .lte("data", ate)
      .order("data", { ascending: false });
    if (error) return falha(error.message);
    return ok((data ?? []) as CronogramaItem[]);
  } catch (e) {
    return falha(e);
  }
}
