import OpenAI from "openai";
import { statusRetentavel } from "./retry";
import { ErroIA, type Anexo, type Mensagem, type Provedor } from "./tipos";

const MODELO = process.env.OPENAI_MODEL || "gpt-5-mini";
// Modelos de raciocínio (gpt-5*, o*) só aceitam a temperatura padrão.
const aceitaTemperatura = !/^(gpt-5|o\d)/.test(MODELO);

let cliente: OpenAI | undefined;
function obterCliente(): OpenAI {
  cliente ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, maxRetries: 0, timeout: 120_000 });
  return cliente;
}

function parteDe(a: Anexo): OpenAI.Chat.ChatCompletionContentPart {
  const dados = `data:${a.mime};base64,${a.base64}`;
  return a.mime === "application/pdf"
    ? { type: "file", file: { filename: a.nome || "material.pdf", file_data: dados } }
    : { type: "image_url", image_url: { url: dados, detail: "high" } };
}

/** Sem anexos, idêntico ao de antes; com anexos, eles entram antes do texto da última mensagem do usuário. */
function montarMensagens(mensagens: Mensagem[], anexos: Anexo[] | undefined): OpenAI.Chat.ChatCompletionMessageParam[] {
  const ultimaUser = anexos?.length ? mensagens.map((m) => m.papel).lastIndexOf("user") : -1;
  return mensagens.map((m, i): OpenAI.Chat.ChatCompletionMessageParam =>
    i === ultimaUser
      ? { role: "user", content: [...anexos!.map(parteDe), { type: "text", text: m.conteudo }] }
      : { role: m.papel, content: m.conteudo },
  );
}

export const openai: Provedor = {
  nome: "openai",
  disponivel: () => Boolean(process.env.OPENAI_API_KEY),
  aceitaAnexos: true,

  async gerarTexto({ sistema, mensagens, anexos, jsonSchema, temperatura, maxTokens }) {
    let resp;
    try {
      resp = await obterCliente().chat.completions.create({
        model: MODELO,
        max_completion_tokens: maxTokens,
        ...(temperatura !== undefined && aceitaTemperatura ? { temperature: temperatura } : {}),
        messages: [
          ...(sistema ? [{ role: "system" as const, content: sistema }] : []),
          ...montarMensagens(mensagens, anexos),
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
