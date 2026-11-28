// T14 · Conversar com a aula (spec 07).
//
// POST /api/aulas/<id>/conversa  {pergunta: string, historico?: {papel, conteudo}[]}
// Resposta: text/plain em streaming (ReadableStream de UTF-8, sem SSE). O front lê
// com fetch + response.body.getReader() e vai concatenando.
// Header `x-conversa-origem`: `ia` (resposta do modelo) ou `fallback` (texto fixo
// gracioso: aula inexistente, sem dados, IA fora). O corpo é sempre texto legível
// para o aluno, mesmo nos erros 4xx.
//
// Sessão (assumido, T15): o aluno vem do cookie `aluno_id` (src/lib/sessao.ts),
// com fallback `?aluno_id=` na query. Se houver aluno e a aula for de outro → 403.
// Sem aluno nenhum, a rota responde mesmo assim (demo; jurado testando por curl).
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { z } from "zod";
import { gerarStream } from "@/src/ia/stream";
import { COOKIE_ALUNO } from "@/src/lib/sessao";
import { supabaseServer } from "@/src/lib/supabase";
import { sistemaConversa, type ContextoConversa, type DuvidaAula, type FalaTranscricao } from "@/src/prompts/conversa";

const Corpo = z.object({
  pergunta: z.string().trim().min(1).max(2000),
  historico: z
    .array(z.object({ papel: z.enum(["user", "assistant"]), conteudo: z.string().max(8000) }))
    .max(30)
    .optional()
    .default([]),
});

const MSG = {
  semAula:
    "Ainda não tenho essa aula por aqui. Assim que ela acontecer e a transcrição chegar, eu consigo responder citando o que foi falado. Se quiser, marque uma aula sobre esse assunto!",
  semConteudo:
    "Essa aula ainda não tem transcrição nem plano, então não tenho o que citar. Volte depois que ela acontecer — ou marque uma aula sobre esse assunto.",
  iaFora:
    "Agora não consegui pensar na resposta (a IA está fora do ar). Tente de novo em alguns segundos.",
  interrompida: "\n\n_(A resposta foi interrompida. Tente perguntar de novo.)_",
  outroAluno: "Essa aula é de outro aluno.",
  pedidoInvalido: "Mande a pergunta no campo `pergunta` (texto de 1 a 2000 caracteres).",
};

function texto(status: number, corpo: string) {
  return new Response(corpo, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "x-conversa-origem": "fallback" },
  });
}

type Erro = { code?: string; message?: string } | null;
/** Tabela/coluna inexistente ou id que não é uuid: tratamos como "sem dados". */
function erroDeDado(err: Erro): boolean {
  if (!err) return false;
  return ["42P01", "PGRST205", "42703", "22P02", "PGRST116"].includes(err.code ?? "") || /does not exist/.test(err.message ?? "");
}

async function alunoDaSessao(req: NextRequest): Promise<string | null> {
  try {
    const c = (await cookies()).get(COOKIE_ALUNO)?.value;
    if (c) return c;
  } catch {
    /* fora de contexto de request: ignora */
  }
  return req.nextUrl.searchParams.get("aluno_id") || null;
}

interface AulaLinha {
  id: string;
  aluno_id: string | null;
  disciplina_id: string | null;
  tema: string | null;
  horario: string | null;
  plano: unknown;
}

async function carregarContexto(
  aulaId: string,
): Promise<{ aula: AulaLinha; ctx: ContextoConversa } | null> {
  const db = supabaseServer(); // lança se faltar env → tratado pelo chamador

  const { data: aula, error } = await db
    .from("aulas")
    .select("id, aluno_id, disciplina_id, tema, horario, plano")
    .eq("id", aulaId)
    .maybeSingle<AulaLinha>();
  if (error) {
    if (erroDeDado(error)) return null;
    throw new Error(error.message);
  }
  if (!aula) return null;

  // Opcionais: qualquer falha aqui vira lista vazia, não derruba a conversa.
  const [falasR, duvidasR, discR] = await Promise.all([
    db.from("aula_transcricao").select("quem, texto, instante_ms").eq("aula_id", aulaId).order("instante_ms", { ascending: true }),
    db.from("aula_duvidas").select("topico, nota").eq("aula_id", aulaId),
    aula.disciplina_id
      ? db.from("disciplinas").select("nome").eq("id", aula.disciplina_id).maybeSingle<{ nome: string }>()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (falasR.error) console.warn(`[conversa] aula_transcricao: ${falasR.error.message}`);
  if (duvidasR.error) console.warn(`[conversa] aula_duvidas: ${duvidasR.error.message}`);

  const falas = ((falasR.data ?? []) as FalaTranscricao[]).filter((f) => f?.texto);
  return {
    aula,
    ctx: {
      tema: aula.tema,
      disciplina: (discR.data as { nome?: string } | null)?.nome ?? null,
      horario: aula.horario ? new Date(aula.horario).toLocaleDateString("pt-BR") : null,
      plano: aula.plano ?? null,
      falas,
      duvidas: (duvidasR.data ?? []) as DuvidaAula[],
    },
  };
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  let corpo: z.infer<typeof Corpo>;
  try {
    const parsed = Corpo.safeParse(await req.json());
    if (!parsed.success) return texto(400, MSG.pedidoInvalido);
    corpo = parsed.data;
  } catch {
    return texto(400, MSG.pedidoInvalido);
  }

  let carregado: Awaited<ReturnType<typeof carregarContexto>>;
  try {
    carregado = await carregarContexto(id);
  } catch (e) {
    // Sem Supabase configurado ou banco fora: resposta graciosa, não 500.
    console.warn(`[conversa] sem dados da aula ${id}: ${(e as Error).message}`);
    carregado = null;
  }
  if (!carregado) return texto(404, MSG.semAula);

  const aluno = await alunoDaSessao(req);
  if (aluno && carregado.aula.aluno_id && aluno !== carregado.aula.aluno_id) return texto(403, MSG.outroAluno);

  const { ctx } = carregado;
  if (ctx.falas.length === 0 && !ctx.plano) return texto(200, MSG.semConteudo);

  const deltas = gerarStream({
    sistema: sistemaConversa(ctx),
    mensagens: [...corpo.historico, { papel: "user", conteudo: corpo.pergunta }],
    maxTokens: 4000,
  });

  const enc = new TextEncoder();
  let emitiu = false;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { value, done } = await deltas.next();
        if (done) return controller.close();
        controller.enqueue(enc.encode(value));
        emitiu = true;
      } catch (e) {
        console.warn(`[conversa] stream falhou: ${(e as Error).message}`);
        // gerarStream só lança antes do 1º delta quando todos os provedores caíram.
        controller.enqueue(enc.encode(emitiu ? MSG.interrompida : MSG.iaFora));
        controller.close();
      }
    },
    async cancel() {
      await deltas.return(undefined); // aluno fechou a aba: para de gerar
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      "x-conversa-origem": "ia",
      "x-accel-buffering": "no",
    },
  });
}
