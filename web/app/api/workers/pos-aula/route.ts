// GET|POST /api/workers/pos-aula: processa a fila `aula.concluida` (T13, spec 06, D08).
// GET é o que o Vercel Cron chama (web/vercel.json, a cada minuto); POST serve para chamada manual.
// Exige `authorization: Bearer $CRON_SECRET` (bypass em NODE_ENV=development ou DEMO_SEM_BANCO=1).
import { processarFilaPosAula } from "@/src/ia/pos-aula";
import { rotaWorker } from "@/src/ia/workers";

export const maxDuration = 300;

export async function GET(req: Request) {
  return rotaWorker(req, processarFilaPosAula, "aula.concluida");
}

export async function POST(req: Request) {
  return rotaWorker(req, processarFilaPosAula, "aula.concluida");
}
