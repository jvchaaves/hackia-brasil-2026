import { z } from "zod";
import { normalizarExercicios } from "../components/aula/artefatos";

const planoSchema = z.object({ roteiro: z.array(z.unknown()) });
const blocoSchema = z.object({ checagem: z.object({ pergunta: z.string() }) });

export const intervaloRevisao = 48 * 60 * 60_000;
export const duracaoRevisao = 24 * 60 * 60_000;

export function perguntasDeRevisao(tema: string, plano: unknown, exercicios: unknown) {
  const roteiro = planoSchema.safeParse(plano).data?.roteiro ?? [];
  const checagens = roteiro.flatMap(bloco => {
    const resultado = blocoSchema.safeParse(bloco);
    return resultado.success ? [resultado.data.checagem.pergunta] : [];
  });
  const abertas = normalizarExercicios(exercicios)
    .filter(questao => questao.tipo === "aberta")
    .map(questao => questao.enunciado);
  const assunto = tema.replace(/\s+/g, " ").trim().slice(0, 120) || "o tema da aula";
  const candidatas = [
    ...checagens,
    ...abertas,
    `Como você explicaria com suas palavras o que aprendeu sobre ${assunto}?`,
    `Que exemplo ajuda a entender ${assunto} e por quê?`,
  ];
  const perguntas = new Map<string, string>();
  for (const candidata of candidatas) {
    const pergunta = candidata.replace(/\s+/g, " ").trim();
    const chave = pergunta.toLocaleLowerCase("pt-BR").replace(/[.!?]+$/, "");
    if (!chave || pergunta.length > 300 || perguntas.has(chave)) continue;
    perguntas.set(chave, pergunta);
    if (perguntas.size === 2) break;
  }
  return [...perguntas.values()];
}
