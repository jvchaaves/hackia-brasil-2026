// POST /api/redacao/correcao
// Body: {tema, texto?} ou {tema, imagem_base64?}. O aluno vem SÓ do cookie
// `aluno_id` (T25): sem sessão → 401; `aluno_id` no body é ignorado.
// Aceita também os nomes do contrato TutorIA: essay_theme, essay_text, image_base64.
// Resposta: CorrecaoRedacao + {id?, persistido} — a chamada ao TutorIA sai
// deste servidor, nunca do navegador (D04, spec 07).

import { NextRequest } from "next/server";
import { checarLimite } from "@/src/lib/ratelimit";
import { corrigirRedacao } from "@/src/redacao";
import { alunoDaSessao, salvarRedacao } from "@/src/redacao/supabase";

export const maxDuration = 180; // TutorIA pode demorar até 120 s

export async function POST(req: NextRequest) {
  const alunoId = await alunoDaSessao();
  if (!alunoId) {
    return Response.json({ erro: "entre com seu aluno para corrigir a redação" }, { status: 401 });
  }
  // T40 (QA F3): 15 correções por dia por aluno.
  const limitado = checarLimite("redacaoCorrecao", alunoId, req.headers);
  if (limitado) return limitado;

  let corpo: Record<string, unknown>;
  try {
    corpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ erro: "corpo não é JSON válido" }, { status: 400 });
  }

  const tema = String(corpo.tema ?? corpo.essay_theme ?? "").trim();
  const texto = corpo.texto ?? corpo.essay_text;
  const imagem = corpo.imagem_base64 ?? corpo.image_base64;

  if (!tema) {
    return Response.json({ erro: "tema é obrigatório" }, { status: 400 });
  }
  const textoOk = typeof texto === "string" && texto.trim().length > 0;
  const imagemOk = typeof imagem === "string" && imagem.length > 0;
  if (!textoOk && !imagemOk) {
    return Response.json(
      { erro: "envie o texto (texto) ou a foto (imagem_base64) da redação" },
      { status: 400 },
    );
  }

  try {
    // corrigirRedacao nunca lança por rede: esgotado o TutorIA, cai na Simulada.
    const correcao = await corrigirRedacao({
      tema,
      texto: textoOk ? (texto as string) : undefined,
      imagem_base64: imagemOk ? (imagem as string) : undefined,
    });
    const textoPersistido = correcao.ocr_text ?? (textoOk ? (texto as string) : "");
    const id = await salvarRedacao({
      alunoId,
      tema,
      texto: textoPersistido,
      correcao,
    });
    return Response.json({ ...correcao, id, persistido: id !== null });
  } catch (e) {
    console.error(`[redacao] correcao falhou: ${(e as Error)?.message ?? e}`);
    return Response.json(
      { erro: "não foi possível corrigir a redação agora" },
      { status: 502 },
    );
  }
}
