import { statusRetentavel } from "./retry";
import { ErroIA, type Provedor } from "./tipos";

// Modelos locais da D02: qwen3:1.7b (padrão) ou gemma4:e2b.
const MODELO = process.env.OLLAMA_MODEL || "qwen3:1.7b";
const base = () => (process.env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/$/, "");

export const ollama: Provedor = {
  nome: "ollama",
  disponivel: () => true, // último recurso: sempre tenta

  async gerarTexto({ sistema, mensagens, jsonSchema, temperatura, maxTokens }) {
    let resp: Response;
    try {
      resp = await fetch(`${base()}/api/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: AbortSignal.timeout(180_000),
        body: JSON.stringify({
          model: MODELO,
          stream: false,
          think: false, // qwen3 pensa por padrão; aqui só queremos a resposta
          messages: [
            ...(sistema ? [{ role: "system", content: sistema }] : []),
            ...mensagens.map((m) => ({ role: m.papel, content: m.conteudo })),
          ],
          ...(jsonSchema ? { format: jsonSchema } : {}),
          options: {
            num_predict: maxTokens,
            ...(temperatura !== undefined ? { temperature: temperatura } : {}),
          },
        }),
      });
    } catch (e) {
      throw new ErroIA(`ollama rede: ${(e as Error).message}`, true, { cause: e });
    }

    if (!resp.ok) {
      const corpo = await resp.text().catch(() => "");
      throw new ErroIA(`ollama ${resp.status}: ${corpo.slice(0, 200)}`, statusRetentavel(resp.status));
    }
    const dados = (await resp.json()) as { message?: { content?: string }; model?: string; done_reason?: string };
    if (dados.done_reason === "length") throw new ErroIA("ollama: resposta cortada em max_tokens");
    return { texto: dados.message?.content ?? "", modelo: dados.model ?? MODELO };
  },
};
