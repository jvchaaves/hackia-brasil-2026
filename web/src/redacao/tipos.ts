// Contrato interno do corretor de redação (D04, spec 07).
// A API externa do TutorIA fica atrás desta interface; nada do código dele entra aqui.

export type NumeroCompetencia = "1" | "2" | "3" | "4" | "5";

export const COMPETENCIAS: NumeroCompetencia[] = ["1", "2", "3", "4", "5"];

/** Rótulos das cinco competências do ENEM, para a tela não depender do corretor. */
export const NOMES_COMPETENCIAS: Record<NumeroCompetencia, string> = {
  "1": "Domínio da escrita formal",
  "2": "Compreensão do tema e estrutura dissertativo-argumentativa",
  "3": "Seleção e articulação de argumentos",
  "4": "Coesão por mecanismos linguísticos",
  "5": "Proposta de intervenção",
};

export interface CompetenciaCorrecao {
  /** 0–200. */
  nota: number;
  comentario: string;
}

/** `simulada_fallback` = TutorIA falhou nas 3 tentativas e caiu na correção simulada. */
export type FonteCorrecao = "tutoria" | "simulada" | "simulada_fallback";

/** Tipo interno normalizado, qualquer que seja o formato bruto do TutorIA. */
export interface CorrecaoRedacao {
  competencias: Record<NumeroCompetencia, CompetenciaCorrecao>;
  /** 0–1000. */
  pontuacao_total: number;
  feedback_geral: string;
  /** Formato livre vindo do TutorIA; a tela mostra do jeito que vier. */
  referencial_teorico?: unknown;
  /** Texto lido por OCR, quando a entrada foi foto da redação. */
  ocr_text?: string;
  fonte: FonteCorrecao;
}

export interface EntradaCorrecao {
  tema: string;
  /** Redação digitada/colada. */
  texto?: string;
  /** Foto da redação em base64 (aceita data URL; o adaptador remove o prefixo). */
  imagem_base64?: string;
}

export interface EntradaOcr {
  tema: string;
  imagem_base64: string;
}

/** O que cada corretor implementa. */
export interface CorretorRedacao {
  nome: Exclude<FonteCorrecao, "simulada_fallback">;
  corrigir(entrada: EntradaCorrecao): Promise<CorrecaoRedacao>;
  /** OCR da foto sem corrigir (TutorIA: POST /redacao/extract-ocr). Opcional. */
  extrairOcr?(entrada: EntradaOcr): Promise<string>;
}

/** Erro do corretor. `retentavel = false` pula direto para o fallback. */
export class ErroRedacao extends Error {
  constructor(
    message: string,
    public readonly retentavel: boolean = true,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ErroRedacao";
  }
}
