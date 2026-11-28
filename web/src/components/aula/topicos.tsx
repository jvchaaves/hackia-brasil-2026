// T16 · Tópicos da aula com o instante (spec 06/07). O instante linka para a
// âncora `ms-<instante_ms>` da fala na transcrição — a rolagem é nativa.
// T23: cartões numerados, instante em pill clicável (web/DESIGN.md).
import { formatarInstante, type Topico } from "./artefatos";

export function Topicos({ topicos }: { topicos: Topico[] }) {
  if (topicos.length === 0) return null;
  return (
    <ol className="flex flex-col gap-2">
      {topicos.map((t, i) => (
        <li
          key={i}
          className="rounded-xl border border-border bg-background px-4 py-3 transition-colors hover:border-tutor-azul/40"
        >
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-semibold">
              <span
                className="mr-2 inline-flex size-5 items-center justify-center rounded-full bg-tutor-lilas-fundo text-[0.7rem] font-bold text-tutor-azul-forte"
                aria-hidden
              >
                {i + 1}
              </span>
              {t.titulo}
            </p>
            {t.instante_ms != null ? (
              <a
                href={`#ms-${t.instante_ms}`}
                className="selo shrink-0 bg-tutor-lilas-fundo font-mono text-tutor-azul-forte transition-colors hover:bg-tutor-lilas"
                title="Ir para esse momento na transcrição"
              >
                {formatarInstante(t.instante_ms)}
              </a>
            ) : null}
          </div>
          {t.descricao ? (
            <p className="mt-1 pl-7 text-sm text-muted-foreground">
              {t.descricao}
            </p>
          ) : null}
          {t.fala?.texto ? (
            <p className="mt-1 ml-7 border-l-2 border-tutor-teal pl-2 text-xs italic text-muted-foreground">
              “{t.fala.texto}”
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
