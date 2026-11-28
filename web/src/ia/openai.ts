import OpenAI from "openai";
import { statusRetentavel } from "./retry";
import { ErroIA, type Provedor } from "./tipos";

const MODELO = process.env.OPENAI_MODEL || "gpt-5-mini";
// Modelos de raciocínio (gpt-5*, o*) só aceitam a temperatura padrão.
const aceitaTemperatura = !/^(gpt-5|o\d)/.test(MODELO);

let cliente: OpenAI | undefined;
function obterCliente(): OpenAI {
  cliente ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0, timeout: 120_000 });
  return cliente;
}

export const openai: Provedor = {
  nome: "openai",
  disponivel: () => Boolean(process.env.OPENAI_API_KEY),

  async gerarTexto({ sistema, mensagens, jsonSchema, temperatura, maxTokens }) {
    let resp;
    try {
      resp = await obterCliente().chat.completions.create({
        model: MODELO,
        max_completion_tokens: maxTokens,
        ...(temperatura !== undefined && aceitaTemperatura ? { temperature: temperatura } : {}),
        messages: [
          ...(sistema ? [{ role: "system" as const, content: sistema }] : []),
          ...mensagens.map((m) => ({ role: m.papel, content: m.conteudo })),
        ],
        ...(jsonSchema
          ? {
              response_format: {
                type: "json_schema" as const,
                // strict: false porque o schema do zod nem sempre cumpre as regras do modo estrito;
                // a validação de verdade é feita no index.ts.
                json_schema: { name: "saida", schema: jsonSchema, strict: false },
              },
            }
          : {}),
      });
    } catch (e) {
      if (e instanceof OpenAI.APIError) {
        throw new ErroIA(`openai ${e.status ?? "rede"}: ${e.message}`, statusRetentavel(e.status), { cause: e });
      }
      throw e;
    }

    const escolha = resp.choices[0];
    if (escolha?.message.refusal) throw new ErroIA("openai: recusa do modelo", false);
    if (escolha?.finish_reason === "length") throw new ErroIA("openai: resposta cortada em max_tokens");
    return { texto: escolha?.message.content ?? "", modelo: resp.model };
  },
};
