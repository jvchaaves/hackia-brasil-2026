"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { alunoDemoExiste, demoSemBanco } from "./demo";
import { supabaseServer } from "./supabase";
import { COOKIE_ALUNO, valorCookieAluno } from "./sessao";

// Login da demo: escolheu o aluno na lista, gravou o cookie, entrou.
export async function entrarAluno(formData: FormData) {
  const alunoId = String(formData.get("aluno_id") ?? "").trim();
  if (!alunoId) redirect("/entrar?erro=escolha");

  // Confere que o aluno existe (se o banco estiver no ar). redirect() lança,
  // então nunca pode ficar dentro do try.
  let existe = false;
  if (demoSemBanco()) existe = alunoDemoExiste(alunoId);
  else try {
    const { data, error } = await supabaseServer()
      .from("alunos")
      .select("id")
      .eq("id", alunoId)
      .maybeSingle();
    existe = !error && data !== null;
  } catch {
    existe = false;
  }
  if (!existe) redirect("/entrar?erro=aluno");

  const store = await cookies();
  store.set(COOKIE_ALUNO, valorCookieAluno(alunoId), {
    httpOnly: true,
    sameSite: "lax",
    // Só em produção (https): em `npm run dev` o login local por http continua funcionando.
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24, // 1 dia — cobre a demo inteira
  });
  redirect("/");
}

export async function sairAluno() {
  const store = await cookies();
  store.delete(COOKIE_ALUNO);
  redirect("/entrar");
}
