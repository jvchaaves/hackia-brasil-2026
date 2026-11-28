// T14 · Conversar com a aula (spec 07).
//
// POST /api/aulas/<id>/conversa  {pergunta: string, historico?: {papel, conteudo}[]}
// Resposta: text/plain em streaming (ReadableStream de UTF-8, sem SSE). O front lê
// com fetch + response.body.getReader() e vai concatenando.
// Header `x-conversa-origem`: `ia` (resposta do modelo) ou `fallback` (texto fixo
// gracioso: aula inexistente, sem dados, IA fora). O corpo é sempre texto legível
// para o aluno, mesmo nos erros 4xx.
//
// Sessão (T25): cookie `aluno_id` obrigatório (401 sem ele); aula de outro aluno → 403.
// Modo demo sem banco: ver ../../sessao.ts.
// Dados (T25): lidos por src/components/aula/dados.ts, que já resolve banco real ou
// dataset demo (T21), então o chat funciona sem Supabase na aula de meiose.
import type { NextRequest } from "next/server";
import { z } from "zod";
import { gerarStream } from "@/src/ia/stream";
import { buscarAula, buscarDisciplina, listarDuvidas, listarTranscricao } from "@/src/components/aula/dados";
import { sistemaConversa, type ContextoConversa } from "@/src/prompts/conversa";
import { estourou } from "@/src/lib/ratelimit";
import { alunoDaRequisicao } from "../../sessao";

const Corpo = z.object({
  pergunta: z.string().trim().min(1).max(2000),
  historico: z
    .array(z.object({ papel: z.enum(["user", "assistant"]), conteudo: z.string().max(8000) }))
    .max(30)
    .optional()
    .default([]),
});

const MSG = {
  semSessao: "Entre com seu aluno para conversar com a aula.",
  semAula:
    "Ainda não tenho essa aula por aqui. Assim que ela acontecer e a transcrição chegar, eu consigo responder citando o que foi falado. Se quiser, marque uma aula sobre esse assunto!",
  semConteudo:
    "Essa aula ainda não tem transcrição nem plano, então não tenho o que citar. Volte depois que ela acontecer — ou marque uma aula sobre esse assunto.",
  iaFora:
    "Agora não consegui pensar na resposta (a IA está fora do ar). Tente de novo em alguns segundos.",
  interrompida: "\n\n_(A resposta foi interrompida. Tente perguntar de novo.)_",
  outroAluno: "Essa aula é de outro aluno.",
  limite: "Você já fez muitas perguntas nesta última hora. Respire um pouco e volte daqui a pouco — eu continuo aqui.",
  pedidoInvalido: "Mande a pergunta no campo `pergunta` (texto de 1 a 2000 caracteres).",
};

function texto(status: number, corpo: string) {
  return new Response(corpo, {
    status,
    headers: { "content-type": "text/plain; charset=utf-8", "x-conversa-origem": "fallback" },
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const aluno = await alunoDaRequisicao();
  if (!aluno) return texto(401, MSG.semSessao);

  // T40 (QA F3): 30 perguntas por hora por aluno. Corpo em texto, como os outros erros
  // desta rota (o chat mostra o corpo); `erro: limite` vai no header para quem consome a API.
  const espera = estourou("conversa", aluno, req.headers);
  if (espera !== null) {
    const r = texto(429, MSG.limite);
    r.headers.set("retry-after", String(espera));
    r.headers.set("x-conversa-erro", "limite");
    return r;
  }

  let corpo: z.infer<typeof Corpo>;
  try {
    const parsed = Corpo.safeParse(await req.json());
    if (!parsed.success) return texto(400, MSG.pedidoInvalido);
    corpo = parsed.data;
  } catch {
    return texto(400, MSG.pedidoInvalido);
  }

  // Banco fora ou id inválido: resposta graciosa (404), não 500.
  const aulaRes = await buscarAula(id);
  if (!aulaRes.ok) console.warn(`[conversa] sem dados da aula ${id}: ${aulaRes.erro}`);
  const aula = aulaRes.ok ? aulaRes.dados : null;
  if (!aula) return texto(404, MSG.semAula);
  if (aula.aluno_id !== aluno) return texto(403, MSG.outroAluno);

  // Opcionais: falha aqui vira lista vazia, não derruba a conversa.
  const [falasR, duvidasR, discR] = await Promise.all([
    listarTranscricao(aula.id),
    listarDuvidas(aula.id),
    buscarDisciplina(aula.disciplina_id),
  ]);
  if (!falasR.ok) console.warn(`[conversa] aula_transcricao: ${falasR.erro}`);
  if (!duvidasR.ok) console.warn(`[conversa] aula_duvidas: ${duvidasR.erro}`);

  const ctx: ContextoConversa = {
    tema: aula.tema,
    disciplina: discR.ok ? discR.dados : null,
    horario: aula.horario ? new Date(aula.horario).toLocaleDateString("pt-BR") : null,
    plano: (aula as { plano?: unknown }).plano ?? null,
    falas: falasR.ok ? falasR.dados : [],
    duvidas: duvidasR.ok ? duvidasR.dados : [],
  };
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
