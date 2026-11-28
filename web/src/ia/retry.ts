import { ErroIA } from "./tipos";

export const MAX_TENTATIVAS = 3;
const BASE_MS = 500;
const TETO_MS = 8000;

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Backoff exponencial com jitter total: espera aleatória em [0, min(teto, base * 2^n)). */
export function atraso(tentativa: number): number {
  return Math.random() * Math.min(TETO_MS, BASE_MS * 2 ** tentativa);
}

/**
 * Roda `fn` até MAX_TENTATIVAS vezes. Para cedo se o erro não for retentável
 * (ex.: chave inválida, 400). Esgotado, relança o último erro para o chamador
 * cair no próximo provedor.
 */
export async function comRetry<T>(rotulo: string, fn: () => Promise<T>): Promise<T> {
  let ultimo: unknown;
  for (let t = 0; t < MAX_TENTATIVAS; t++) {
    try {
      return await fn();
    } catch (e) {
      ultimo = e;
      const retentavel = !(e instanceof ErroIA) || e.retentavel;
      console.warn(`[ia] ${rotulo} tentativa ${t + 1}/${MAX_TENTATIVAS} falhou: ${(e as Error)?.message ?? e}`);
      if (!retentavel || t === MAX_TENTATIVAS - 1) break;
      await dormir(atraso(t));
    }
  }
  throw ultimo;
}

/** Retentável: rede, timeout, 408, 409, 429 e 5xx. */
export function statusRetentavel(status: number | undefined): boolean {
  if (status === undefined) return true;
  return status === 408 || status === 409 || status === 429 || status >= 500;
}
