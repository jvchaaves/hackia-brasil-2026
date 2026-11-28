// Contrato do mascote (D08): canal de dados da sala, tópico "mascote". Dois eventos no mesmo tópico:
// - estado: { "estado": "falando" }. `tipo` ("estado") e `v` são opcionais (tolerados).
// - cenário: { "tipo": "cenario", "fundo": "lousa" }. `tipo` é obrigatório; troca o fundo atrás da coruja.

export const ESTADOS = ["parado", "ouvindo", "pensando", "falando", "comemorando", "cuidado"] as const;
export type EstadoMascote = (typeof ESTADOS)[number];

export interface EventoMascote { v: 1; tipo: "estado"; estado: EstadoMascote }

/** Fundos de escola atrás da coruja (desenhos em FundoSala.tsx). "nenhum" é o palco creme liso. */
export const FUNDOS = ["lousa", "quadro_branco", "projetor", "biblioteca", "nenhum"] as const;
export type Fundo = (typeof FUNDOS)[number];

export interface EventoCenario { v: 1; tipo: "cenario"; fundo: Fundo }

/** Valor da query `?fundo=`; qualquer coisa fora da lista cai em "nenhum" (o palco creme). */
export function lerFundo(valor: string | null | undefined): Fundo {
  return FUNDOS.find((f) => f === valor) ?? "nenhum";
}

function objeto(bruto: unknown): Record<string, unknown> | null {
  let v = bruto;
  if (typeof v === "string") {
    try { v = JSON.parse(v); } catch { return null; }
  }
  return typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

export function validarEventoMascote(bruto: unknown): EventoMascote | null {
  const o = objeto(bruto);
  if (!o) return null;
  if ((o.tipo !== undefined && o.tipo !== "estado") || !ESTADOS.includes(o.estado as EstadoMascote)) return null;
  return { v: 1, tipo: "estado", estado: o.estado as EstadoMascote };
}

export function validarEventoCenario(bruto: unknown): EventoCenario | null {
  const o = objeto(bruto);
  if (!o || o.tipo !== "cenario" || !FUNDOS.includes(o.fundo as Fundo)) return null;
  return { v: 1, tipo: "cenario", fundo: o.fundo as Fundo };
}

/** Crossfade do cenário: a camada que entra aparece por cima da que sai, em TRANSICAO_CENARIO_MS. */
export const TRANSICAO_CENARIO_MS = 600;

export interface CamadaCenario { fundo: Fundo; n: number }

/**
 * Lista de camadas depois de um pedido de cenário: no máximo duas (a que sai e a que entra).
 * O mesmo fundo de novo não muda nada; trocas seguidas descartam a mais antiga.
 */
export function trocarCenario(camadas: CamadaCenario[], fundo: Fundo): CamadaCenario[] {
  const atual = camadas[camadas.length - 1];
  if (!atual) return [{ fundo, n: 0 }];
  if (atual.fundo === fundo) return camadas;
  return [atual, { fundo, n: atual.n + 1 }];
}

export type AnimacaoCamada = "entra" | "sai" | null;

/**
 * Como cada parte de uma camada anima. A que entra aparece (0 → 1). Da que sai, a parte de trás fica opaca
 * embaixo da nova (o palco não aparece no meio da troca), salvo se a nova for "nenhum"; a da frente (as mesas,
 * na frente da coruja) some (1 → 0).
 */
export function animacaoDaCamada(
  camadas: CamadaCenario[],
  indice: number,
  parte: "atras" | "frente",
): AnimacaoCamada {
  if (camadas.length < 2) return null;
  if (indice === camadas.length - 1) return "entra";
  const entrando = camadas[camadas.length - 1].fundo;
  return parte === "frente" || entrando === "nenhum" ? "sai" : null;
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
