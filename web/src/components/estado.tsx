import type { ReactNode } from "react";

// Blocos de estado padrão (carregando / vazio / erro) usados em toda tela.
// T23: visual inspirado no Teachy — pontos de cor, cantos bem arredondados,
// tom caloroso (web/DESIGN.md).

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-1 items-center justify-center gap-3 p-8">
      <span
        className="size-4 animate-spin rounded-full border-2 border-tutor-lilas border-t-tutor-azul-forte"
        aria-hidden
      />
      <p className="text-sm font-medium text-muted-foreground">{texto}</p>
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
      <span
        className="mx-auto mb-2 block size-2.5 rounded-full bg-tutor-teal"
        aria-hidden
      />
      <p className="font-semibold">{titulo}</p>
      {children ? (
        <div className="mt-2 text-sm text-muted-foreground">{children}</div>
      ) : null}
    </div>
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
    <div className="rounded-2xl border border-destructive/30 bg-tutor-rosa/25 p-6">
      <p className="font-semibold text-destructive">{titulo}</p>
      {detalhe ? (
        <p className="mt-1 break-words text-sm text-destructive/80">{detalhe}</p>
      ) : null}
    </div>
  );
}
