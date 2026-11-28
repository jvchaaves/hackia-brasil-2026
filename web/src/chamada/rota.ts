import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { ErroPresenca } from "./presenca";

const resumo = (valor: string) => createHash("sha256").update(valor).digest();

export function negarSemChave(request: Request) {
  const chave = process.env.CHAMADA_CHAVE;
  if (!chave) return null;
  const recebida = request.headers.get("x-chamada-chave") ?? "";
  if (timingSafeEqual(resumo(recebida), resumo(chave))) return null;
  return NextResponse.json({ ok: false, erro: "nao_autorizado" }, { status: 401 });
}

export function responderErro(rota: string, erro: unknown) {
  if (erro instanceof ErroPresenca) {
    console.warn(`[chamada/${rota}] ${erro.codigo}: ${erro.message}`);
    return NextResponse.json({ ok: false, erro: erro.codigo }, { status: erro.status });
  }
  console.error(`[chamada/${rota}] erro inesperado:`, erro instanceof Error ? erro.message : erro);
  return NextResponse.json({ ok: false, erro: "interno" }, { status: 500 });
}

export async function lerJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const corpo = await request.json();
    if (corpo && typeof corpo === "object" && !Array.isArray(corpo)) return corpo as Record<string, unknown>;
  } catch {}
  throw new ErroPresenca(400, "json_invalido");
}

export const texto = (valor: unknown) => (typeof valor === "string" ? valor.trim() : "");
