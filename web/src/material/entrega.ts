// V17 · Entrega o material ao tutor pela sala do LiveKit, pelo servidor (RoomServiceClient.sendData),
// tópico `material`, entrega confiável. Sem LiveKit configurado ou sem a sala aberta: não é erro.

import { DataPacket_Kind, RoomServiceClient } from "livekit-server-sdk";
import { configLiveKit } from "@/src/sala/regras";
import { TOPICO_MATERIAL, type PacoteMaterial } from "./regras";

export type ResultadoEntrega =
  | { entregue: true; sala: string }
  | { entregue: false; motivo: "livekit_nao_configurado" | "sala_fechada" | "falhou" };

/** Tenta cada sala na ordem; para na primeira que existir. */
export async function entregarNaSala(salas: string[], pacotes: PacoteMaterial[]): Promise<ResultadoEntrega> {
  const config = configLiveKit(process.env);
  if (!config.ok) return { entregue: false, motivo: "livekit_nao_configurado" };

  const cliente = new RoomServiceClient(config.url, config.apiKey, config.apiSecret);
  let abertas: string[];
  try {
    abertas = (await cliente.listRooms(salas)).map((s) => s.name);
  } catch (e) {
    console.warn(`[material] listRooms falhou: ${(e as Error)?.message ?? e}`);
    return { entregue: false, motivo: "falhou" };
  }
  const sala = salas.find((s) => abertas.includes(s));
  if (!sala) return { entregue: false, motivo: "sala_fechada" };

  const enc = new TextEncoder();
  try {
    for (const p of pacotes) {
      await cliente.sendData(sala, enc.encode(JSON.stringify(p)), DataPacket_Kind.RELIABLE, { topic: TOPICO_MATERIAL });
    }
    return { entregue: true, sala };
  } catch (e) {
    console.warn(`[material] sendData em ${sala} falhou: ${(e as Error)?.message ?? e}`);
    return { entregue: false, motivo: "falhou" };
  }
}
