import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { z } from "zod";
import { processarFilaPreparador } from "@/src/ia/preparador";
import { dispararFila } from "@/src/ia/workers";
import { buscarEnvios, confirmarEnvio } from "@/src/whatsapp/envios";
import { tratarMensagem } from "@/src/whatsapp/triagem";

export const maxDuration = 300;

const entrada = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("mensagem"), telefone: z.string().regex(/^\+[1-9][0-9]{7,14}$/), texto: z.string().trim().min(1).max(1500) }),
  z.object({ tipo: z.literal("buscar") }),
  z.object({ tipo: z.literal("enviado"), chave: z.string().min(1).max(250) }),
]);

export async function POST(request: Request) {
  const token = process.env.WHATSAPP_WORKER_TOKEN;
  if (!token) return Response.json({ erro: "whatsapp_indisponivel" }, { status: 503 });
  const esperado = Buffer.from(`Bearer ${token}`);
  const recebido = Buffer.from(request.headers.get("authorization") ?? "");
  if (recebido.length !== esperado.length || !timingSafeEqual(esperado, recebido)) {
    return Response.json({ erro: "nao_autorizado" }, { status: 401 });
  }
  const comando = entrada.safeParse(await request.json().catch(() => null));
  if (!comando.success) return Response.json({ erro: "dados" }, { status: 400 });
  try {
    const dados = comando.data;
    if (dados.tipo === "mensagem") {
      const resposta = await tratarMensagem(dados.telefone, dados.texto, () => {
        after(() => dispararFila("aula.agendada", processarFilaPreparador));
      });
      return Response.json({ resposta });
    }
    if (dados.tipo === "buscar") return Response.json({ envios: await buscarEnvios() });
    await confirmarEnvio(dados.chave);
    return Response.json({ ok: true });
  } catch {
    console.error("[whatsapp] falha ao processar comando", comando.data.tipo);
    return Response.json({ erro: "whatsapp_indisponivel" }, { status: 503 });
  }
}
