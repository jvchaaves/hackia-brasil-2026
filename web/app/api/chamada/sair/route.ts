import { NextResponse } from "next/server";
import { ErroPresenca, presenca } from "@/src/chamada";
import { buscarAula, buscarAulaPorBot, temBanco } from "@/src/chamada/banco";
import { lerJson, negarSemChave, responderErro, texto } from "@/src/chamada/rota";

export async function POST(request: Request) {
  const negado = negarSemChave(request);
  if (negado) return negado;
  try {
    const corpo = await lerJson(request);
    let botId = texto(corpo.bot_id);
    const aulaId = texto(corpo.aula_id);
    if (botId) {
      // Com banco, só derruba bot de aula conhecida (aulas.recall_bot_id). Sem banco, segue (demo).
      if (temBanco() && !(await buscarAulaPorBot(botId))) throw new ErroPresenca(404, "bot_desconhecido");
    } else if (aulaId) {
      botId = (await buscarAula(aulaId))?.recall_bot_id ?? "";
    }
    if (!botId) throw new ErroPresenca(aulaId ? 404 : 400, aulaId ? "aula_sem_bot" : "bot_id");
    const bot = await presenca().sair(botId);
    console.info(`[chamada/sair] bot ${bot.botId} ${bot.status}`);
    return NextResponse.json({ ok: true, bot_id: bot.botId, status: bot.status });
  } catch (erro) {
    return responderErro("sair", erro);
  }
}
