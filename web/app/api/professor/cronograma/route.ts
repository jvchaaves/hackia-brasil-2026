// POST /api/professor/cronograma (T36): o professor registra o que ensinou hoje.
// Entrada {turma_id, codigo, disciplina_id, topico, resumo?, professor?, data?} em JSON ou formulário.
// Grava em `cronograma_itens`; o preparador lê esses itens na próxima aula da turma.
// T39 (QA F2): exige o código da turma (app/professor/codigo.ts) e respeita o limite por IP de src/lib/ratelimit.ts.
import { NextResponse, type NextRequest } from "next/server";
import { codigoValido, queryTurma } from "@/app/professor/codigo";
import { EntradaCronograma, ErroCronograma, registrarCronograma } from "@/app/professor/dados";
import { estourou } from "@/src/lib/ratelimit";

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
  const disciplina = typeof bruto.disciplina_id === "string" ? bruto.disciplina_id : "";
  const codigo = typeof bruto.codigo === "string" ? bruto.codigo : "";
  const valido = Boolean(turma) && codigoValido(turma, codigo);

  const voltar = (extra: string) => {
    // Só devolve o código no link de volta se ele for válido (não reflete código inventado).
    const p = new URLSearchParams(valido ? queryTurma(turma, codigo) : turma ? `turma=${turma}` : "");
    if (disciplina) p.set("disciplina", disciplina);
    return NextResponse.redirect(new URL(`/professor?${p.toString()}&${extra}`, request.url), 303);
  };
  const falhar = (status: number, erro: string) =>
    json ? NextResponse.json({ ok: false, erro }, { status }) : voltar(`erro=${erro}`);

  // Gate antes de tudo: sem código não há validação de campos nem acesso ao banco.
  if (!codigo) return falhar(401, "codigo");
  if (!valido) return falhar(403, "codigo");
  // T40 (QA F3): limite por IP de src/lib/ratelimit.ts (o professor não tem sessão). Fica
  // depois do gate: tentativa com código errado não gasta a cota de quem tem o link.
  if (estourou("professorCronograma", null, request.headers) !== null) return falhar(429, "limite");

  const entrada = EntradaCronograma.safeParse(bruto);
  if (!entrada.success) return falhar(400, entrada.error.issues[0]?.message ?? "dados");

  try {
    const { id, persistido } = await registrarCronograma(entrada.data);
    return json
      ? NextResponse.json(
          { ok: true, id, persistido, mensagem: persistido ? "registrado" : "registrado (modo demo, sem banco)" },
          { status: 201 },
        )
      : voltar(persistido ? "ok=1" : "ok=demo");
  } catch (erro) {
    if (erro instanceof ErroCronograma) return falhar(erro.status, erro.codigo);
    console.error("[professor/cronograma] erro ao gravar:", (erro as Error)?.message ?? erro);
    return falhar(503, "banco");
  }
}
