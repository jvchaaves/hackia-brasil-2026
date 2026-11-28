// T16 · Leituras das telas da aula e do progresso. Tudo defensivo como em
// src/lib/dados.ts: tabela/coluna inexistente (banco do Meireles ainda não
// rodou) vira { ok: false, erro } e a tela mostra estado legível.
import type { SupabaseClient } from "@supabase/supabase-js";
import { demo, demoSemBanco } from "@/src/lib/demo";
import { supabaseServer } from "@/src/lib/supabase";
import { falha, ok, type Aula, type Resultado } from "@/src/lib/tipos";
import type { Fala, TipoArtefato } from "@/src/components/aula/artefatos";

export interface ArtefatoLinha {
  tipo: string;
  conteudo: unknown;
}

export interface DuvidaLinha {
  topico: string | null;
  nota: string | null;
}

export interface RespostaLinha {
  questao: string | number | null;
  resposta: string | null;
  correta: boolean | null;
  feedback: string | null;
}

/** 22P02 = invalid_text_representation (ex.: id que não é uuid): é "não existe", não erro de banco. */
function idInvalido(error: { code?: string } | null): boolean {
  return error?.code === "22P02";
}

/** supabaseServer() lança quando falta .env — aqui vira Resultado de erro. */
function banco(): Resultado<SupabaseClient> {
  try {
    return ok(supabaseServer());
  } catch (e) {
    return falha(e);
  }
}

export async function buscarAula(id: string): Promise<Resultado<Aula | null>> {
  if (demoSemBanco()) return demo.buscarAula(id);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("aulas")
      .select(
        "id, aluno_id, disciplina_id, tema, horario, estado, link, modo, sala, origem, plano",
      )
      .eq("id", id)
      .maybeSingle();
    if (idInvalido(error)) return ok(null);
    if (error) return falha(error.message);
    return ok((data as Aula | null) ?? null);
  } catch (e) {
    return falha(e);
  }
}

export async function buscarDisciplina(
  id: string | null,
): Promise<Resultado<string | null>> {
  if (demoSemBanco()) return demo.buscarDisciplina(id);
  if (!id) return ok(null);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("disciplinas")
      .select("nome")
      .eq("id", id)
      .maybeSingle();
    if (idInvalido(error)) return ok(null);
    if (error) return falha(error.message);
    return ok((data as { nome?: string } | null)?.nome ?? null);
  } catch (e) {
    return falha(e);
  }
}

export async function listarArtefatos(
  aulaId: string,
): Promise<Resultado<Map<TipoArtefato, unknown>>> {
  if (demoSemBanco()) return demo.listarArtefatos(aulaId);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("aula_artefatos")
      .select("tipo, conteudo")
      .eq("aula_id", aulaId);
    if (idInvalido(error)) return ok(new Map());
    if (error) return falha(error.message);
    const mapa = new Map<TipoArtefato, unknown>();
    for (const a of (data ?? []) as ArtefatoLinha[]) {
      if (a?.tipo && mapa.has(a.tipo as TipoArtefato) === false) {
        mapa.set(a.tipo as TipoArtefato, a.conteudo);
      }
    }
    return ok(mapa);
  } catch (e) {
    return falha(e);
  }
}

export async function listarTranscricao(
  aulaId: string,
): Promise<Resultado<Fala[]>> {
  if (demoSemBanco()) return demo.listarTranscricao(aulaId);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("aula_transcricao")
      .select("quem, texto, instante_ms")
      .eq("aula_id", aulaId)
      .order("instante_ms", { ascending: true });
    if (idInvalido(error)) return ok([]);
    if (error) return falha(error.message);
    const falas = ((data ?? []) as Fala[])
      .filter((f) => f && typeof f.texto === "string" && f.texto.trim())
      .map((f) => ({ ...f, texto: f.texto.trim() }));
    return ok(falas);
  } catch (e) {
    return falha(e);
  }
}

export async function listarDuvidas(
  aulaId: string,
): Promise<Resultado<DuvidaLinha[]>> {
  if (demoSemBanco()) return demo.listarDuvidas(aulaId);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("aula_duvidas")
      .select("topico, nota")
      .eq("aula_id", aulaId);
    if (idInvalido(error)) return ok([]);
    if (error) return falha(error.message);
    return ok((data ?? []) as DuvidaLinha[]);
  } catch (e) {
    return falha(e);
  }
}

export async function listarRespostas(
  aulaId: string,
  alunoId: string,
): Promise<Resultado<RespostaLinha[]>> {
  if (demoSemBanco()) return demo.listarRespostas(aulaId, alunoId);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("exercicios_respostas")
      .select("questao, resposta, correta, feedback")
      .eq("aula_id", aulaId)
      .eq("aluno_id", alunoId)
      .order("criado_em", { ascending: true }); // cronológica: a última por questão vale
    if (idInvalido(error)) return ok([]);
    if (error) return falha(error.message);
    return ok((data ?? []) as RespostaLinha[]);
  } catch (e) {
    return falha(e);
  }
}

// ---- Meu progresso (/progresso) ----

export interface RespostaProgresso extends RespostaLinha {
  aula_id: string | null;
}

export async function listarRespostasDoAluno(
  alunoId: string,
): Promise<Resultado<RespostaProgresso[]>> {
  if (demoSemBanco()) return demo.listarRespostasDoAluno(alunoId);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("exercicios_respostas")
      .select("aula_id, questao, resposta, correta, feedback")
      .eq("aluno_id", alunoId)
      .order("criado_em", { ascending: false })
      .limit(500);
    if (idInvalido(error)) return ok([]);
    if (error) return falha(error.message);
    // As 500 mais recentes, devolvidas em ordem cronológica (a última por questão vale).
    return ok(((data ?? []) as RespostaProgresso[]).reverse());
  } catch (e) {
    return falha(e);
  }
}

export interface DuvidaProgresso extends DuvidaLinha {
  aula_id: string | null;
}

export async function listarDuvidasDasAulas(
  aulaIds: string[],
): Promise<Resultado<DuvidaProgresso[]>> {
  if (demoSemBanco()) return demo.listarDuvidasDasAulas(aulaIds);
  if (aulaIds.length === 0) return ok([]);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("aula_duvidas")
      .select("aula_id, topico, nota")
      .in("aula_id", aulaIds)
      .limit(500);
    if (error) return falha(error.message);
    return ok((data ?? []) as DuvidaProgresso[]);
  } catch (e) {
    return falha(e);
  }
}

export interface ArtefatoProgresso {
  aula_id: string | null;
  tipo: string;
  conteudo: unknown;
}

export async function listarArtefatosDasAulas(
  aulaIds: string[],
  tipos: TipoArtefato[],
): Promise<Resultado<ArtefatoProgresso[]>> {
  if (demoSemBanco()) return demo.listarArtefatosDasAulas(aulaIds, tipos);
  if (aulaIds.length === 0 || tipos.length === 0) return ok([]);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("aula_artefatos")
      .select("aula_id, tipo, conteudo")
      .in("aula_id", aulaIds)
      .in("tipo", tipos)
      .limit(500);
    if (error) return falha(error.message);
    return ok((data ?? []) as ArtefatoProgresso[]);
  } catch (e) {
    return falha(e);
  }
}

export interface CronogramaFuturo {
  disciplina_id: string | null;
  data: string;
  topico: string;
}

/** Próximos tópicos do cronograma da turma (daqui pra frente). */
export async function listarCronogramaFuturo(
  turmaId: string,
): Promise<Resultado<CronogramaFuturo[]>> {
  const hoje = new Date().toISOString().slice(0, 10);
  // Modo demo antes de abrir o banco: sem env, banco() falharia e o demo nunca rodaria.
  if (demoSemBanco()) return demo.listarCronogramaFuturo(turmaId, hoje);
  const db = banco();
  if (!db.ok) return falha(db.erro);
  try {
    const { data, error } = await db.dados
      .from("cronograma_itens")
      .select("disciplina_id, data, topico")
      .eq("turma_id", turmaId)
      .gte("data", hoje)
      .order("data", { ascending: true })
      .limit(60);
    if (error) return falha(error.message);
    return ok((data ?? []) as CronogramaFuturo[]);
  } catch (e) {
    return falha(e);
  }
}
