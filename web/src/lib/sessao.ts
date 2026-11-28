import { cookies } from "next/headers";
import { redirect } from "next/navigation";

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
  if (!id) redirect("/entrar");
  return id;
}
