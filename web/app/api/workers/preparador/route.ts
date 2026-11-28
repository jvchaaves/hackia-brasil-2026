// GET|POST /api/workers/preparador: processa a fila `aula.agendada` (T12, spec 03, D08).
// GET é o que o Vercel Cron chama (web/vercel.json, 1x/dia como backup: plano Hobby); POST serve para chamada manual.
// O disparo normal é inline (T30): `dispararFila` no after() da rota que publica o evento.
// Exige `authorization: Bearer $CRON_SECRET` (bypass só em NODE_ENV=development).
import { processarFilaPreparador } from "@/src/ia/preparador";
import { rotaWorker } from "@/src/ia/workers";

export const maxDuration = 300;

export async function GET(req: Request) {
  return rotaWorker(req, processarFilaPreparador, "aula.agendada");
}

export async function POST(req: Request) {
  return rotaWorker(req, processarFilaPreparador, "aula.agendada");
}
