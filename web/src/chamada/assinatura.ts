import { createHmac, timingSafeEqual } from "node:crypto";

// Assinatura curta das páginas do bot (/tutor/<aula> e /quadro/<aula>), que o Recall abre sem cookie.
// t = <expira_em_segundos_unix>.<hmac base64url>, hmac = HMAC-SHA256(`${aula_id}.${papel}.${expira}`).
// O segredo é derivado da CHAMADA_CHAVE (a chave crua não assina outra coisa).

// `resumo` (D25): /aulas/<aula>/resumo-imagem aberto pelo worker do WhatsApp para a captura do cartão.
export type PapelPagina = "mascote" | "quadro" | "resumo";

/** Validade da assinatura: até join_at + 3 h, ou agora + 3 h se a aula não tiver join_at. */
export const VALIDADE_PAGINA_S = 3 * 60 * 60;
/** O worker assina na hora da captura: 30 min bastam e o link vazado morre logo. */
export const VALIDADE_RESUMO_S = 30 * 60;

const segredo = (chave: string) => createHmac("sha256", chave).update("pagina-sala").digest();

const hmac = (chave: string, aulaId: string, papel: string, expira: number) =>
  createHmac("sha256", segredo(chave)).update(`${aulaId}.${papel}.${expira}`).digest();

export function expiraDaPagina(joinAt: string | undefined, agoraMs = Date.now()): number {
  const base = joinAt && !Number.isNaN(Date.parse(joinAt)) ? Date.parse(joinAt) : agoraMs;
  return Math.floor(base / 1000) + VALIDADE_PAGINA_S;
}

export function assinarPagina(chave: string, aulaId: string, papel: PapelPagina, expira: number): string {
  return `${expira}.${hmac(chave, aulaId, papel, expira).toString("base64url")}`;
}

export type ResultadoPagina = { ok: true } | { ok: false; motivo: "formato" | "expirado" | "assinatura" };

export function verificarPagina(entrada: {
  chave: string;
  t: string;
  aulaId: string;
  papel: string;
  agoraMs?: number;
}): ResultadoPagina {
  const { chave, t, aulaId, papel, agoraMs = Date.now() } = entrada;
  const m = /^(\d{1,12})\.([A-Za-z0-9_-]{43})$/.exec(t);
  if (!m) return { ok: false, motivo: "formato" };
  const expira = Number(m[1]);
  const esperada = hmac(chave, aulaId, papel, expira);
  const recebida = Buffer.from(m[2], "base64url");
  if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) return { ok: false, motivo: "assinatura" };
  if (agoraMs / 1000 > expira) return { ok: false, motivo: "expirado" };
  return { ok: true };
}

/** Query pronta (`t=...`) para cada página do bot. */
export function consultasDasPaginas(chave: string, aulaId: string, joinAt?: string, agoraMs = Date.now()) {
  const expira = expiraDaPagina(joinAt, agoraMs);
  const q = (papel: PapelPagina) => `t=${encodeURIComponent(assinarPagina(chave, aulaId, papel, expira))}`;
  return { mascote: q("mascote"), quadro: q("quadro") };
}

/** `t` do cartão de resumo (papel `resumo`), válido por VALIDADE_RESUMO_S a partir de agora. */
export function assinarResumo(chave: string, aulaId: string, agoraMs = Date.now()): string {
  return assinarPagina(chave, aulaId, "resumo", Math.floor(agoraMs / 1000) + VALIDADE_RESUMO_S);
}
