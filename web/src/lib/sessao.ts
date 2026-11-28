import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ALUNO_PADRAO_DEMO, alunoDemoExiste, demoSemBanco } from "./demo";

// Sessão da demo: só um cookie com o id do aluno escolhido em /entrar.
// Sem senha, sem Supabase Auth — é propositalmente simples (spec 07).
// O valor é `<id>.<hmac>`: o id é público (aparece no HTML de /entrar), então a
// assinatura impede forjar o cookie com um uuid qualquer. Sem segredo configurado
// (demo local sem .env), aceita o id cru como antes.

export const COOKIE_ALUNO = "aluno_id";

function segredoSessao(): string {
  return (
    process.env.SESSAO_SEGREDO ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.SUPABASE_SECRET_KEY ??
    process.env.CHAMADA_CHAVE ??
    ""
  );
}

function assinaturaDe(id: string, segredo: string): string {
  return createHmac("sha256", segredo).update(`aluno:${id}`).digest("base64url");
}

/** Valor a gravar no cookie: `id.assinatura` (ou só `id` quando não há segredo). */
export function valorCookieAluno(id: string): string {
  const segredo = segredoSessao();
  return segredo ? `${id}.${assinaturaDe(id, segredo)}` : id;
}

/** Extrai o aluno_id do cookie, ou null se a assinatura não bater. */
export function alunoIdDoCookie(valor: string | undefined): string | null {
  if (!valor) return null;
  const segredo = segredoSessao();
  if (!segredo) return valor;
  const ponto = valor.lastIndexOf(".");
  if (ponto <= 0) return null;
  const id = valor.slice(0, ponto);
  const sig = valor.slice(ponto + 1);
  const esperada = assinaturaDe(id, segredo);
  if (sig.length !== esperada.length) return null;
  return timingSafeEqual(Buffer.from(sig), Buffer.from(esperada)) ? id : null;
}

export async function alunoIdAtual(): Promise<string | null> {
  const store = await cookies();
  return alunoIdDoCookie(store.get(COOKIE_ALUNO)?.value);
}

/** Devolve o aluno logado ou manda para /entrar. Só usar em Server Components. */
export async function exigirAlunoId(): Promise<string> {
  const id = await alunoIdAtual();
  // Modo demo sem banco (T21): sem cookie válido, entra como a aluna padrão (Ana).
  if (demoSemBanco()) return id && alunoDemoExiste(id) ? id : ALUNO_PADRAO_DEMO;
  if (!id) redirect("/entrar");
  return id;
}
