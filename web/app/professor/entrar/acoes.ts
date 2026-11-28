"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_PROFESSOR, valorCookieProfessor } from "@/src/lib/sessao-professor";
import { buscarProfessor } from "../dados";

// T41 · Login do professor na demo, espelho de entrarAluno (src/lib/acoes.ts): escolheu na
// lista, conferiu que existe, gravou o cookie assinado, entrou.
export async function entrarProfessor(formData: FormData) {
  const id = String(formData.get("professor_id") ?? "").trim();
  if (!id) redirect("/professor/entrar?erro=escolha");

  // redirect() lança, então fica fora de qualquer try.
  const res = await buscarProfessor(id);
  if (!res.ok) redirect("/professor/entrar?erro=banco");
  if (!res.dados) redirect("/professor/entrar?erro=professor");

  const store = await cookies();
  store.set(COOKIE_PROFESSOR, valorCookieProfessor(id), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24, // 1 dia, como a sessão do aluno
  });
  redirect("/professor");
}

export async function sairProfessor() {
  const store = await cookies();
  store.delete(COOKIE_PROFESSOR);
  redirect("/professor/entrar");
}
