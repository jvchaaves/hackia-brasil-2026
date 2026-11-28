import { randomUUID } from "node:crypto";
import { supabaseServer } from "@/src/lib/supabase";
import { agendarBotDaAula, retirarBot } from "./bot";
import { ErroCalendario, googleCalendar, type SalaDeAula } from "./calendario";

export const DURACAO_AULA_MS = 30 * 60 * 1000;
export const FUSO_ESCOLA = "America/Sao_Paulo";

export type ModoAula = "socratico" | "explicativo";
type OrigemAula = "site" | "whatsapp" | "tutor";

const statusErros = {
  dados: 400,
  horario: 400,
  consentimento: 403,
  conflito: 409,
  banco: 503,
  calendario: 502,
} as const;

export class ErroAgendamento extends Error {
  readonly status: number;

  constructor(readonly codigo: keyof typeof statusErros) {
    super(codigo);
    this.status = statusErros[codigo];
  }
}

type ErroBanco = { code: string; message: string };

export function interpretarErroBanco(erro: ErroBanco): ErroAgendamento {
  if (erro.message === "consentimento") return new ErroAgendamento("consentimento");
  if (erro.message === "horario") return new ErroAgendamento("horario");
  if (erro.code === "23P01") return new ErroAgendamento("conflito");
  if (["aula_indisponivel", "remarcacao_pendente"].includes(erro.message)) {
    return new ErroAgendamento("conflito");
  }
  if (["22P02", "23503", "23514"].includes(erro.code)) return new ErroAgendamento("dados");
  return new ErroAgendamento("banco");
}

export function horarioComoInstante(horario: string): Date {
  const campos = /^(\d{4})-(\d{2})-(\d{2})T([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?$/.exec(horario);
  if (!campos) throw new ErroAgendamento("horario");
  const [, ano, mes, dia, , , fuso] = campos;
  const dataEsperada = `${ano}-${mes}-${dia}`;
  const data = new Date(`${dataEsperada}T00:00:00Z`);
  if (Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== dataEsperada) {
    throw new ErroAgendamento("horario");
  }
  // No formulário datetime-local, o horário sem offset é o horário da escola.
  const instante = new Date(fuso ? horario : `${horario}-03:00`);
  if (Number.isNaN(instante.getTime())) throw new ErroAgendamento("horario");
  return instante;
}

type EntradaAgendar = {
  alunoId: string;
  disciplinaId: string;
  tema: string;
  horario: Date;
  modo: ModoAula;
  origem: OrigemAula;
};

type Reserva = { id: string; estado: string; link: string | null };

export async function agendar(entrada: EntradaAgendar, sala: SalaDeAula = googleCalendar) {
  const { alunoId, disciplinaId, horario, modo, origem } = entrada;
  const tema = entrada.tema.trim();
  if (!tema || !alunoId || !disciplinaId) throw new ErroAgendamento("dados");
  if (!Number.isFinite(horario.getTime()) || horario.getTime() <= Date.now()) {
    throw new ErroAgendamento("horario");
  }

  const db = supabaseServer();
  const consentimento = await db.rpc("consentimento_valido", { aluno_id: alunoId });
  if (consentimento.error) throw interpretarErroBanco(consentimento.error);
  if (!consentimento.data) throw new ErroAgendamento("consentimento");

  const aluno = await db.from("alunos").select("email").eq("id", alunoId).single();
  if (aluno.error) throw interpretarErroBanco(aluno.error);

  const reserva = await db.rpc("reservar_aula", {
    p_id: randomUUID(),
    p_aluno_id: alunoId,
    p_disciplina_id: disciplinaId,
    p_tema: tema,
    p_horario: horario.toISOString(),
    p_modo: modo,
    p_origem: origem,
  }).single<Reserva>();

  let aula = reserva.data;
  if (reserva.error) {
    const erro = interpretarErroBanco(reserva.error);
    if (erro.codigo !== "conflito") throw erro;

    // Reaproveita uma reserva idêntica após timeout do Calendar ou duplo envio.
    const anterior = await db.from("aulas").select("id, estado, link")
      .eq("aluno_id", alunoId).eq("disciplina_id", disciplinaId).eq("tema", tema)
      .eq("horario", horario.toISOString()).eq("modo", modo).eq("origem", origem)
      .in("estado", ["solicitada", "agendada", "preparada"]).maybeSingle<Reserva>();
    if (anterior.error) throw interpretarErroBanco(anterior.error);
    if (!anterior.data) throw erro;
    aula = anterior.data;
  }
  if (!aula) throw new ErroAgendamento("banco");
  if (aula.estado !== "solicitada" && aula.link) return { id: aula.id, link: aula.link };

  const aulaId = aula.id;
  const falharReserva = async () => {
    const falha = await db.from("aulas").update({ estado: "falhou" })
      .eq("id", aulaId).eq("estado", "solicitada");
    if (falha.error) console.error("[agendar] falha ao liberar reserva", falha.error.code);
  };

  let evento;
  try {
    evento = await sala.criar({
      aulaId, tema, inicio: horario, fim: new Date(horario.getTime() + DURACAO_AULA_MS),
      emailAluno: aluno.data.email,
    });
  } catch (erro) {
    // A confirmação do Meet pode atrasar. Uma nova tentativa recupera o mesmo evento pelo ID.
    if (erro instanceof ErroCalendario && !erro.retentar) {
      try {
        if (erro.eventoId) await sala.cancelar(aulaId, erro.eventoId);
        await falharReserva();
      } catch {
        console.error("[agendar] não foi possível cancelar evento incompleto", aulaId);
      }
    }
    throw new ErroAgendamento("calendario");
  }

  const confirmada = await db.from("aulas")
    .update({ estado: "agendada", link: evento.link, calendar_event_id: evento.id })
    .eq("id", aulaId).eq("estado", "solicitada").select("id, link").maybeSingle();
  if (confirmada.data?.link) return { id: aulaId, link: confirmada.data.link };
  if (confirmada.error?.message === "consentimento") {
    try {
      await sala.cancelar(aulaId, evento.id);
      await falharReserva();
    } catch {
      console.error("[agendar] falha ao cancelar evento sem consentimento", aulaId);
    }
    throw new ErroAgendamento("consentimento");
  }
  if (confirmada.error) throw interpretarErroBanco(confirmada.error);

  const atual = await db.from("aulas").select("estado, link").eq("id", aulaId).maybeSingle();
  if (atual.error) throw interpretarErroBanco(atual.error);
  if (atual.data?.link && atual.data.estado !== "cancelada") return { id: aulaId, link: atual.data.link };
  if (atual.data?.estado === "cancelada") {
    try {
      await sala.cancelar(aulaId, evento.id);
    } catch {
      throw new ErroAgendamento("calendario");
    }
  }
  throw new ErroAgendamento("conflito");
}

type AulaParaAlteracao = {
  estado: string;
  sala: string;
  calendar_event_id: string | null;
  remarcacao_de: string | null;
};

export async function cancelar(aulaId: string, alunoId: string, sala: SalaDeAula = googleCalendar) {
  const db = supabaseServer();
  const anterior = await db.from("aulas").select("estado, sala, calendar_event_id, recall_bot_id")
    .eq("id", aulaId).eq("aluno_id", alunoId).maybeSingle();
  if (anterior.error) throw interpretarErroBanco(anterior.error);
  if (!anterior.data || !["solicitada", "agendada", "preparada", "cancelada"].includes(anterior.data.estado)) {
    throw new ErroAgendamento("conflito");
  }

  if (anterior.data.estado !== "cancelada") {
    const cancelada = await db.from("aulas").update({ estado: "cancelada" })
      .eq("id", aulaId).eq("aluno_id", alunoId).eq("estado", anterior.data.estado)
      .select("id").maybeSingle();
    if (cancelada.error) throw interpretarErroBanco(cancelada.error);
    if (!cancelada.data) throw new ErroAgendamento("conflito");
  }
  // D27: o bot agendado não pode entrar numa aula cancelada.
  if (anterior.data.recall_bot_id) await retirarBot(anterior.data.recall_bot_id);

  // Um novo pedido de cancelamento pode repetir a exclusão de um evento ainda pendente.
  if (anterior.data.sala === "meet" || anterior.data.calendar_event_id) {
    try {
      await sala.cancelar(aulaId, anterior.data.calendar_event_id ?? undefined);
    } catch {
      throw new ErroAgendamento("calendario");
    }
  }
}

export async function remarcar(aulaId: string, alunoId: string, horario: Date, sala: SalaDeAula = googleCalendar) {
  if (!Number.isFinite(horario.getTime()) || horario.getTime() <= Date.now()) {
    throw new ErroAgendamento("horario");
  }

  const db = supabaseServer();
  const argumentos = { p_aula_id: aulaId, p_aluno_id: alunoId, p_horario: horario.toISOString() };
  const atual = await db.rpc("solicitar_remarcacao", argumentos).single<AulaParaAlteracao>();
  if (atual.error) throw interpretarErroBanco(atual.error);
  if (!atual.data.remarcacao_de) return;

  if (atual.data.sala === "meet" || atual.data.calendar_event_id) {
    try {
      await sala.remarcar(
        aulaId, horario, new Date(horario.getTime() + DURACAO_AULA_MS),
        atual.data.calendar_event_id ?? undefined,
      );
    } catch {
      throw new ErroAgendamento("calendario");
    }
  }
  const confirmada = await db.rpc("confirmar_remarcacao", argumentos);
  if (confirmada.error) throw interpretarErroBanco(confirmada.error);
  if (!confirmada.data) throw new ErroAgendamento("conflito");
  // D11/D27: aula remarcada recria o bot com o novo join_at (só se já estiver preparada).
  await agendarBotDaAula(aulaId, { substituir: true });
}
