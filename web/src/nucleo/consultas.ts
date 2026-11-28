import { supabaseServer } from "@/src/lib/supabase";
import { DURACAO_AULA_MS, ErroAgendamento, FUSO_ESCOLA, horarioComoInstante, interpretarErroBanco } from "./agendamento";

const ESTADOS_LIVRES = "(cancelada,ausente,falhou)";
const DIA_MS = 24 * 60 * 60 * 1000;

const emDataDaEscola = new Intl.DateTimeFormat("sv-SE", {
  timeZone: FUSO_ESCOLA,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

type ItemCronograma = {
  disciplina_id: string;
  data: string;
  topico: string;
  capitulo: string | null;
  secao: string | null;
  professor: string | null;
  prova: boolean;
};

export async function listarDisciplinas() {
  const { data, error } = await supabaseServer().from("disciplinas").select("id, nome").order("nome");
  if (error) throw interpretarErroBanco(error);
  return data;
}

async function cronograma(alunoId: string, de: string, ate: string, disciplinaId?: string) {
  const db = supabaseServer();
  const aluno = await db.from("alunos").select("turma_id").eq("id", alunoId).maybeSingle();
  if (aluno.error) throw interpretarErroBanco(aluno.error);
  if (!aluno.data) throw new ErroAgendamento("dados");

  let consulta = db.from("cronograma_itens")
    .select("disciplina_id, data, topico, capitulo, secao, professor, prova")
    .eq("turma_id", aluno.data.turma_id).gte("data", de).lte("data", ate)
    .order("data");
  if (disciplinaId) consulta = consulta.eq("disciplina_id", disciplinaId);
  const { data, error } = await consulta.overrideTypes<ItemCronograma[], { merge: false }>();
  if (error) throw interpretarErroBanco(error);
  return data;
}

export async function contextoRecente(alunoId: string, disciplinaId: string, agora = new Date()) {
  const dia = (dias: number) => emDataDaEscola.format(new Date(agora.getTime() + dias * DIA_MS));
  return cronograma(alunoId, dia(-14), dia(7), disciplinaId);
}

export async function contextoDaSemana(alunoId: string, agora = new Date()) {
  const hoje = emDataDaEscola.format(agora);
  // Usamos UTC só para calcular a segunda-feira da data civil da escola.
  const dia = new Date(`${hoje}T00:00:00Z`);
  dia.setUTCDate(dia.getUTCDate() - (dia.getUTCDay() + 6) % 7);

  const [itens, disciplinas] = await Promise.all([
    cronograma(alunoId, dia.toISOString().slice(0, 10), hoje),
    listarDisciplinas(),
  ]);
  return disciplinas.flatMap(({ id, nome }) => {
    const topicos = itens.filter((item) => item.disciplina_id === id && !item.prova);
    return topicos.length ? [{ id, nome, topicos }] : [];
  });
}

export async function horariosLivres(alunoId: string, data: string, agora = new Date()) {
  const inicio = horarioComoInstante(`${data}T00:00`).getTime();
  const fim = inicio + DIA_MS;
  const { data: agendadas, error } = await supabaseServer().from("aulas")
    .select("horario").eq("aluno_id", alunoId).not("estado", "in", ESTADOS_LIVRES)
    .gt("horario", new Date(inicio - DURACAO_AULA_MS).toISOString())
    .lt("horario", new Date(fim).toISOString());
  if (error) throw interpretarErroBanco(error);

  const ocupadas = agendadas.map(({ horario }) => new Date(horario).getTime());
  const horarios: string[] = [];
  for (let hora = inicio; hora < fim; hora += DURACAO_AULA_MS) {
    if (hora > agora.getTime() && ocupadas.every((ocupada) => Math.abs(ocupada - hora) >= DURACAO_AULA_MS)) {
      horarios.push(new Date(hora).toISOString());
    }
  }
  return horarios;
}
