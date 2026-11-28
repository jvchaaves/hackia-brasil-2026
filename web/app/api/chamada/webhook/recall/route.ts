import { after, NextResponse } from "next/server";
import { processarEvento } from "@/src/chamada/banco";
import { estadoDoEvento, verificarAssinatura, type EventoRecall } from "@/src/chamada/webhook";
import { processarFilaPosAula } from "@/src/ia/pos-aula";
import { dispararFila } from "@/src/ia/workers";

// O pós-aula roda no after() deste webhook (T30).
export const maxDuration = 300;

export async function POST(request: Request) {
  const corpo = await request.text();
  const segredo = process.env.RECALL_WEBHOOK_SECRET;
  if (segredo) {
    const verificacao = verificarAssinatura({ segredo, cabecalhos: request.headers, corpo });
    if (!verificacao.ok) {
      console.warn(`[chamada/webhook] assinatura recusada: ${verificacao.motivo}`);
      return NextResponse.json({ ok: false, erro: "assinatura" }, { status: 401 });
    }
  } else if (process.env.NODE_ENV === "production") {
    console.error("[chamada/webhook] falta RECALL_WEBHOOK_SECRET em produção: recusando");
    return NextResponse.json({ ok: false, erro: "sem_segredo" }, { status: 503 });
  } else {
    console.warn("[chamada/webhook] sem RECALL_WEBHOOK_SECRET: aceitando sem verificar (fora de produção)");
  }

  let evento: EventoRecall;
  try {
    evento = JSON.parse(corpo) as EventoRecall;
  } catch {
    return NextResponse.json({ ok: false, erro: "json_invalido" }, { status: 400 });
  }
  if (typeof evento?.event !== "string") return NextResponse.json({ ok: false, erro: "evento" }, { status: 400 });

  console.info(`[chamada/webhook] ${evento.event} bot ${evento.data?.bot?.id ?? "?"}`);
  try {
    await processarEvento(evento);
  } catch (erro) {
    console.error(`[chamada/webhook] ${evento.event} falhou ao processar:`, erro instanceof Error ? erro.message : erro);
    return NextResponse.json({ ok: false, erro: "processamento" }, { status: 503 });
  }

  // A transição já publicou aula.concluida. A geração dos materiais segue em segundo plano.
  if (estadoDoEvento(evento.event) === "concluida") {
    after(() => dispararFila("aula.concluida", processarFilaPosAula));
  }
  return NextResponse.json({ ok: true });
}
