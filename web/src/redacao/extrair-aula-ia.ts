// V19 · Transcritor da redação (foto ou PDF) para o aluno conferir. Só servidor.
// Usa o adaptador de IA (`gerar` com `anexos`): Claude → OpenAI na ordem de
// AI_PROVIDER, com o retry e o fallback de src/ia. Ollama não lê anexo e fica de fora.
// Privacidade: o arquivo vai só para o provedor de IA declarado (D02); nada do
// texto do aluno entra em log, e nada é guardado aqui. TutorIA fica de fora.

import { z } from "zod";
import { gerar, leAnexos } from "@/src/ia";
import {
  PEDIDO_TRANSCRICAO,
  SISTEMA_TRANSCRICAO,
  SemProvedorExtracao,
  validarTranscricao,
  type Transcritor,
} from "./extrair-aula";

const SaidaTranscricao = z.object({
  legivel: z.boolean(),
  titulo: z.string(),
  paragrafos: z.array(z.string()),
  ilegiveis: z.number().int(),
});

export const transcreverRedacao: Transcritor = async (arquivo) => {
  if (!leAnexos()) throw new SemProvedorExtracao();
  let saida;
  try {
    saida = await gerar({
      sistema: SISTEMA_TRANSCRICAO,
      mensagens: [{ papel: "user", conteudo: PEDIDO_TRANSCRICAO }],
      anexos: [{ mime: arquivo.midia, base64: arquivo.base64, nome: arquivo.tipo === "pdf" ? "redacao.pdf" : undefined }],
      schema: SaidaTranscricao,
      esforco: "low",
      maxTokens: 8000,
    });
  } catch (e) {
    // Só o tipo do arquivo no log: nunca o texto do aluno nem o corpo da resposta.
    console.warn(`[redacao-extracao] leitura de ${arquivo.tipo} falhou em todos os provedores`);
    throw e;
  }
  if (saida.provedor === "ollama") throw new Error("provedor sem leitura de anexo"); // defensivo: gerar() já pula
  return { transcricao: validarTranscricao(saida.objeto), fonte: saida.provedor };
};
