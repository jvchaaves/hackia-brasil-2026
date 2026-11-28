// POST /api/professor/cronograma (T36): o professor registra o que ensinou hoje.
// Entrada {turma_id, disciplina_id, topico, resumo?, professor?, data?} em JSON ou formulário.
// Grava em `cronograma_itens`; o preparador lê esses itens na próxima aula da turma.
// Sem login (demo): a turma escolhida é a "credencial". Ver riscos na T36.
import { NextResponse, type NextRequest } from "next/server";
import { EntradaCronograma, ErroCronograma, registrarCronograma } from "@/app/professor/dados";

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
  const voltar = (extra: string) => {
    const p = new URLSearchParams();
    if (turma) p.set("turma", turma);
    if (disciplina) p.set("disciplina", disciplina);
    return NextResponse.redirect(new URL(`/professor?${p.toString()}&${extra}`, request.url), 303);
  };
  const falhar = (status: number, erro: string) =>
    json ? NextResponse.json({ ok: false, erro }, { status }) : voltar(`erro=${erro}`);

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
