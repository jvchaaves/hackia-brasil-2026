// GET|POST /api/workers/pos-aula: processa a fila `aula.concluida` (T13, spec 06, D08).
// GET é o que o Vercel Cron chama (web/vercel.json, 1x/dia como backup: plano Hobby); POST serve para chamada manual.
// O agente solicita execução assíncrona depois de finalizar a transcrição (D21).
// Exige `authorization: Bearer $CRON_SECRET` (bypass só em NODE_ENV=development).
import { after } from "next/server";
import { processarFilaPosAula } from "@/src/ia/pos-aula";
import { autorizado, dispararFila, rotaWorker } from "@/src/ia/workers";

export const maxDuration = 300;

export async function GET(req: Request) {
  return rotaWorker(req, processarFilaPosAula, "aula.concluida");
}

export async function POST(req: Request) {
  if (req.headers.get("prefer") === "respond-async") {
    if (!autorizado(req)) return Response.json({ ok: false, erro: "não autorizado" }, { status: 401 });
    after(() => dispararFila("aula.concluida", processarFilaPosAula));
    return Response.json({ ok: true }, { status: 202 });
  }
  return rotaWorker(req, processarFilaPosAula, "aula.concluida");
}
