"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { encerrarSessaoResponsavel, exigirResponsavel, trocarConvitePorSessao } from "@/src/responsavel/acesso";
import { alterarConsentimento } from "@/src/responsavel/dados";

export async function entrarResponsavel(form: FormData) {
  const token = form.get("token");
  if (typeof token === "string" && await trocarConvitePorSessao(token)) redirect("/responsavel");
  redirect("/responsavel/entrar?erro=link");
}

export async function sairResponsavel() {
  await encerrarSessaoResponsavel();
  redirect("/responsavel");
}

export async function salvarConsentimento(form: FormData) {
  const responsavel = await exigirResponsavel();
  const aluno = z.uuid().safeParse(form.get("aluno_id"));
  const acao = form.get("acao");
  if (!aluno.success || (acao !== "aceitar" && acao !== "revogar")) redirect("/responsavel");
  if (acao === "aceitar" && form.get("confirmar") !== "sim") redirect(`/responsavel/${aluno.data}?erro=consentimento`);
  try {
    await alterarConsentimento(responsavel, aluno.data, acao === "aceitar");
  } catch {
    redirect(`/responsavel/${aluno.data}?erro=consentimento${acao === "revogar" ? "&painel=autorizacao" : ""}`);
  }
  redirect(`/responsavel/${aluno.data}?resultado=${acao === "aceitar" ? "aceita" : "revogada"}`);
}
