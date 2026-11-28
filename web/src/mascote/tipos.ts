// Contrato do mascote (D08): canal de dados da sala, tópico "mascote".
// Payload: { "estado": "falando" }. `tipo` e `v` são opcionais (tolerados).

export const ESTADOS = ["parado", "ouvindo", "pensando", "falando", "comemorando", "cuidado"] as const;
export type EstadoMascote = (typeof ESTADOS)[number];

export interface EventoMascote { v: 1; tipo: "estado"; estado: EstadoMascote }

export function validarEventoMascote(bruto: unknown): EventoMascote | null {
  let v = bruto;
  if (typeof v === "string") {
    try { v = JSON.parse(v); } catch { return null; }
  }
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  if ((o.tipo !== undefined && o.tipo !== "estado") || !ESTADOS.includes(o.estado as EstadoMascote)) return null;
  return { v: 1, tipo: "estado", estado: o.estado as EstadoMascote };
}

/**
 * Atributo `lk.agent.state` que o LiveKit Agents publica sozinho no participante do agente
 * (a confirmar na doc ao ligar a M3). Se funcionar, o João só precisa mandar `comemorando` e `cuidado`.
 */
export const DO_AGENTE_LIVEKIT: Record<string, EstadoMascote> = {
  initializing: "parado",
  idle: "parado",
  listening: "ouvindo",
  thinking: "pensando",
  speaking: "falando",
};
