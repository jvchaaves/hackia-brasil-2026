import { NextResponse, type NextRequest } from "next/server";
import { ErroPresenca, presenca } from "@/src/chamada";
import { negarSemChave, responderErro } from "@/src/chamada/rota";

export async function GET(request: NextRequest) {
  const negado = negarSemChave(request);
  if (negado) return negado;
  try {
    const botId = request.nextUrl.searchParams.get("bot_id")?.trim();
    if (!botId) throw new ErroPresenca(400, "bot_id");
    const bot = await presenca().status(botId);
    return NextResponse.json({ ok: true, bot_id: bot.botId, status: bot.status, codigo: bot.codigo ?? null });
  } catch (erro) {
    return responderErro("status", erro);
  }
}
