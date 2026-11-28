// T39 · Código de acesso por turma (QA F2 / issue #6), sem migração de schema.
// codigo = 10 primeiros caracteres (base64url) de HMAC-SHA256(`professor:<turma_id>`, segredo).
// A coordenação manda ao professor o link `/professor?turma=<id>&c=<codigo>`. Quem só
// sabe o id da turma (que aparece na lista pública) não consegue registrar nem ver o painel.
import { createHmac, timingSafeEqual } from "node:crypto";
import { demoSemBanco } from "@/src/lib/demo";

const TAMANHO = 10;

/**
 * Mesma cadeia de segredos de src/lib/sessao.ts. Sem nenhum: no modo demo usa um segredo
 * fixo (a demo local não pode travar e não tem dado real); com banco, falha fechada (null).
 */
function segredo(): string | null {
  const s =
    process.env.SESSAO_SEGREDO ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.SUPABASE_SECRET_KEY ??
    process.env.CHAMADA_CHAVE;
  if (s) return s;
  return demoSemBanco() ? "tutor-demo-professor" : null;
}

/** Código da turma, ou null se não houver segredo configurado (produção mal configurada). */
export function codigoTurma(turmaId: string): string | null {
  const s = segredo();
  if (!s) return null;
  return createHmac("sha256", s).update(`professor:${turmaId}`).digest("base64url").slice(0, TAMANHO);
}

/** Compara em tempo constante. Código ausente, de outro tamanho ou sem segredo → false. */
export function codigoValido(turmaId: string, codigo: unknown): boolean {
  if (typeof codigo !== "string" || codigo.length !== TAMANHO) return false;
  const esperado = codigoTurma(turmaId);
  if (!esperado) return false;
  return timingSafeEqual(Buffer.from(codigo), Buffer.from(esperado));
}

/** Parte da query que todo link interno de uma turma carrega. */
export const queryTurma = (turmaId: string, codigo: string) =>
  `turma=${encodeURIComponent(turmaId)}&c=${encodeURIComponent(codigo)}`;
