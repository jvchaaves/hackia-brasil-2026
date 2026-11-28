// Ponto único de IA de texto do projeto. Nenhum SDK de IA fora de src/ia/.
import { z } from "zod";
import { claude } from "./claude";
import { ollama } from "./ollama";
import { openai } from "./openai";
import { comRetry } from "./retry";
import { ErroIA, type EntradaGerar, type NomeProvedor, type Provedor, type SaidaGerar } from "./tipos";

export * from "./tipos";

const ORDEM_PADRAO: Provedor[] = [claude, openai, ollama];

/** AI_PROVIDER escolhe quem vai primeiro; os demais seguem na ordem Claude → OpenAI → Ollama. */
export function ordemProvedores(preferido = process.env.AI_PROVIDER): Provedor[] {
  const nome = preferido?.trim().toLowerCase() as NomeProvedor | undefined;
  const primeiro = ORDEM_PADRAO.find((p) => p.nome === nome);
  if (preferido && !primeiro) console.warn(`[ia] AI_PROVIDER="${preferido}" desconhecido; usando ordem padrão`);
  return primeiro ? [primeiro, ...ORDEM_PADRAO.filter((p) => p !== primeiro)] : ORDEM_PADRAO;
}

/** Há algum provedor com chave que lê PDF/imagem anexados? (Ollama não lê.) */
export function leAnexos(): boolean {
  return ordemProvedores().some((p) => p.aceitaAnexos && p.disponivel());
}

/** Aceita JSON puro, em bloco ```json``` ou cercado de texto. */
function extrairJson(texto: string): unknown {
  const limpo = texto.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(limpo);
  } catch {
    const ini = limpo.search(/[[{]/);
    const fim = Math.max(limpo.lastIndexOf("}"), limpo.lastIndexOf("]"));
    if (ini >= 0 && fim > ini) return JSON.parse(limpo.slice(ini, fim + 1));
    throw new ErroIA("saída não é JSON");
  }
}

export async function gerar<S extends z.ZodType>(
  entrada: EntradaGerar<S> & { schema: S },
): Promise<SaidaGerar<z.infer<S>>>;
export async function gerar(entrada: EntradaGerar): Promise<SaidaGerar<undefined>>;
export async function gerar(entrada: EntradaGerar<z.ZodType | undefined>): Promise<SaidaGerar<unknown>> {
  const { schema, sistema, mensagens, anexos, temperatura, esforco, maxTokens = 16000 } = entrada;
  const comAnexo = Boolean(anexos?.length);
  const jsonSchema = schema ? (z.toJSONSchema(schema, { target: "draft-7" }) as Record<string, unknown>) : undefined;
  // Reforço para provedores que não garantem o formato (Ollama pequeno, OpenAI não estrito).
  const sistemaFinal = schema
    ? `${sistema ?? ""}\n\nResponda APENAS com um JSON válido que siga este JSON Schema:\n${JSON.stringify(jsonSchema)}`.trim()
    : sistema;

  const erros: string[] = [];
  for (const p of ordemProvedores()) {
    if (!p.disponivel()) {
      erros.push(`${p.nome}: sem chave`);
      continue;
    }
    if (comAnexo && !p.aceitaAnexos) {
      erros.push(`${p.nome}: não lê anexos`);
      continue;
    }
    try {
      return await comRetry(p.nome, async () => {
        const { texto, modelo } = await p.gerarTexto({
          sistema: sistemaFinal,
          mensagens,
          ...(comAnexo ? { anexos } : {}),
          jsonSchema,
          temperatura,
          esforco,
          maxTokens,
        });
        if (!schema) return { texto, objeto: undefined, provedor: p.nome, modelo };
        const validado = schema.safeParse(extrairJson(texto));
        if (!validado.success) throw new ErroIA(`saída fora do schema: ${validado.error.message.slice(0, 300)}`);
        return { texto, objeto: validado.data, provedor: p.nome, modelo };
      });
    } catch (e) {
      erros.push(`${p.nome}: ${(e as Error)?.message ?? e}`);
      console.warn(`[ia] ${p.nome} esgotado; tentando o próximo provedor`);
    }
  }
  throw new ErroIA(`todos os provedores falharam -> ${erros.join(" | ")}`, false);
}
