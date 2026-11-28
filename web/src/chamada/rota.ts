import { NextResponse } from "next/server";
import { tipoDePresenca } from "./index";
import { ErroPresenca } from "./presenca";
import { acessoChamada } from "./protecao";

/** Falha fechada (issue #2): sem CHAMADA_CHAVE só abre em desenvolvimento com a presença simulada. */
export function negarSemChave(request: Request) {
  const decisao = acessoChamada({
    chave: process.env.CHAMADA_CHAVE,
    recebida: request.headers.get("x-chamada-chave"),
    producao: process.env.NODE_ENV === "production",
    presenca: tipoDePresenca(process.env),
  });
  if (decisao.ok) {
    if (decisao.aviso) console.warn(`[chamada] ${decisao.aviso}`);
    return null;
  }
  return NextResponse.json({ ok: false, erro: decisao.erro }, { status: decisao.status });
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
