// POST /api/professor/cronograma (T36): o professor registra o que ensinou hoje.
// Entrada {turma_id, topico, resumo?, data?} em JSON ou formulário.
// Grava em `cronograma_itens`; o preparador lê esses itens na próxima aula da turma.
// T41: exige a sessão do professor (cookie `professor_id` assinado, src/lib/sessao-professor.ts),
// no lugar do código de turma da T39. A disciplina e o nome vêm da conta do professor
// (qualquer `disciplina_id`/`professor` enviado é ignorado) e a turma precisa ser da escola dele.
import { NextResponse, type NextRequest } from "next/server";
import { EntradaCronograma, ErroCronograma, buscarProfessor, registrarCronograma, turmaDaEscola } from "@/app/professor/dados";
import { estourou } from "@/src/lib/ratelimit";
import { professorIdDaRequisicao } from "@/src/lib/sessao-professor";

export async function POST(request: NextRequest) {
  const json = (request.headers.get("content-type") ?? "").includes("application/json");

  let bruto: Record<string, unknown>;
  try {
    bruto = json
      ? ((await request.json()) as Record<string, unknown>)
      : Object.fromEntries(Array.from((await request.formData()).entries()).filter(([, v]) => typeof v === "string"));
  } catch {
    bruto = {};
  }

  const turma = typeof bruto.turma_id === "string" ? bruto.turma_id : "";
  const voltar = (extra: string) => {
    const p = new URLSearchParams();
    if (turma) p.set("turma", turma);
    return NextResponse.redirect(new URL(`/professor?${p.toString()}&${extra}`, request.url), 303);
  };
  const falhar = (status: number, erro: string) =>
    json ? NextResponse.json({ ok: false, erro }, { status }) : voltar(`erro=${erro}`);
  const semSessao = (erroForm?: string) =>
    json
      ? NextResponse.json({ ok: false, erro: "nao_autenticado" }, { status: 401 })
      : NextResponse.redirect(new URL(`/professor/entrar${erroForm ? `?erro=${erroForm}` : ""}`, request.url), 303);

  // Sessão antes de tudo: sem professor logado não há validação de campos nem banco.
  const professorId = await professorIdDaRequisicao();
  if (!professorId) return semSessao();
  const profRes = await buscarProfessor(professorId);
  if (!profRes.ok) return falhar(503, "banco");
  if (!profRes.dados) return semSessao("professor"); // cookie assinado de professor que não existe mais
  const professor = profRes.dados;

  // T40 (QA F3): limite por IP de src/lib/ratelimit.ts. Depois da sessão: anônimo não gasta cota.
  if (estourou("professorCronograma", null, request.headers) !== null) return falhar(429, "limite");

  const entrada = EntradaCronograma.safeParse({ ...bruto, disciplina_id: professor.disciplina_id, professor: professor.nome });
  if (!entrada.success) return falhar(400, entrada.error.issues[0]?.message ?? "dados");

  try {
    if (!(await turmaDaEscola(entrada.data.turma_id, professor.escola_id))) return falhar(403, "turma");
    const { id, persistido } = await registrarCronograma(entrada.data);
    return json
      ? NextResponse.json(
          {
            ok: true,
            id,
            persistido,
            disciplina_id: professor.disciplina_id,
            mensagem: persistido ? "registrado" : "registrado (modo demo, sem banco)",
          },
          { status: 201 },
        )
      : voltar(persistido ? "ok=1" : "ok=demo");
  } catch (erro) {
    if (erro instanceof ErroCronograma) return falhar(erro.status, erro.codigo);
    console.error("[professor/cronograma] erro ao gravar:", (erro as Error)?.message ?? erro);
    return falhar(503, "banco");
  }
}
