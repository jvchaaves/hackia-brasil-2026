import type { ReactNode } from "react";

// Blocos de estado padrão (carregando / vazio / erro) usados em toda tela.

export function Carregando({ texto = "Carregando…" }: { texto?: string }) {
  return (
    <div className="mx-auto flex max-w-3xl flex-1 items-center justify-center p-8">
      <p className="text-sm text-muted-foreground">{texto}</p>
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
    <div className="rounded-xl border border-dashed border-border p-6 text-center">
      <p className="font-medium">{titulo}</p>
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
    <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6">
      <p className="font-medium text-destructive">{titulo}</p>
      {detalhe ? (
        <p className="mt-1 break-words text-sm text-destructive/80">{detalhe}</p>
      ) : null}
    </div>
  );
}
