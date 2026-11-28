// Ponto único do corretor de redação. Rotas e telas importam daqui.
// Escolha da implementação: CORRETOR_REDACAO=tutoria|simulada (padrão: simulada).
// TutorIA falhou nas 3 tentativas -> Simulada com fonte "simulada_fallback",
// para a demo nunca parar por causa de rede externa (D04, spec 07).

import { simulada } from "./simulada";
import { tutoria } from "./tutoria";
import {
  ErroRedacao,
  type CorrecaoRedacao,
  type CorretorRedacao,
  type EntradaCorrecao,
  type EntradaOcr,
  type FonteCorrecao,
} from "./tipos";

export * from "./tipos";

export function corretorRedacao(): CorretorRedacao {
  const escolha = (process.env.CORRETOR_REDACAO || "simulada").trim().toLowerCase();
  if (escolha === "tutoria") return tutoria;
  if (escolha === "simulada") return simulada;
  console.warn(
    `[redacao] CORRETOR_REDACAO="${escolha}" desconhecido; usando simulada`,
  );
  return simulada;
}

const MAX_TENTATIVAS = 3;
const BASE_MS = 500;
const TETO_MS = 8000;

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Espera aleatória em [0, min(teto, base * 2^tentativa)): backoff com jitter. */
function atraso(tentativa: number): number {
  return Math.random() * Math.min(TETO_MS, BASE_MS * 2 ** tentativa);
}

async function comRetry<T>(fn: () => Promise<T>): Promise<T> {
  let ultimo: unknown;
  for (let t = 0; t < MAX_TENTATIVAS; t++) {
    try {
      return await fn();
    } catch (e) {
      ultimo = e;
      const retentavel = !(e instanceof ErroRedacao) || e.retentavel;
      console.warn(
        `[redacao] TutorIA tentativa ${t + 1}/${MAX_TENTATIVAS} falhou: ${(e as Error)?.message ?? e}`,
      );
      if (!retentavel || t === MAX_TENTATIVAS - 1) break;
      await dormir(atraso(t));
    }
  }
  throw ultimo;
}

/**
 * Corrige a redação pelo corretor escolhido. Com TutorIA: até 3 tentativas com
 * backoff; esgotado, devolve a Simulada com fonte "simulada_fallback".
 */
export async function corrigirRedacao(
  entrada: EntradaCorrecao,
): Promise<CorrecaoRedacao> {
  const corretor = corretorRedacao();
  if (corretor.nome === "simulada") return corretor.corrigir(entrada);

  try {
    return await comRetry(() => corretor.corrigir(entrada));
  } catch (e) {
    console.warn(
      `[redacao] TutorIA esgotado; caindo na correção simulada: ${(e as Error)?.message ?? e}`,
    );
    const fallback = await simulada.corrigir(entrada);
    return { ...fallback, fonte: "simulada_fallback" };
  }
}

/** OCR da foto sem corrigir; mesmo desenho de retry + fallback da correção. */
export async function extrairOcrRedacao(
  entrada: EntradaOcr,
): Promise<{ ocr_text: string; fonte: FonteCorrecao }> {
  const corretor = corretorRedacao();
  if (corretor.nome === "simulada" || !corretor.extrairOcr) {
    const ocr = simulada.extrairOcr ? await simulada.extrairOcr(entrada) : "";
    return { ocr_text: ocr, fonte: corretor.nome === "simulada" ? "simulada" : "simulada_fallback" };
  }
  try {
    const ocr = await comRetry(() => corretor.extrairOcr!(entrada));
    return { ocr_text: ocr, fonte: "tutoria" };
  } catch (e) {
    console.warn(
      `[redacao] TutorIA extract-ocr esgotado; usando OCR simulado: ${(e as Error)?.message ?? e}`,
    );
    const ocr = simulada.extrairOcr ? await simulada.extrairOcr(entrada) : "";
    return { ocr_text: ocr, fonte: "simulada_fallback" };
  }
}
