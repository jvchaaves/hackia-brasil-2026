"use client";

// Fallback global de erro: a IA ou o banco falharem não pode derrubar a demo.
export default function Error({ error }: { error: Error & { digest?: string } }) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
      <h1 className="text-xl font-semibold">Algo deu errado</h1>
      <p className="max-w-md break-words text-sm text-muted-foreground">
        {error.message || "Erro inesperado."}
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="rounded-lg border border-border px-4 py-2 text-sm hover:bg-muted"
      >
        Tentar de novo
      </button>
    </main>
  );
}
