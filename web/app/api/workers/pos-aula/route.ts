// POST /api/workers/pos-aula — processa a fila `aula.concluida` (T13, spec 06, D08).
// Ponto de entrada para cron/webhook. Resposta: RespostaFila (ver src/ia/workers.ts).
import { processarFilaPosAula } from "@/src/ia/pos-aula";
import { responderFila } from "@/src/ia/workers";

export const maxDuration = 300;

export async function POST() {
  return responderFila(processarFilaPosAula, "aula.concluida");
}
