import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { demoSemBanco } from "./demo";
import { PROFESSORES } from "./demo/dados";

// T41 · Sessão do professor, espelho de ./sessao.ts (aluno): cookie `professor_id` com
// `<id>.<hmac>`. O id é público (aparece em /professor/entrar), então a assinatura impede
// forjar o cookie. Mesma cadeia de segredos da sessão do aluno; o prefixo do HMAC é outro,
// para uma assinatura de aluno nunca valer como de professor. Sem segredo configurado
// (demo local sem .env), aceita o id cru, como a sessão do aluno.

export const COOKIE_PROFESSOR = "professor_id";

/** Professor que entra sozinho no modo demo (Prof. Rita, Biologia), como a Ana no site do aluno. */
export const PROFESSOR_PADRAO_DEMO = PROFESSORES[0].id;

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
  return createHmac("sha256", segredo).update(`professor-sessao:${id}`).digest("base64url");
}

/** Valor a gravar no cookie: `id.assinatura` (ou só `id` quando não há segredo). */
export function valorCookieProfessor(id: string): string {
  const segredo = segredoSessao();
  return segredo ? `${id}.${assinaturaDe(id, segredo)}` : id;
}

/** Extrai o professor_id do cookie, ou null se a assinatura não bater. */
export function professorIdDoCookie(valor: string | undefined): string | null {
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

export async function professorIdAtual(): Promise<string | null> {
  const store = await cookies();
  return professorIdDoCookie(store.get(COOKIE_PROFESSOR)?.value);
}

const professorDemoExiste = (id: string) => PROFESSORES.some((p) => p.id === id);

/**
 * Professor da requisição para rotas de API: o do cookie; no modo demo, sem cookie válido,
 * o professor padrão (a página entra sozinha como ele, então o POST também precisa).
 */
export async function professorIdDaRequisicao(): Promise<string | null> {
  const id = await professorIdAtual();
  if (demoSemBanco()) return id && professorDemoExiste(id) ? id : PROFESSOR_PADRAO_DEMO;
  return id;
}

/** Devolve o professor logado ou manda para /professor/entrar. Só em Server Components. */
export async function exigirProfessorId(): Promise<string> {
  const id = await professorIdDaRequisicao();
  if (!id) redirect("/professor/entrar");
  return id;
}
