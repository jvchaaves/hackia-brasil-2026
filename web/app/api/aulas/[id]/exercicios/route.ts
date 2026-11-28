// T16 · Correção de exercício (spec 07): "tudo vai para exercicios_respostas".
//
// POST /api/aulas/<id>/exercicios  {questao: <numero>, resposta: <string>}
// → {ok: true, correta: boolean|null, feedback: string, gravado: boolean}
//   {ok: false, erro, detalhe}  (4xx/5xx)
//
// Múltipla escolha é corrigida aqui mesmo (o cliente já mostrou na hora; a
// rota confirma e grava). Aberta é corrigida pelo gerar() de @/src/ia
// (Claude → OpenAI → Ollama), com saída validada por zod: {correta, feedback}.
// IA esgotada → correta=null e feedback legível; a resposta ainda é gravada.
// Sessão (T25): cookie `aluno_id` obrigatório (401 sem ele); aula de outro
// aluno → 403. Modo demo sem banco: ver ../../sessao.ts — lê o artefato do
// dataset demo (T21) e não grava (gravado=false).
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { gerar } from "@/src/ia";
import {
  gabaritoCorreto,
  normalizarExercicios,
  normalizarTexto,
  type Questao,
} from "@/src/components/aula/artefatos";
import { demoSemBanco } from "@/src/lib/demo";
import { supabaseServer } from "@/src/lib/supabase";
import { buscarAula, listarArtefatos } from "@/src/components/aula/dados";
import { alunoDaRequisicao } from "../../sessao";

const Corpo = z.object({
  questao: z.union([z.number(), z.string().trim().min(1).max(500)]),
  resposta: z.string().trim().min(1).max(4000),
});

const CorrecaoSchema = z.object({
  correta: z.boolean(),
  feedback: z.string(),
});

const MSG = {
  dados: "Mande {questao: número da questão, resposta: texto}.",
  semSessao: "Entre com seu aluno para responder os exercícios.",
  semAula: "Não achei essa aula.",
  outroAluno: "Essa aula é de outro aluno.",
  semExercicios: "Essa aula ainda não tem exercícios.",
  semQuestao: "Não achei essa questão nos exercícios da aula.",
  banco: "Não foi possível falar com o banco.",
  iaFora:
    "A correção automática está fora do ar agora — sua resposta foi registrada e o tutor confere depois.",
};

function json(status: number, corpo: Record<string, unknown>) {
  return NextResponse.json(corpo, { status });
}

const SISTEMA_CORRETOR = `Você é o tutor de reforço que deu esta aula (6º ano do fundamental ao 3º do médio, Brasil).
Corrija a resposta do aluno a um exercício aberto da aula.
- "correta": true se a resposta estiver essencialmente certa (aceite respostas parciais boas, com a ideia certa); false se tiver erro relevante, estiver vazia ou fora do tema.
- "feedback": 2 a 4 frases em português do Brasil, tom de tutor paciente: o que acertou, o que faltou ou onde errou, e uma dica curta. Sem sermão, sem repetir o gabarito inteiro.`;

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: aulaId } = await params;

  const alunoId = await alunoDaRequisicao();
  if (!alunoId) {
    return json(401, { ok: false, erro: "nao_autenticado", detalhe: MSG.semSessao });
  }

  let corpo: z.infer<typeof Corpo>;
  try {
    const parsed = Corpo.safeParse(await req.json());
    if (!parsed.success) return json(400, { ok: false, erro: "dados", detalhe: MSG.dados });
    corpo = parsed.data;
  } catch {
    return json(400, { ok: false, erro: "dados", detalhe: MSG.dados });
  }

  const aulaRes = await buscarAula(aulaId);
  if (!aulaRes.ok) {
    console.warn(`[exercicios] aula ${aulaId}: ${aulaRes.erro}`);
    return json(503, { ok: false, erro: "banco", detalhe: MSG.banco });
  }
  if (!aulaRes.dados) {
    return json(404, { ok: false, erro: "sem_aula", detalhe: MSG.semAula });
  }
  if (aulaRes.dados.aluno_id !== alunoId) {
    return json(403, { ok: false, erro: "outro_aluno", detalhe: MSG.outroAluno });
  }

  // Exercícios do artefato gerado pelo pós-aula (T13). listarArtefatos resolve
  // banco real ou dataset demo (T21).
  const artRes = await listarArtefatos(aulaId);
  if (!artRes.ok) {
    return json(503, { ok: false, erro: "banco", detalhe: MSG.banco });
  }
  const questoes: Questao[] = normalizarExercicios(artRes.dados.get("exercicios"));
  if (questoes.length === 0) {
    return json(404, {
      ok: false,
      erro: "sem_exercicios",
      detalhe: MSG.semExercicios,
    });
  }

  const questao =
    typeof corpo.questao === "number"
      ? questoes.find((q) => q.numero === corpo.questao)
      : questoes.find(
          (q) =>
            String(q.numero) === corpo.questao ||
            normalizarTexto(q.enunciado) === normalizarTexto(corpo.questao as string),
        );
  if (!questao) {
    return json(404, {
      ok: false,
      erro: "sem_questao",
      detalhe: MSG.semQuestao,
    });
  }

  let correta: boolean | null;
  let feedback: string;

  if (questao.tipo === "multipla_escolha") {
    correta = gabaritoCorreto(corpo.resposta, questao);
    feedback =
      questao.explicacao ||
      (correta
        ? "Isso mesmo!"
        : `Não foi dessa vez — a resposta certa é: ${questao.gabarito}.`);
  } else {
    try {
      const r = await gerar({
        sistema: SISTEMA_CORRETOR,
        mensagens: [
          {
            papel: "user",
            conteudo: `EXERCÍCIO ${questao.numero}: ${questao.enunciado}\n\nRESPOSTA MODELO (gabarito): ${questao.gabarito}\n\nRESPOSTA DO ALUNO: ${corpo.resposta}`,
          },
        ],
        schema: CorrecaoSchema,
        maxTokens: 1000,
      });
      correta = r.objeto.correta;
      feedback = r.objeto.feedback.trim() || MSG.iaFora;
    } catch (e) {
      console.warn(
        `[exercicios] correção IA falhou (aula ${aulaId}, questão ${questao.numero}):`,
        (e as Error).message,
      );
      correta = null;
      feedback = MSG.iaFora;
    }
  }

  // Grava em exercicios_respostas (spec 01: {aula, aluno, questao, resposta,
  // correta, feedback} → colunas *_id pela convenção da D13). Defensivo:
  // banco ausente (modo demo) ou erro no insert só impede a gravação, não a correção.
  let gravado = false;
  let db: ReturnType<typeof supabaseServer> | null = null;
  if (!demoSemBanco()) {
    try {
      db = supabaseServer();
    } catch {
      db = null;
    }
  }
  if (db) {
    const { error } = await db.from("exercicios_respostas").insert({
      aula_id: aulaId,
      aluno_id: alunoId,
      questao: questao.numero,
      resposta: corpo.resposta,
      correta,
      feedback,
    });
    if (error) {
      console.warn(
        `[exercicios] insert em exercicios_respostas falhou: ${error.message}`,
      );
    } else {
      gravado = true;
    }
  }

  return json(200, { ok: true, correta, feedback, gravado });
}
