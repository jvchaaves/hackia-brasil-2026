// T16 · Tópicos da aula com o instante (spec 06/07). O instante linka para a
// âncora `ms-<instante_ms>` da fala na transcrição — a rolagem é nativa.
import { formatarInstante, type Topico } from "./artefatos";

export function Topicos({ topicos }: { topicos: Topico[] }) {
  if (topicos.length === 0) return null;
  return (
    <ol className="flex flex-col gap-2">
      {topicos.map((t, i) => (
        <li key={i} className="rounded-lg border border-border px-4 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <p className="font-medium">{t.titulo}</p>
            {t.instante_ms != null ? (
              <a
                href={`#ms-${t.instante_ms}`}
                className="shrink-0 font-mono text-xs text-primary hover:underline"
                title="Ir para esse momento na transcrição"
              >
                {formatarInstante(t.instante_ms)}
              </a>
            ) : null}
          </div>
          {t.descricao ? (
            <p className="mt-1 text-sm text-muted-foreground">{t.descricao}</p>
          ) : null}
          {t.fala?.texto ? (
            <p className="mt-1 border-l-2 border-border pl-2 text-xs italic text-muted-foreground">
              “{t.fala.texto}”
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
