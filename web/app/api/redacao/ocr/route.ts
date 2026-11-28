// POST /api/redacao/ocr
// Body: {tema, imagem_base64} -> {ocr_text, fonte}
// Mostra ao aluno o texto lido da foto antes de corrigir (TutorIA extract-ocr).
// T29 (pentest #4): exige o cookie `aluno_id`; sem ele → 401 e a foto não sai do servidor.

import { NextRequest } from "next/server";
import { alunoDemoExiste, demoSemBanco } from "@/src/lib/demo";
import { checarLimite } from "@/src/lib/ratelimit";
import { alunoIdAtual } from "@/src/lib/sessao";
import { extrairOcrRedacao } from "@/src/redacao";

/** Só o cookie vale (sem o auto-login das telas demo). No modo demo, o cookie precisa ser de um aluno demo. */
async function alunoDoCookie(): Promise<string | null> {
  const id = await alunoIdAtual();
  if (!id) return null;
  return demoSemBanco() && !alunoDemoExiste(id) ? null : id;
}

export const maxDuration = 180;

export async function POST(req: NextRequest) {
  const alunoId = await alunoDoCookie();
  if (!alunoId) {
    return Response.json({ erro: "entre com seu aluno para ler a foto da redação" }, { status: 401 });
  }
  // T40 (QA F3): 15 leituras de foto por dia por aluno.
  const limitado = checarLimite("redacaoOcr", alunoId, req.headers);
  if (limitado) return limitado;

  let corpo: Record<string, unknown>;
  try {
    corpo = (await req.json()) as Record<string, unknown>;
  } catch {
    return Response.json({ erro: "corpo não é JSON válido" }, { status: 400 });
  }

  const tema = String(corpo.tema ?? corpo.essay_theme ?? "").trim();
  const imagem = corpo.imagem_base64 ?? corpo.image_base64;

  if (!tema) {
    return Response.json({ erro: "tema é obrigatório" }, { status: 400 });
  }
  if (typeof imagem !== "string" || !imagem) {
    return Response.json(
      { erro: "imagem_base64 é obrigatória" },
      { status: 400 },
    );
  }

  try {
    const { ocr_text, fonte } = await extrairOcrRedacao({
      tema,
      imagem_base64: imagem,
    });
    return Response.json({ ocr_text, fonte });
  } catch (e) {
    console.error(`[redacao] ocr falhou: ${(e as Error)?.message ?? e}`);
    return Response.json(
      { erro: "não foi possível ler o texto da foto agora" },
      { status: 502 },
    );
  }
}
