import Link from "next/link";
import {
  Atom,
  BookOpen,
  BookOpenText,
  ChevronRight,
  Dna,
  FlaskConical,
  Globe,
  Landmark,
  Languages,
  Sigma,
  type LucideIcon,
} from "lucide-react";
import {
  corEstado,
  FUSO,
  formatarDataHora,
  rotuloEstado,
  type Aula,
} from "@/src/lib/tipos";

// Peças visuais compartilhadas pelas listas de aula (Início, Minhas aulas,
// Marcar, Progresso): ícone e cor por matéria, data relativa e o cartão.

const MATERIAS: [RegExp, LucideIcon, string][] = [
  [/biolog/i, Dna, "bg-tutor-teal-fundo text-tutor-teal-forte"],
  [/matem/i, Sigma, "bg-tutor-lilas-fundo text-tutor-azul-forte"],
  [/portug|reda|literat/i, BookOpenText, "bg-tutor-creme text-amber-700"],
  [/f[ií]sic/i, Atom, "bg-tutor-lilas-fundo text-tutor-azul-forte"],
  [/qu[ií]mic/i, FlaskConical, "bg-tutor-teal-fundo text-tutor-teal-forte"],
  [/hist/i, Landmark, "bg-tutor-creme text-amber-700"],
  [/geogr/i, Globe, "bg-tutor-teal-fundo text-tutor-teal-forte"],
  [/ingl|espanh/i, Languages, "bg-tutor-rosa/40 text-rose-700"],
];

export function estiloMateria(nome: string | null | undefined): {
  Icone: LucideIcon;
  cor: string;
} {
  for (const [re, Icone, cor] of MATERIAS) {
    if (nome && re.test(nome)) return { Icone, cor };
  }
  return { Icone: BookOpen, cor: "bg-tutor-lilas-fundo text-tutor-azul-forte" };
}

export function IconeMateria({
  nome,
  tamanho = "md",
}: {
  nome: string | null | undefined;
  tamanho?: "sm" | "md" | "lg";
}) {
  const { Icone, cor } = estiloMateria(nome);
  const caixa = { sm: "size-8", md: "size-10", lg: "size-12" }[tamanho];
  const icone = { sm: "size-4", md: "size-5", lg: "size-6" }[tamanho];
  return (
    <span className={`ladrilho ${caixa} ${cor}`} aria-hidden>
      <Icone className={icone} />
    </span>
  );
}

function diaLocal(d: Date): string {
  return d.toLocaleDateString("en-CA", { timeZone: FUSO });
}

/** "hoje", "amanhã", "ontem", "em 3 dias", "há 5 dias" (fuso de Brasília). */
export function quandoRelativo(iso: string): string | null {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const dias = Math.round(
    (Date.parse(diaLocal(d)) - Date.parse(diaLocal(new Date()))) / 86_400_000,
  );
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  if (dias === -1) return "ontem";
  return dias > 0 ? `em ${dias} dias` : `há ${-dias} dias`;
}

export function hora(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString("pt-BR", {
    timeZone: FUSO,
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function CartaoAula({
  aula,
  materia,
  extra,
}: {
  aula: Aula;
  materia: string | null;
  extra?: React.ReactNode;
}) {
  const rel = quandoRelativo(aula.horario);
  return (
    <Link
      href={`/aulas/${aula.id}`}
      className="cartao cartao-clicavel group flex items-center gap-3 px-4 py-3"
    >
      <IconeMateria nome={materia} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{aula.tema ?? materia ?? "Aula"}</p>
        <p className="truncate text-sm text-muted-foreground">
          {materia ?? "—"} · {rel ? `${rel}, ${hora(aula.horario)}` : formatarDataHora(aula.horario)}
          {extra}
        </p>
      </div>
      <span className={`selo hidden sm:inline-flex ${corEstado(aula.estado)}`}>
        {rotuloEstado(aula.estado)}
      </span>
      <span
        className={`size-2.5 shrink-0 rounded-full sm:hidden ${pontoEstado(aula.estado)}`}
        title={rotuloEstado(aula.estado)}
        aria-label={rotuloEstado(aula.estado)}
      />
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </Link>
  );
}

function pontoEstado(estado: string): string {
  switch (estado) {
    case "entregue":
    case "concluida":
      return "bg-tutor-teal";
    case "aguardando_aluno":
    case "em_andamento":
      return "bg-tutor-ambar";
    case "ausente":
    case "cancelada":
    case "falhou":
    case "interrompida":
      return "bg-destructive/70";
    default:
      return "bg-tutor-azul";
  }
}
