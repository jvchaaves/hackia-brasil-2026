// POST /api/transcricao — T17 (spec 07, "Falar em vez de digitar").
// Recebe multipart/form-data com o áudio gravado pelo MediaRecorder do
// navegador (campo `audio`; aceita `file` por tolerância), transcreve com
// OpenAI gpt-4o-transcribe via fetch nativo + FormData (sem SDK de IA fora
// do adaptador, D00) e devolve { texto }. O texto volta para o campo do
// chat para o aluno revisar antes de enviar — nunca é enviado direto.
// Sem OPENAI_API_KEY → 503 com mensagem clara.
// T29 (pentest #3): exige o cookie `aluno_id`; sem ele → 401, antes de ler o áudio.

import type { NextRequest } from "next/server";
import { alunoDemoExiste, demoSemBanco } from "@/src/lib/demo";
import { estourou, resposta429 } from "@/src/lib/ratelimit";
import { alunoIdAtual } from "@/src/lib/sessao";

export const maxDuration = 60;

const MODELO = "gpt-4o-transcribe";
const LIMITE_BYTES = 25 * 1024 * 1024; // limite da API de transcrição

function extensao(mime: string): string {
  if (mime.includes("webm")) return "webm";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("mp4") || mime.includes("m4a") || mime.includes("aac")) return "m4a";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "mp3";
  if (mime.includes("wav")) return "wav";
  if (mime.includes("flac")) return "flac";
  return "webm";
}

function erro(msg: string, status: number) {
  return Response.json({ erro: msg }, { status });
}

/** Só o cookie vale (sem o auto-login das telas demo). No modo demo, o cookie precisa ser de um aluno demo. */
async function alunoDoCookie(): Promise<string | null> {
  const id = await alunoIdAtual();
  if (!id) return null;
  return demoSemBanco() && !alunoDemoExiste(id) ? null : id;
}

export async function POST(req: NextRequest) {
  const alunoId = await alunoDoCookie();
  if (!alunoId) {
    return erro("Entre com seu aluno para usar o microfone.", 401);
  }
  // T40 (QA F3): 10 transcrições por dia por aluno.
  const espera = estourou("transcricao", alunoId, req.headers);
  if (espera !== null) {
    return resposta429(espera, "Você já usou bastante o microfone hoje. Digite a pergunta, por favor.");
  }

  const chave = process.env.OPENAI_API_KEY;
  if (!chave) {
    return erro(
      "Transcrição por voz indisponível: falta OPENAI_API_KEY no servidor.",
      503,
    );
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return erro("Envie o áudio como multipart/form-data (campo `audio`).", 400);
  }

  const entrada = form.get("audio") ?? form.get("file");
  if (!(entrada instanceof File) || entrada.size === 0) {
    return erro("Campo `audio` com o arquivo de áudio é obrigatório.", 400);
  }
  if (entrada.size > LIMITE_BYTES) {
    return erro("Áudio muito grande (máx. 25 MB). Fale em partes menores.", 413);
  }

  // O MediaRecorder às vezes manda o blob sem nome/extensão; a API usa o nome
  // para inferir o formato, então garantimos um nome coerente com o mime.
  const mime = entrada.type || "audio/webm";
  const nome = /\.[a-z0-9]{2,5}$/i.test(entrada.name)
    ? entrada.name
    : `gravacao.${extensao(mime)}`;
  const arquivo = new File([entrada], nome, { type: mime });

  const fd = new FormData();
  fd.append("file", arquivo);
  fd.append("model", MODELO);
  fd.append("language", "pt");
  fd.append("response_format", "json");

  let resp: Response;
  try {
    resp = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { authorization: `Bearer ${chave}` },
      body: fd,
      signal: AbortSignal.timeout(55_000),
    });
  } catch (e) {
    console.warn(`[transcricao] chamada à OpenAI falhou: ${(e as Error)?.message ?? e}`);
    return erro("Não consegui falar com o serviço de transcrição. Tente de novo.", 502);
  }

  const dados = (await resp.json().catch(() => null)) as {
    text?: string;
    error?: { message?: string };
  } | null;
  if (!resp.ok) {
    console.warn(`[transcricao] OpenAI ${resp.status}: ${dados?.error?.message ?? "sem detalhe"}`);
    return erro(`A transcrição falhou (${resp.status}). Tente de novo.`, 502);
  }

  return Response.json({ texto: (dados?.text ?? "").trim() });
}
