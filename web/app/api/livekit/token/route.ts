import { NextResponse } from "next/server";
import { AccessToken } from "livekit-server-sdk";
import {
  configLiveKit,
  identidadeDe,
  nomeDaSala,
  nomeDe,
  permissoesDe,
  validadeSegundos,
  validarPedidoToken,
} from "@/src/sala/regras";

// D08: POST /api/livekit/token {aula_id, papel} → {token, url}. Roda no Node (padrão com cacheComponents;
// o `runtime` não pode ser exportado aqui).
const semCache = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  const config = configLiveKit(process.env);
  if (!config.ok) {
    return NextResponse.json(
      {
        erro: "livekit_nao_configurado",
        mensagem: `A sala de voz não está configurada no servidor. Faltam: ${config.faltando.join(", ")}.`,
      },
      { status: 503, headers: semCache },
    );
  }

  let corpo: unknown;
  try {
    corpo = await request.json();
  } catch {
    return NextResponse.json(
      { erro: "corpo_invalido", mensagem: "Envie um JSON com aula_id e papel." },
      { status: 400, headers: semCache },
    );
  }

  const validado = validarPedidoToken(corpo);
  if (!validado.ok) {
    return NextResponse.json({ erro: validado.erro, mensagem: validado.mensagem }, { status: 400, headers: semCache });
  }
  const { aula_id, papel } = validado.pedido;

  try {
    const at = new AccessToken(config.apiKey, config.apiSecret, {
      identity: identidadeDe(papel, aula_id),
      name: nomeDe(papel),
      ttl: validadeSegundos(papel),
      attributes: { papel },
    });
    at.addGrant({ roomJoin: true, room: nomeDaSala(aula_id), ...permissoesDe(papel) });
    const token = await at.toJwt();
    return NextResponse.json({ token, url: config.url }, { headers: semCache });
  } catch {
    console.error("[livekit/token] falha ao assinar o token");
    return NextResponse.json(
      { erro: "token_falhou", mensagem: "Não foi possível gerar o acesso à sala." },
      { status: 500, headers: semCache },
    );
  }
}
