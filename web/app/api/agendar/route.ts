import { after, NextResponse, type NextRequest } from "next/server";
import { processarFilaPreparador } from "@/src/ia/preparador";
import { dispararFila } from "@/src/ia/workers";
import { estourou, MAX_AULAS_FUTURAS } from "@/src/lib/ratelimit";
import { alunoIdAtual } from "@/src/lib/sessao";
import { supabaseServer } from "@/src/lib/supabase";
import { agendar, ErroAgendamento, horarioComoInstante } from "@/src/nucleo/agendamento";

// O preparador roda no after() desta rota (T30): dá tempo para a IA montar o plano.
export const maxDuration = 300;

async function lerEntrada(request: NextRequest, json: boolean) {
  const dados = json ? await request.json() as Record<string, unknown> : await request.formData();
  const campo = (chave: string) => {
    const valor = dados instanceof FormData ? dados.get(chave) : dados?.[chave];
    return typeof valor === "string" ? valor.trim() : "";
  };

  const disciplinaId = campo("disciplina_id");
  const tema = campo("tema");
  // Duas entradas: "horario" ISO (API/datetime-local) ou "dia"+"hora" no padrão BR
  // (dd/mm/aaaa, 24h) do formulário do site.
  let horario = campo("horario");
  if (!horario) {
    const dia = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(campo("dia"));
    const hora = /^([01]\d|2[0-3]):[0-5]\d$/.exec(campo("hora"));
    if (dia && hora) horario = `${dia[3]}-${dia[2]}-${dia[1]}T${hora[0]}`;
  }
  const modo = campo("modo") || "socratico";
  if (!disciplinaId || !tema || !horario || (modo !== "socratico" && modo !== "explicativo")) {
    throw new ErroAgendamento("dados");
  }
  return { disciplinaId, tema, horario: horarioComoInstante(horario), modo } as const;
}

/** Estados de aula que ainda vão acontecer (contam no teto por aluno). */
const ESTADOS_FUTUROS = ["agendada", "preparada", "aguardando_aluno"];

/**
 * T40 (QA F4): quantas aulas futuras o aluno já tem. Cada aula dispara Calendar + preparador
 * (IA), então o teto corta o custo de um aluno marcando dezenas. Banco fora → null (o
 * `agendar` logo abaixo falha com "banco" do mesmo jeito).
 */
async function aulasFuturas(alunoId: string): Promise<number | null> {
  try {
    const { count, error } = await supabaseServer()
      .from("aulas")
      .select("id", { count: "exact", head: true })
      .eq("aluno_id", alunoId)
      .in("estado", ESTADOS_FUTUROS)
      .gt("horario", new Date().toISOString());
    if (error) {
      console.warn(`[agendar] não contei as aulas futuras: ${error.message}`);
      return null;
    }
    return count ?? 0;
  } catch (e) {
    console.warn(`[agendar] não contei as aulas futuras: ${(e as Error)?.message ?? e}`);
    return null;
  }
}

export async function POST(request: NextRequest) {
  const json = (request.headers.get("content-type") ?? "").includes("application/json");
  const voltar = (path: string) => NextResponse.redirect(new URL(path, request.url), 303);
  const falhar = (status: number, erro: string, mensagem?: string) =>
    json
      ? NextResponse.json({ ok: false, erro, ...(mensagem ? { mensagem } : {}) }, { status })
      : voltar(`/marcar?erro=${erro}`);

  const alunoId = await alunoIdAtual();
  if (!alunoId) {
    return json ? falhar(401, "nao_autenticado") : voltar("/entrar");
  }

  let usuario;
  try {
    usuario = await lerEntrada(request, json);
  } catch (erro) {
    return erro instanceof ErroAgendamento ? falhar(erro.status, erro.codigo) : falhar(400, "dados");
  }

  // T40 (QA F3): 5 agendamentos por dia por aluno (cada um custa Calendar + IA).
  if (estourou("agendar", alunoId, request.headers) !== null) {
    return falhar(429, "limite", "Você já marcou muitas aulas hoje. Tente de novo amanhã.");
  }
  const futuras = await aulasFuturas(alunoId);
  if (futuras !== null && futuras >= MAX_AULAS_FUTURAS) {
    return falhar(429, "muitas_aulas", "muitas aulas marcadas; cancele uma");
  }

  try {
    const aula = await agendar({ ...usuario, alunoId, origem: "site" });
    // T30: processa `aula.agendada` já, sem esperar o cron diário. Roda depois da resposta
    // (waitUntil na Vercel) e nunca lança, então não afeta o agendamento.
    after(() => dispararFila("aula.agendada", processarFilaPreparador));
    return json
      ? NextResponse.json({ ok: true, aula_id: aula.id, link: aula.link }, { status: 201 })
      : voltar("/minhas-aulas?agendada=1");
  } catch (erro) {
    if (erro instanceof ErroAgendamento) {
      // Falha do Calendar: o núcleo já marcou a aula como `falhou`. Repassa o código
      // real (antes virava "inserir", que culpava a tabela `aulas`).
      return falhar(erro.status, erro.codigo);
    }
    console.error("[agendar] erro ao acessar o núcleo");
    return falhar(503, "banco");
  }
}
