// GET|POST /api/workers/preparador: processa a fila `aula.agendada` (T12, spec 03, D08).
// GET é o que o Vercel Cron chama (web/vercel.json, a cada minuto); POST serve para chamada manual.
// Exige `authorization: Bearer $CRON_SECRET` (bypass em NODE_ENV=development ou DEMO_SEM_BANCO=1).
import { processarFilaPreparador } from "@/src/ia/preparador";
import { rotaWorker } from "@/src/ia/workers";

export const maxDuration = 300;

export async function GET(req: Request) {
  return rotaWorker(req, processarFilaPreparador, "aula.agendada");
}

export async function POST(req: Request) {
  return rotaWorker(req, processarFilaPreparador, "aula.agendada");
}
