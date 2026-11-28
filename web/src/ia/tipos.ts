// Contrato interno do adaptador de IA. Quem precisa de IA importa só `gerar` de "@/src/ia".
import type { z } from "zod";

export type NomeProvedor = "anthropic" | "openai" | "ollama";

export interface Mensagem {
  papel: "user" | "assistant";
  conteudo: string;
}

/** Arquivo anexado (PDF ou imagem), em base64 sem o prefixo `data:`. */
export interface Anexo {
  mime: "application/pdf" | "image/png" | "image/jpeg" | "image/webp";
  base64: string;
  nome?: string;
}

export interface EntradaGerar<S extends z.ZodType | undefined = undefined> {
  /** Prompt de sistema. */
  sistema?: string;
  mensagens: Mensagem[];
  /** Vão junto da última mensagem do usuário. Só provedores com `aceitaAnexos` (Claude, OpenAI) são tentados. */
  anexos?: Anexo[];
  /** Schema zod da saída estruturada. Se vier, `objeto` sai validado; lixo conta como falha. */
  schema?: S;
  /** Ignorada no Claude Opus 5.5 (a API rejeita sampling); vale para OpenAI e Ollama. */
  temperatura?: number;
  esforco?: "low";
  /** Padrão: 16000. */
  maxTokens?: number;
}

export interface SaidaGerar<T = undefined> {
  texto: string;
  /** Presente (e validado) só quando `schema` foi passado. */
  objeto: T;
  provedor: NomeProvedor;
  modelo: string;
}

/** O que cada provedor implementa. Recebe o JSON Schema já convertido do zod. */
export interface Provedor {
  nome: NomeProvedor;
  disponivel(): boolean;
  /** Lê PDF e imagem anexados (`RequisicaoProvedor.anexos`). */
  aceitaAnexos?: boolean;
  gerarTexto(req: RequisicaoProvedor): Promise<{ texto: string; modelo: string }>;
}

export interface RequisicaoProvedor {
  sistema?: string;
  mensagens: Mensagem[];
  anexos?: Anexo[];
  jsonSchema?: Record<string, unknown>;
  temperatura?: number;
  esforco?: "low";
  maxTokens: number;
}

/** Erro de provedor. `retentavel = false` pula direto para o próximo provedor. */
export class ErroIA extends Error {
  constructor(
    message: string,
    public readonly retentavel: boolean = true,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ErroIA";
  }
}
