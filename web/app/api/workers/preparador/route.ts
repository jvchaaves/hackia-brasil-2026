// POST /api/workers/preparador — processa a fila `aula.agendada` (T12, spec 03, D08).
// Ponto de entrada para cron/webhook. Resposta: RespostaFila (ver src/ia/workers.ts).
import { processarFilaPreparador } from "@/src/ia/preparador";
import { responderFila } from "@/src/ia/workers";

export const maxDuration = 300;

export async function POST() {
  return responderFila(processarFilaPreparador, "aula.agendada");
}
