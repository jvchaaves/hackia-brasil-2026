"use client";

// T16 · Transcrição pesquisável (spec 07): filtro client-side por texto.
// Cada fala tem id `ms-<instante_ms>` — os tópicos linkam para esse âncora e
// o navegador rola até o trecho (destaque via variante `target:` do Tailwind).
import { useMemo, useState } from "react";
import { formatarInstante, type Fala } from "./artefatos";

function rotuloQuem(quem: string): string {
  const q = quem.toLowerCase();
  if (q === "aluno") return "Você";
  if (q === "tutor") return "Tutor";
  return quem || "—";
}

export function Transcricao({ falas }: { falas: Fala[] }) {
  const [filtro, setFiltro] = useState("");
  const filtradas = useMemo(() => {
    const f = filtro.trim().toLowerCase();
    if (!f) return falas;
    return falas.filter((x) => x.texto.toLowerCase().includes(f));
  }, [falas, filtro]);

  return (
    <div className="flex flex-col gap-3">
      <input
        type="search"
        value={filtro}
        onChange={(e) => setFiltro(e.target.value)}
        placeholder="Buscar na transcrição…"
        aria-label="Buscar na transcrição"
        className="h-9 w-full rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {filtradas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {falas.length === 0
            ? "Ainda não temos a transcrição desta aula."
            : "Nenhum trecho com esse texto."}
        </p>
      ) : (
        <ol className="flex max-h-[28rem] flex-col gap-1.5 overflow-y-auto pr-1">
          {filtradas.map((f, i) => (
            <li
              key={`${f.instante_ms ?? "x"}-${i}`}
              id={f.instante_ms != null ? `ms-${f.instante_ms}` : undefined}
              className="scroll-mt-24 rounded-md px-2 py-1 text-sm target:bg-amber-100 target:outline target:outline-amber-300 dark:target:bg-amber-900/30 dark:target:outline-amber-700"
            >
              <span className="mr-2 font-mono text-xs text-muted-foreground">
                {formatarInstante(f.instante_ms)}
              </span>
              <span
                className={`mr-1.5 font-medium ${
                  f.quem === "aluno" ? "text-blue-700 dark:text-blue-300" : ""
                }`}
              >
                {rotuloQuem(f.quem)}:
              </span>
              {f.texto}
            </li>
          ))}
        </ol>
      )}
      {filtro.trim() && filtradas.length > 0 ? (
        <p className="text-xs text-muted-foreground">
          {filtradas.length} de {falas.length} falas
        </p>
      ) : null}
    </div>
  );
}
