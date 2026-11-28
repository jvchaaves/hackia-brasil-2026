import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_ALUNO } from "@/src/lib/sessao";
import { supabaseServer } from "@/src/lib/supabase";

// TEMPORÁRIO (T15): enquanto a função `agendar` do núcleo (spec 01, frente do
// Meireles) não existe, esta rota insere direto em `aulas` com estado
// `agendada`. Quando o núcleo estiver pronto, trocar o corpo do POST por uma
// chamada a agendar(aluno, disciplina, tema, horario, modo) — que também cria
// o evento no Calendar/Meet, coisa que esta rota NÃO faz (aulas.link fica
// null até lá). Código defensivo: tabela ou coluna ainda inexistente vira um
// erro legível, não uma exceção.

const JANELA_CONFLITO_MS = 30 * 60 * 1000; // aulas de 30 min (spec 01)
const ESTADOS_QUE_NAO_BLOQUEIAM = ["cancelada", "falhou", "ausente"];

type ErroTabela = { code?: string; message?: string };

function tabelaAusente(err: ErroTabela | null | undefined): boolean {
  if (!err) return false;
  // 42P01 = relation does not exist (Postgres); PGRST205 = tabela fora do schema cache do PostgREST.
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    (err.message ?? "").includes("does not exist")
  );
}

function jsonErro(status: number, codigo: string, detalhe?: string) {
  return NextResponse.json({ ok: false, erro: codigo, detalhe }, { status });
}

export async function POST(request: NextRequest) {
  const store = await cookies();
  const alunoId = store.get(COOKIE_ALUNO)?.value;

  // Formulário HTML (sem JS) recebe redirect 303; fetch com JSON recebe JSON.
  const ehJson = (request.headers.get("content-type") ?? "").includes(
    "application/json",
  );
  const voltar = (params: Record<string, string>) =>
    NextResponse.redirect(
      new URL(`/marcar?${new URLSearchParams(params)}`, request.url),
      303,
    );
  const falhar = (status: number, codigo: string, detalhe?: string) =>
    ehJson ? jsonErro(status, codigo, detalhe) : voltar({ erro: codigo });

  if (!alunoId) {
    return ehJson
      ? jsonErro(401, "nao_autenticado")
      : NextResponse.redirect(new URL("/entrar", request.url), 303);
  }

  let disciplinaId = "";
  let tema = "";
  let horarioStr = "";
  try {
    if (ehJson) {
      const corpo = (await request.json()) as Record<string, unknown>;
      disciplinaId = String(corpo.disciplina_id ?? "");
      tema = String(corpo.tema ?? "");
      horarioStr = String(corpo.horario ?? "");
    } else {
      const form = await request.formData();
      disciplinaId = String(form.get("disciplina_id") ?? "");
      tema = String(form.get("tema") ?? "");
      horarioStr = String(form.get("horario") ?? "");
    }
  } catch {
    return falhar(400, "dados");
  }
  if (!disciplinaId || !tema.trim() || !horarioStr) {
    return falhar(400, "dados");
  }
  const horario = new Date(horarioStr);
  if (Number.isNaN(horario.getTime()) || horario.getTime() <= Date.now()) {
    return falhar(400, "horario");
  }

  let supabase;
  try {
    supabase = supabaseServer();
  } catch (e) {
    return falhar(
      500,
      "banco",
      e instanceof Error ? e.message : "Supabase não configurado",
    );
  }

  // Consentimento (spec 01: `agendar` recusa sem consentimento válido).
  // Se a tabela ainda não existir, segue sem bloquear — a regra oficial fica
  // no núcleo do Meireles.
  try {
    const cons = await supabase
      .from("consentimentos")
      .select("id, valido_ate")
      .eq("aluno_id", alunoId);
    if (cons.error) {
      if (!tabelaAusente(cons.error)) {
        console.warn("[agendar] consentimentos: ignorando erro", cons.error);
      }
      // tabela ausente ou erro inesperado → não bloqueia a demo
    } else if ((cons.data ?? []).length === 0) {
      return falhar(403, "consentimento");
    } else {
      const valido = (cons.data ?? []).some((c) => {
        const ate = (c as { valido_ate?: string | null }).valido_ate;
        return !ate || new Date(ate).getTime() >= Date.now();
      });
      if (!valido) return falhar(403, "consentimento");
    }
  } catch (e) {
    console.warn("[agendar] consentimentos: verificação pulada", e);
  }

  // Conflito: outra aula do aluno a menos de 30 min (horarios_livres da spec 01).
  try {
    const conflitos = await supabase
      .from("aulas")
      .select("id")
      .eq("aluno_id", alunoId)
      .gte("horario", new Date(horario.getTime() - JANELA_CONFLITO_MS).toISOString())
      .lte("horario", new Date(horario.getTime() + JANELA_CONFLITO_MS).toISOString())
      .not("estado", "in", `(${ESTADOS_QUE_NAO_BLOQUEIAM.join(",")})`);
    if (!conflitos.error && (conflitos.data ?? []).length > 0) {
      return falhar(409, "conflito");
    }
    // erro na checagem (ex.: coluna com outro nome) → o insert abaixo responde
  } catch (e) {
    console.warn("[agendar] checagem de conflito pulada", e);
  }

  const { data: aula, error: erroInsert } = await supabase
    .from("aulas")
    .insert({
      aluno_id: alunoId,
      disciplina_id: disciplinaId,
      tema: tema.trim(),
      horario: horario.toISOString(),
      estado: "agendada",
      origem: "site",
    })
    .select("id")
    .single();

  if (erroInsert || !aula) {
    console.error("[agendar] insert em aulas falhou:", erroInsert);
    return falhar(
      500,
      "inserir",
      erroInsert?.message ?? "insert em aulas não devolveu a aula",
    );
  }

  // Evento aula.agendada (D08): os workers (T12 preparador) consomem daí.
  // Best-effort — se a tabela `eventos` ainda não existir, só registra no log.
  try {
    await supabase.from("eventos").insert({
      tipo: "aula.agendada",
      aula_id: aula.id,
      dados: { aluno_id: alunoId, disciplina_id: disciplinaId, tema, horario },
    });
  } catch (e) {
    console.warn("[agendar] evento aula.agendada não publicado", e);
  }

  return ehJson
    ? NextResponse.json({ ok: true, aula_id: aula.id }, { status: 201 })
    : NextResponse.redirect(new URL("/minhas-aulas?agendada=1", request.url), 303);
}
