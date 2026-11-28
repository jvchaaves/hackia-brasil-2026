// V17 · Extrai as questões do material pelo adaptador de IA (Claude → OpenAI; Ollama não lê arquivo).

import { gerar, leAnexos } from "@/src/ia";
import { PEDIDO_EXTRACAO, SISTEMA_EXTRACAO } from "./prompt";
import { MaterialIA, normalizarMaterial, type Material, type TipoMaterial } from "./regras";

export { leAnexos };

export type ResultadoExtracao =
  | { ok: true; material: Material; provedor: string }
  | { ok: false; motivo: "ia_falhou" | "sem_questoes"; detalhe: string };

export async function extrairQuestoes(arquivo: { tipo: TipoMaterial; bytes: Uint8Array; nome?: string }): Promise<ResultadoExtracao> {
  let saida;
  try {
    saida = await gerar({
      sistema: SISTEMA_EXTRACAO,
      mensagens: [{ papel: "user", conteudo: PEDIDO_EXTRACAO }],
      anexos: [{ mime: arquivo.tipo, base64: Buffer.from(arquivo.bytes).toString("base64"), nome: arquivo.nome }],
      schema: MaterialIA,
      maxTokens: 16000,
    });
  } catch (e) {
    return { ok: false, motivo: "ia_falhou", detalhe: (e as Error)?.message ?? String(e) };
  }
  const material = normalizarMaterial(saida.objeto);
  if (!material) return { ok: false, motivo: "sem_questoes", detalhe: `${saida.provedor}: nenhuma questão lida` };
  return { ok: true, material, provedor: `${saida.provedor}/${saida.modelo}` };
}
