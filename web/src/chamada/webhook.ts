import { createHmac, timingSafeEqual } from "node:crypto";

export const TOLERANCIA_S = 300;

export interface Cabecalhos {
  get(nome: string): string | null;
}

export type ResultadoAssinatura = { ok: true } | { ok: false; motivo: "segredo" | "cabecalhos" | "timestamp" | "assinatura" };

function chaveDoSegredo(segredo: string) {
  return segredo.startsWith("whsec_") ? Buffer.from(segredo.slice(6), "base64") : null;
}

export function assinar(segredo: string, id: string, timestamp: string, corpo: string) {
  const chave = chaveDoSegredo(segredo);
  if (!chave) throw new Error("segredo");
  return createHmac("sha256", chave).update(`${id}.${timestamp}.${corpo}`).digest("base64");
}

export function verificarAssinatura(entrada: {
  segredo: string;
  cabecalhos: Cabecalhos;
  corpo: string;
  agoraMs?: number;
}): ResultadoAssinatura {
  const { segredo, cabecalhos, corpo, agoraMs = Date.now() } = entrada;
  if (!chaveDoSegredo(segredo)) return { ok: false, motivo: "segredo" };
  const ler = (nome: string) => cabecalhos.get(`webhook-${nome}`) ?? cabecalhos.get(`svix-${nome}`);
  const id = ler("id");
  const timestamp = ler("timestamp");
  const assinaturas = ler("signature");
  if (!id || !timestamp || !assinaturas) return { ok: false, motivo: "cabecalhos" };
  const ts = Number(timestamp);
  if (!Number.isFinite(ts) || Math.abs(agoraMs / 1000 - ts) > TOLERANCIA_S) return { ok: false, motivo: "timestamp" };
  const esperada = Buffer.from(assinar(segredo, id, timestamp, corpo), "base64");
  for (const item of assinaturas.split(" ")) {
    const [versao, valor] = item.split(",");
    if (versao !== "v1" || !valor) continue;
    const recebida = Buffer.from(valor, "base64");
    if (recebida.length === esperada.length && timingSafeEqual(recebida, esperada)) return { ok: true };
  }
  return { ok: false, motivo: "assinatura" };
}

export interface EventoRecall {
  event: string;
  data?: {
    data?: { code?: string; sub_code?: string | null; updated_at?: string };
    bot?: { id?: string; metadata?: Record<string, string> };
  };
}

export type EstadoAula =
  | "solicitada"
  | "agendada"
  | "preparada"
  | "aguardando_aluno"
  | "em_andamento"
  | "interrompida"
  | "concluida"
  | "entregue"
  | "cancelada"
  | "ausente"
  | "falhou";

const ALVO: Record<string, EstadoAula> = {
  "bot.in_call_not_recording": "em_andamento",
  "bot.in_call_recording": "em_andamento",
  "bot.call_ended": "concluida",
  "bot.done": "concluida",
  "bot.fatal": "falhou",
};

export function estadoDoEvento(evento: string): EstadoAula | null {
  return ALVO[evento] ?? null;
}

// Espelho do mapa do gatilho `validar_estado_aula` (supabase/migrations/20261128125300_nucleo.sql).
const TRANSICOES: Partial<Record<EstadoAula, EstadoAula[]>> = {
  solicitada: ["agendada", "cancelada", "falhou"],
  agendada: ["preparada", "cancelada", "falhou"],
  preparada: ["aguardando_aluno", "cancelada", "falhou"],
  aguardando_aluno: ["em_andamento", "ausente", "falhou"],
  em_andamento: ["interrompida", "concluida", "falhou"],
  interrompida: ["em_andamento", "concluida", "falhou"],
  concluida: ["entregue"],
};

export function caminho(atual: EstadoAula, alvo: EstadoAula): EstadoAula[] | null {
  if (atual === alvo) return [];
  if (TRANSICOES[atual]?.includes(alvo)) return [alvo];
  if (atual === "preparada" && alvo === "em_andamento") return ["aguardando_aluno", "em_andamento"];
  return null;
}
