// GET|POST /api/workers/pos-aula: processa a fila `aula.concluida` (T13, spec 06, D08).
// GET é o que o Vercel Cron chama (web/vercel.json, 1x/dia como backup: plano Hobby); POST serve para chamada manual.
// O disparo normal é inline (T30): `dispararFila` no after() da rota que publica o evento.
// Exige `authorization: Bearer $CRON_SECRET` (bypass só em NODE_ENV=development).
import { processarFilaPosAula } from "@/src/ia/pos-aula";
import { rotaWorker } from "@/src/ia/workers";

export const maxDuration = 300;

export async function GET(req: Request) {
  return rotaWorker(req, processarFilaPosAula, "aula.concluida");
}

export async function POST(req: Request) {
  return rotaWorker(req, processarFilaPosAula, "aula.concluida");
}
