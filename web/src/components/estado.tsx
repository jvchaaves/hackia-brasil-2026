import type { ReactNode } from "react";
import Image from "next/image";
import { CircleAlert, TriangleAlert } from "lucide-react";

// Blocos de estado padrão (carregando / vazio / erro / aviso) usados em toda
// tela. Visual em web/DESIGN.md: tintas pastel, cantos arredondados, tom
// caloroso. Detalhe técnico fica recolhido para não assustar o aluno.

/** A coruja do Sapio no círculo creme (web/DESIGN.md, "Marca"). Decorativa. */
export function Coruja({ className = "size-12" }: { className?: string }) {
  return (
    <span className={`coruja-selo ${className}`} aria-hidden>
      <span>
        <Image src="/mascote/mascote-256.png" alt="" width={96} height={96} />
      </span>
    </span>
  );
}

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div
      className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6"
      role="status"
      aria-live="polite"
    >
      <span className="sr-only">{texto}</span>
      <div className="esqueleto h-9 w-2/3" />
      <div className="esqueleto h-4 w-1/2" />
      <div className="esqueleto mt-2 h-40 w-full rounded-3xl" />
      <div className="esqueleto h-16 w-full" />
      <div className="esqueleto h-16 w-full" />
      <p className="flex items-center gap-2.5 text-sm font-medium text-muted-foreground">
        <span className="coruja-pensando inline-flex">
          <Coruja className="size-8" />
        </span>
        {texto}
      </p>
    </div>
  );
}

export function Vazio({
  titulo,
  children,
}: {
  titulo: string;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-tutor-teal/60 bg-tutor-teal-fundo/40 p-6 text-center">
      <Coruja className="mx-auto mb-2 size-12" />
      <p className="font-semibold text-tinta">{titulo}</p>
      {children ? (
        <div className="mt-2 text-sm text-muted-foreground">{children}</div>
      ) : null}
    </div>
  );
}

function Detalhe({ texto, cor }: { texto: string; cor: string }) {
  return (
    <details className={`mt-1 text-xs ${cor}`}>
      <summary className="cursor-pointer select-none font-semibold">
        Detalhes técnicos
      </summary>
      <p className="mt-1 break-words">{texto}</p>
    </details>
  );
}

export function Erro({
  titulo = "Algo deu errado",
  detalhe,
}: {
  titulo?: string;
  detalhe?: string;
}) {
  return (
    <div
      className="flex gap-3 rounded-2xl border border-destructive/30 bg-tutor-rosa/25 p-4"
      role="alert"
    >
      <CircleAlert className="mt-0.5 size-5 shrink-0 text-destructive" aria-hidden />
      <div className="min-w-0">
        <p className="font-semibold text-destructive">{titulo}</p>
        {detalhe ? <Detalhe texto={detalhe} cor="text-destructive/80" /> : null}
      </div>
    </div>
  );
}

// Falha parcial: a tela funciona, só falta um pedaço.
export function Aviso({
  titulo,
  detalhe,
}: {
  titulo: string;
  detalhe?: string;
}) {
  return (
    <div className="flex gap-3 rounded-2xl border border-tutor-ambar/50 bg-tutor-creme px-4 py-3">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
      <div className="min-w-0 text-sm">
        <p className="font-semibold text-amber-900">{titulo}</p>
        {detalhe ? <Detalhe texto={detalhe} cor="text-amber-800" /> : null}
      </div>
    </div>
  );
}
