// Tipos do núcleo (spec 01). Convenção assumida para as colunas enquanto o
// banco do Meireles não existe: FKs `<entidade>_id`, `horario` timestamptz,
// `data` date em cronograma_itens. Contrato registrado em DECISIONS.md (D08).

export interface Aluno {
  id: string;
  nome: string;
  email: string | null;
  turma_id: string | null;
}

export interface Disciplina {
  id: string;
  nome: string;
}

export interface Aula {
  id: string;
  aluno_id: string;
  disciplina_id: string | null;
  tema: string | null;
  horario: string; // ISO timestamptz
  estado: string;
  link: string | null;
  modo: string | null;
  sala: string | null;
  origem: string | null;
}

export interface CronogramaItem {
  id: string;
  turma_id: string;
  disciplina_id: string | null;
  data: string; // date ISO (YYYY-MM-DD)
  topico: string;
}

export type Resultado<T> =
  | { ok: true; dados: T }
  | { ok: false; erro: string };

export function ok<T>(dados: T): Resultado<T> {
  return { ok: true, dados };
}

export function falha<T>(erro: unknown): Resultado<T> {
  return { ok: false, erro: erro instanceof Error ? erro.message : String(erro) };
}

// Máquina de estados da spec 01 → rótulo para o aluno.
export const ROTULOS_ESTADO: Record<string, string> = {
  solicitada: "Solicitada",
  agendada: "Agendada",
  preparada: "Preparada",
  aguardando_aluno: "Aguardando você",
  em_andamento: "Em andamento",
  interrompida: "Interrompida",
  concluida: "Concluída",
  entregue: "Material disponível",
  ausente: "Você faltou",
  cancelada: "Cancelada",
  falhou: "Falhou",
};

export function rotuloEstado(estado: string | null | undefined): string {
  if (!estado) return "—";
  return ROTULOS_ESTADO[estado] ?? estado;
}

export function corEstado(estado: string | null | undefined): string {
  switch (estado) {
    case "agendada":
    case "preparada":
    case "solicitada":
      return "bg-tutor-lilas-fundo text-tutor-azul-forte";
    case "aguardando_aluno":
    case "em_andamento":
      return "bg-tutor-creme text-amber-800";
    case "concluida":
    case "entregue":
      return "bg-tutor-teal-fundo text-tutor-teal-forte";
    case "ausente":
    case "cancelada":
    case "falhou":
    case "interrompida":
      return "bg-red-500/10 text-red-700 dark:text-red-300";
    default:
      return "bg-muted text-muted-foreground";
  }
}

// Horários do aluno sempre em Brasília: o servidor (Vercel) roda em UTC.
export const FUSO = "America/Sao_Paulo";

export function formatarDataHora(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Dia civil "AAAA-MM-DD" (vem do banco como date) → "DD/MM/AAAA". Só string,
// sem Date — não tem fuso para errar.
export function formatarDataCurta(dia: string | null | undefined): string {
  if (!dia) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dia);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : dia;
}

// Próxima aula: a primeira futura ainda válida. Tolerância de 15 min para aula
// só marcada (solicitada/agendada); 90 min quando ela está pronta para entrar
// ou ao vivo — se a aula atrasar, o "Entrar no Meet" não pode sumir da capa.
export const ESTADOS_AULA_FUTURA = new Set([
  "solicitada",
  "agendada",
  "preparada",
  "aguardando_aluno",
  "em_andamento",
]);

const ESTADOS_AULA_AO_VIVO = new Set([
  "preparada",
  "aguardando_aluno",
  "em_andamento",
]);

export function escolherProximaAula(aulas: Aula[]): Aula | null {
  const limite = Date.now() - 15 * 60 * 1000;
  const limiteAoVivo = Date.now() - 90 * 60 * 1000;
  return (
    aulas
      .filter(
        (a) =>
          ESTADOS_AULA_FUTURA.has(a.estado) &&
          new Date(a.horario).getTime() >
            (ESTADOS_AULA_AO_VIVO.has(a.estado) ? limiteAoVivo : limite),
      )
      .sort(
        (x, y) => new Date(x.horario).getTime() - new Date(y.horario).getTime(),
      )[0] ?? null
  );
}

export function formatarDia(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("pt-BR", {
    timeZone: FUSO,
    weekday: "long",
    day: "2-digit",
    month: "long",
  });
}
