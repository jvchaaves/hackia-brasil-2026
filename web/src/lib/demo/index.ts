// T21 · Modo demo sem banco. Ligado quando DEMO_SEM_BANCO=1 ou quando faltam as
// variáveis do Supabase no servidor. As leituras de src/lib/dados.ts e
// src/components/aula/dados.ts fazem short-circuit para cá; o caminho real fica intacto.
// Só servidor: no navegador process.env.SUPABASE_* não existe e daria "true" sempre.
import { connection } from "next/server";
import { ok, type Aluno, type CronogramaItem, type Disciplina, type Resultado } from "@/src/lib/tipos";
import type { Fala, TipoArtefato } from "@/src/components/aula/artefatos";
import { ALUNO_ANA, ALUNOS, DISCIPLINAS, dataset, type AulaDemo } from "./dados";

export function demoSemBanco(): boolean {
  if (process.env.DEMO_SEM_BANCO === "1") return true;
  return !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY;
}

/** Aluno usado quando não há cookie válido no modo demo (auto-login). */
export const ALUNO_PADRAO_DEMO = ALUNO_ANA;

export function alunoDemoExiste(id: string): boolean {
  return ALUNOS.some((a) => a.id === id);
}

// ---- Respostas no formato de cada leitura ----

// Cada leitura demo marca a requisição como dinâmica, como o fetch real ao
// Supabase faria; sem isso o Date.now() das páginas cai no prerender
// (cacheComponents + partialPrefetching) e o Next acusa erro.
function aoVivo<A extends unknown[], R>(fn: (...a: A) => R) {
  return async (...a: A): Promise<R> => {
    await connection();
    return fn(...a);
  };
}

const leituras = {
  buscarAluno: (id: string): Resultado<Aluno | null> => ok(ALUNOS.find((a) => a.id === id) ?? null),
  listarAlunos: (): Resultado<Aluno[]> => ok([...ALUNOS].sort((a, b) => a.nome.localeCompare(b.nome))),
  listarDisciplinas: (): Resultado<Disciplina[]> => ok([...DISCIPLINAS].sort((a, b) => a.nome.localeCompare(b.nome))),
  listarAulasDoAluno: (alunoId: string): Resultado<AulaDemo[]> =>
    ok(dataset().AULAS.filter((a) => a.aluno_id === alunoId).sort((x, y) => x.horario.localeCompare(y.horario))),
  listarTemasCronograma: (turmaId: string, disciplinaId: string, de: string, ate: string): Resultado<CronogramaItem[]> =>
    ok(
      dataset().CRONOGRAMA.filter((c) => c.turma_id === turmaId && c.disciplina_id === disciplinaId && c.data >= de && c.data <= ate).sort((x, y) =>
        y.data.localeCompare(x.data),
      ),
    ),

  buscarAula: (id: string): Resultado<AulaDemo | null> => ok(dataset().AULAS.find((a) => a.id === id) ?? null),
  buscarDisciplina: (id: string | null): Resultado<string | null> => ok(DISCIPLINAS.find((d) => d.id === id)?.nome ?? null),
  listarArtefatos: (aulaId: string): Resultado<Map<TipoArtefato, unknown>> =>
    ok(new Map((dataset().ARTEFATOS[aulaId] ?? []).map((a) => [a.tipo as TipoArtefato, a.conteudo]))),
  listarTranscricao: (aulaId: string): Resultado<Fala[]> => ok(dataset().TRANSCRICAO[aulaId] ?? []),
  listarDuvidas: (aulaId: string) => ok(dataset().DUVIDAS.filter((d) => d.aula_id === aulaId).map(({ topico, nota }) => ({ topico, nota }))),
  listarRespostas: (aulaId: string, alunoId: string) =>
    ok(
      dataset().RESPOSTAS.filter((r) => r.aula_id === aulaId && r.aluno_id === alunoId).map(({ questao, resposta, correta, feedback }) => ({
        questao,
        resposta,
        correta,
        feedback,
      })),
    ),
  listarRespostasDoAluno: (alunoId: string) =>
    ok(
      dataset().RESPOSTAS.filter((r) => r.aluno_id === alunoId).map(({ aula_id, questao, resposta, correta, feedback }) => ({
        aula_id,
        questao,
        resposta,
        correta,
        feedback,
      })),
    ),
  listarDuvidasDasAulas: (aulaIds: string[]) => ok(dataset().DUVIDAS.filter((d) => aulaIds.includes(d.aula_id))),
  listarArtefatosDasAulas: (aulaIds: string[], tipos: TipoArtefato[]) =>
    ok(
      aulaIds.flatMap((id) =>
        (dataset().ARTEFATOS[id] ?? []).filter((a) => tipos.includes(a.tipo as TipoArtefato)).map((a) => ({ aula_id: id, ...a })),
      ),
    ),
  listarCronogramaFuturo: (turmaId: string, hoje: string) =>
    ok(
      dataset().CRONOGRAMA.filter((c) => c.turma_id === turmaId && c.data >= hoje)
        .sort((x, y) => x.data.localeCompare(y.data))
        .map(({ disciplina_id, data, topico }) => ({ disciplina_id, data, topico })),
    ),
};

type Leituras = typeof leituras;
export const demo = Object.fromEntries(Object.entries(leituras).map(([k, fn]) => [k, aoVivo(fn as (...a: unknown[]) => unknown)])) as {
  [K in keyof Leituras]: (...a: Parameters<Leituras[K]>) => Promise<ReturnType<Leituras[K]>>;
};
