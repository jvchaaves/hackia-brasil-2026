import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ALUNO_PADRAO_DEMO, alunoDemoExiste, demoSemBanco } from "./demo";

// Sessão da demo: só um cookie com o id do aluno escolhido em /entrar.
// Sem senha, sem Supabase Auth — é propositalmente simples (spec 07).

export const COOKIE_ALUNO = "aluno_id";

export async function alunoIdAtual(): Promise<string | null> {
  const store = await cookies();
  const valor = store.get(COOKIE_ALUNO)?.value;
  return valor && valor.length > 0 ? valor : null;
}

/** Devolve o aluno logado ou manda para /entrar. Só usar em Server Components. */
export async function exigirAlunoId(): Promise<string> {
  const id = await alunoIdAtual();
  // Modo demo sem banco (T21): sem cookie válido, entra como a aluna padrão (Ana).
  if (demoSemBanco()) return id && alunoDemoExiste(id) ? id : ALUNO_PADRAO_DEMO;
  if (!id) redirect("/entrar");
  return id;
}
