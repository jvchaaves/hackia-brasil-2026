// Streaming de texto com o mesmo fallback do gerar() (T03): Claude → OpenAI → Ollama,
// AI_PROVIDER escolhe quem vai primeiro. Nenhum SDK de IA fora de src/ia/.
//
// Regra do retry no streaming: enquanto nenhum delta saiu, a falha conta como no
// gerar() (até 3 tentativas com backoff + jitter, depois o próximo provedor). Se a
// falha vem DEPOIS de já ter emitido texto, não dá para "desfalar": o erro sobe e
// quem consome decide (a rota da conversa fecha o stream com um aviso).
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import { ordemProvedores } from "./index";
import { atraso, MAX_TENTATIVAS, statusRetentavel } from "./retry";
import { ErroIA, type Mensagem, type NomeProvedor } from "./tipos";

export interface EntradaStream {
  sistema?: string;
  mensagens: Mensagem[];
  /** Padrão: 4000. */
  maxTokens?: number;
}

type FonteDeltas = (e: Required<Pick<EntradaStream, "maxTokens">> & EntradaStream) => AsyncGenerator<string>;

// Mesmos modelos dos provedores da T03.
const MODELO_CLAUDE = "claude-opus-5-5";
const MODELO_OPENAI = () => process.env.OPENAI_MODEL || "gpt-5-mini";
const MODELO_OLLAMA = () => process.env.OLLAMA_MODEL || "qwen3:1.7b";

let anthropic: Anthropic | undefined;
let openaiCli: OpenAI | undefined;

async function* deltasClaude({ sistema, mensagens, maxTokens }: Parameters<FonteDeltas>[0]) {
  anthropic ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 120_000 });
  try {
    const stream = anthropic.messages.stream({
      model: MODELO_CLAUDE,
      max_tokens: maxTokens,
      thinking: { type: "adaptive" },
      ...(sistema ? { system: sistema } : {}),
      messages: mensagens.map((m) => ({ role: m.papel, content: m.conteudo })),
    });
    for await (const ev of stream) {
      if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") yield ev.delta.text;
      if (ev.type === "message_delta" && ev.delta.stop_reason === "refusal") {
        throw new ErroIA("anthropic: recusa do modelo", false);
      }
    }
  } catch (e) {
    if (e instanceof Anthropic.APIError) {
      throw new ErroIA(`anthropic ${e.status ?? "rede"}: ${e.message}`, statusRetentavel(e.status), { cause: e });
    }
    throw e;
  }
}

async function* deltasOpenAI({ sistema, mensagens, maxTokens }: Parameters<FonteDeltas>[0]) {
  openaiCli ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0, timeout: 120_000 });
  try {
    const stream = await openaiCli.chat.completions.create({
      model: MODELO_OPENAI(),
      max_completion_tokens: maxTokens,
      stream: true,
      messages: [
        ...(sistema ? [{ role: "system" as const, content: sistema }] : []),
        ...mensagens.map((m) => ({ role: m.papel, content: m.conteudo })),
      ],
    });
    for await (const chunk of stream) {
      const d = chunk.choices[0]?.delta?.content;
      if (d) yield d;
    }
  } catch (e) {
    if (e instanceof OpenAI.APIError) {
      throw new ErroIA(`openai ${e.status ?? "rede"}: ${e.message}`, statusRetentavel(e.status), { cause: e });
    }
    throw e;
  }
}

async function* deltasOllama({ sistema, mensagens, maxTokens }: Parameters<FonteDeltas>[0]) {
  const base = (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/$/, "");
  let resp: Response;
  try {
    resp = await fetch(`${base}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(180_000),
      body: JSON.stringify({
        model: MODELO_OLLAMA(),
        stream: true,
        think: false,
        messages: [
          ...(sistema ? [{ role: "system", content: sistema }] : []),
          ...mensagens.map((m) => ({ role: m.papel, content: m.conteudo })),
        ],
        options: { num_predict: maxTokens },
      }),
    });
  } catch (e) {
    throw new ErroIA(`ollama rede: ${(e as Error).message}`, true, { cause: e });
  }
  if (!resp.ok || !resp.body) {
    const corpo = await resp.text().catch(() => "");
    throw new ErroIA(`ollama ${resp.status}: ${corpo.slice(0, 200)}`, statusRetentavel(resp.status));
  }
  // NDJSON: uma linha {message:{content}, done} por pedaço.
  const leitor = resp.body.pipeThrough(new TextDecoderStream()).getReader();
  let resto = "";
  for (;;) {
    const { value, done } = await leitor.read();
    if (done) break;
    resto += value;
    const linhas = resto.split("\n");
    resto = linhas.pop() ?? "";
    for (const l of linhas) {
      if (!l.trim()) continue;
      const j = JSON.parse(l) as { message?: { content?: string }; error?: string };
      if (j.error) throw new ErroIA(`ollama: ${j.error}`);
      if (j.message?.content) yield j.message.content;
    }
  }
}

const FONTES: Record<NomeProvedor, FonteDeltas> = {
  anthropic: deltasClaude,
  openai: deltasOpenAI,
  ollama: deltasOllama,
};

const dormir = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Iterador async de deltas de texto. Lança ErroIA se todos os provedores falharem
 * antes de emitir qualquer coisa, ou repassa o erro se a falha vier no meio do texto.
 */
export async function* gerarStream(entrada: EntradaStream): AsyncGenerator<string> {
  const e = { ...entrada, maxTokens: entrada.maxTokens ?? 4000 };
  const erros: string[] = [];

  for (const p of ordemProvedores()) {
    if (!p.disponivel()) {
      erros.push(`${p.nome}: sem chave`);
      continue;
    }
    for (let t = 0; t < MAX_TENTATIVAS; t++) {
      let emitiu = false;
      try {
        for await (const d of FONTES[p.nome](e)) {
          emitiu = true;
          yield d;
        }
        if (!emitiu) throw new ErroIA(`${p.nome}: resposta vazia`);
        return;
      } catch (err) {
        if (emitiu) throw err; // já falou: não dá para recomeçar em outro provedor
        const retentavel = !(err instanceof ErroIA) || err.retentavel;
        console.warn(`[ia] stream ${p.nome} tentativa ${t + 1}/${MAX_TENTATIVAS} falhou: ${(err as Error)?.message ?? err}`);
        if (!retentavel || t === MAX_TENTATIVAS - 1) {
          erros.push(`${p.nome}: ${(err as Error)?.message ?? err}`);
          break;
        }
        await dormir(atraso(t));
      }
    }
    console.warn(`[ia] stream ${p.nome} esgotado; tentando o próximo provedor`);
  }
  throw new ErroIA(`todos os provedores falharam -> ${erros.join(" | ")}`, false);
}
