import Anthropic from "@anthropic-ai/sdk";
import { statusRetentavel } from "./retry";
import { ErroIA, type Anexo, type Mensagem, type Provedor } from "./tipos";

const MODELO = "claude-opus-5-5";

let cliente: Anthropic | undefined;
function obterCliente(): Anthropic {
  // maxRetries 0: quem faz retry/fallback é o nosso retry.ts.
  cliente ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY, maxRetries: 0, timeout: 120_000 });
  return cliente;
}

function blocoDe(a: Anexo): Anthropic.ContentBlockParam {
  return a.mime === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: a.base64 } }
    : { type: "image", source: { type: "base64", media_type: a.mime, data: a.base64 } };
}

/** Sem anexos, idêntico ao de antes; com anexos, eles entram antes do texto da última mensagem do usuário. */
function montarMensagens(mensagens: Mensagem[], anexos: Anexo[] | undefined): Anthropic.MessageParam[] {
  const ultimaUser = anexos?.length ? mensagens.map((m) => m.papel).lastIndexOf("user") : -1;
  return mensagens.map((m, i) =>
    i === ultimaUser
      ? { role: m.papel, content: [...anexos!.map(blocoDe), { type: "text" as const, text: m.conteudo }] }
      : { role: m.papel, content: m.conteudo },
  );
}

export const claude: Provedor = {
  nome: "anthropic",
  disponivel: () => Boolean(process.env.ANTHROPIC_API_KEY),
  aceitaAnexos: true,

  async gerarTexto({ sistema, mensagens, anexos, jsonSchema, maxTokens, esforco }) {
    // Opus 5.5: sem temperature (400) e sem desligar thinking; usa adaptive.
    const pedir = (formato: Record<string, unknown> | undefined) =>
      obterCliente().messages.create({
        model: MODELO,
        max_tokens: maxTokens,
        thinking: { type: "adaptive" },
        ...(sistema ? { system: sistema } : {}),
        messages: montarMensagens(mensagens, anexos),
        ...(formato || esforco ? {
          output_config: {
            ...(formato ? { format: { type: "json_schema" as const, schema: formato } } : {}),
            ...(esforco ? { effort: esforco } : {}),
          },
        } : {}),
      });
    let resp;
    try {
      try {
        resp = await pedir(jsonSchema);
      } catch (e) {
        // Schema grande demais para a saída estruturada (400 "compiled grammar is too large", caso do
        // plano de aula): repete sem o formato. O prompt de sistema já leva o schema e o `gerar` valida
        // a resposta com zod; se vier fora do schema, o retry e o próximo provedor seguem valendo.
        if (!(jsonSchema && e instanceof Anthropic.APIError && e.status === 400 && /grammar/i.test(e.message))) throw e;
        console.warn("[ia] anthropic recusou o schema da saída estruturada (gramática grande demais); repetindo sem o formato");
        resp = await pedir(undefined);
      }
    } catch (e) {
      if (e instanceof Anthropic.APIError) {
        throw new ErroIA(`anthropic ${e.status ?? "rede"}: ${e.message}`, statusRetentavel(e.status), { cause: e });
      }
      throw e;
    }

    if (resp.stop_reason === "refusal") {
      // Recusa não melhora repetindo: pula para o próximo provedor.
      throw new ErroIA("anthropic: recusa do modelo", false);
    }
    if (resp.stop_reason === "max_tokens") {
      throw new ErroIA("anthropic: resposta cortada em max_tokens");
    }
    const texto = resp.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    return { texto, modelo: resp.model };
  },
};
