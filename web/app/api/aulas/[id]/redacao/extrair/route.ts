// V19 · POST /api/aulas/<id>/redacao/extrair  (multipart/form-data, campo `arquivo`)
// → 200 {texto, paragrafos, tipo: texto|imagem|pdf, fonte: arquivo_texto|anthropic|openai, ilegiveis}
// → 4xx/5xx {erro, mensagem}
// Só lê: devolve o texto para o aluno conferir e editar na página. Quem corrige e
// avisa a sala é o POST /api/aulas/<id>/redacao {tema, texto} (contrato V19).
// Ordem: cookie do aluno → aula dele → corpo até 3 MB → bytes válidos → só então a IA.
// Como em /api/redacao/ocr (T29), vale só o cookie: sem ele, nada sai do servidor.

import type { NextRequest } from "next/server";
import { buscarAula } from "@/src/components/aula/dados";
import { alunoDemoExiste, demoSemBanco } from "@/src/lib/demo";
import { alunoIdAtual } from "@/src/lib/sessao";
import {
  FOLGA_MULTIPART,
  MAX_BYTES_REDACAO,
  extrairRedacaoDaAula,
  type ArquivoLido,
} from "@/src/redacao/extrair-aula";
import { transcreverRedacao } from "@/src/redacao/extrair-aula-ia";

export const maxDuration = 180;

async function alunoDoCookie(): Promise<string | null> {
  const id = await alunoIdAtual();
  if (!id) return null;
  return demoSemBanco() && !alunoDemoExiste(id) ? null : id;
}

/** Lê o corpo sem passar do teto: confia no content-length só para recusar cedo e conta os bytes do stream. */
async function lerCorpoLimitado(req: NextRequest, teto: number): Promise<Uint8Array | "grande" | "invalido"> {
  const declarado = Number(req.headers.get("content-length") ?? "");
  if (Number.isFinite(declarado) && declarado > teto) return "grande";
  if (!req.body) return "invalido";
  const leitor = req.body.getReader();
  const partes: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await leitor.read();
      if (done) break;
      total += value.byteLength;
      if (total > teto) {
        await leitor.cancel().catch(() => {});
        return "grande";
      }
      partes.push(value);
    }
  } catch {
    return "invalido";
  }
  const corpo = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) {
    corpo.set(p, pos);
    pos += p.byteLength;
  }
  return corpo;
}

async function lerArquivo(req: NextRequest): Promise<ArquivoLido> {
  const tipo = req.headers.get("content-type") ?? "";
  if (!tipo.toLowerCase().startsWith("multipart/form-data")) return { ok: false, erro: "corpo_invalido" };
  const corpo = await lerCorpoLimitado(req, MAX_BYTES_REDACAO + FOLGA_MULTIPART);
  if (corpo === "grande") return { ok: false, erro: "arquivo_grande" };
  if (corpo === "invalido") return { ok: false, erro: "corpo_invalido" };
  let form: FormData;
  try {
    form = await new Response(corpo as BodyInit, { headers: { "content-type": tipo } }).formData();
  } catch {
    return { ok: false, erro: "corpo_invalido" };
  }
  const arquivo = form.get("arquivo");
  if (!arquivo || typeof arquivo === "string") return { ok: false, erro: "arquivo_ausente" };
  if (arquivo.size > MAX_BYTES_REDACAO) return { ok: false, erro: "arquivo_grande" };
  return { ok: true, bytes: new Uint8Array(await arquivo.arrayBuffer()), nome: arquivo.name, mime: arquivo.type };
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const resposta = await extrairRedacaoDaAula(await alunoDoCookie(), id, {
    buscarAula,
    lerArquivo: () => lerArquivo(req),
    transcrever: transcreverRedacao,
  });
  if (resposta.status !== 200) {
    console.warn(`[redacao-extracao] aula ${id}: ${resposta.status} ${"erro" in resposta.corpo ? resposta.corpo.erro : ""}`);
  }
  return Response.json(resposta.corpo, { status: resposta.status, headers: { "cache-control": "private, no-store" } });
}
