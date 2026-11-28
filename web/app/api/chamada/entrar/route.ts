import { NextResponse } from "next/server";
import { ESTADOS_FINAIS, ErroPresenca, presenca } from "@/src/chamada";
import { buscarAula, consentimentoValido, gravarBot, temBanco, type AulaChamada } from "@/src/chamada/banco";
import { lerJson, negarSemChave, responderErro, texto } from "@/src/chamada/rota";

async function noBanco<T>(fazer: () => Promise<T>): Promise<T> {
  try {
    return await fazer();
  } catch (erro) {
    throw new ErroPresenca(503, "banco", erro instanceof Error ? erro.message : String(erro));
  }
}

export async function POST(request: Request) {
  const negado = negarSemChave(request);
  if (negado) return negado;
  try {
    const corpo = await lerJson(request);
    const aulaId = texto(corpo.aula_id);
    const joinAt = texto(corpo.join_at) || undefined;
    const consulta = texto(corpo.consulta) || undefined;
    if (!aulaId) throw new ErroPresenca(400, "aula_id");
    if (joinAt && Number.isNaN(Date.parse(joinAt))) throw new ErroPresenca(400, "join_at");

    const aula: AulaChamada | null = await noBanco(() => buscarAula(aulaId));
    if (!aula) {
      console.warn(
        temBanco()
          ? `[chamada/entrar] aula ${aulaId} fora do banco: segue sem checar consentimento (demo)`
          : `[chamada/entrar] sem Supabase: modo demo, consentimento não checado (aula ${aulaId})`,
      );
    }
    const meetingUrl = texto(corpo.meeting_url) || aula?.link || "";
    if (!/^https:\/\/\S+$/.test(meetingUrl)) throw new ErroPresenca(400, "meeting_url");

    const chamada = presenca();
    if (aula) {
      if (!(await noBanco(() => consentimentoValido(aula.aluno_id)))) throw new ErroPresenca(403, "consentimento");
      if (aula.recall_bot_id) {
        const atual = await chamada.status(aula.recall_bot_id).catch(() => null);
        if (atual && !ESTADOS_FINAIS.includes(atual.status)) {
          return NextResponse.json(
            { ok: false, erro: "bot_existente", bot_id: atual.botId, status: atual.status },
            { status: 409 },
          );
        }
      }
    }

    const bot = await chamada.entrar({ aulaId, meetingUrl, joinAt, consulta });
    if (aula) {
      await gravarBot(aula.id, bot.botId).catch((erro) =>
        console.error(`[chamada/entrar] bot ${bot.botId} criado, mas não gravado na aula ${aula.id}:`, erro?.message),
      );
    }
    console.info(`[chamada/entrar] aula ${aulaId}: bot ${bot.botId} ${bot.status}${joinAt ? ` (join_at ${joinAt})` : ""}`);
    return NextResponse.json({ ok: true, bot_id: bot.botId, status: bot.status }, { status: 201 });
  } catch (erro) {
    return responderErro("entrar", erro);
  }
}
