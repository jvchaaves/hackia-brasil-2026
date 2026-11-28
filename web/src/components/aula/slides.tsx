// T16 · Slides de revisão (spec 06/07). O artefato `slides` é HTML gerado pelo
// pós-aula; renderizado em <iframe srcdoc> com `sandbox` vazio — scripts não
// rodam, então o HTML não precisa de sanitização pesada.
import { docSlide, type Slides as SlidesTipo } from "./artefatos";

export function Slides({ dados }: { dados: SlidesTipo }) {
  if (dados.slides.length === 0) return null;
  return (
    <ol className="flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2">
      {dados.slides.map((s, i) => (
        <li
          key={i}
          className="w-[min(32rem,85vw)] shrink-0 snap-start overflow-hidden rounded-xl border border-border bg-background"
        >
          <div className="border-b border-border px-4 py-2 text-sm font-medium">
            {s.titulo || `Slide ${i + 1}`}
            <span className="ml-2 text-xs font-normal text-muted-foreground">
              {i + 1}/{dados.slides.length}
            </span>
          </div>
          <iframe
            title={s.titulo || `Slide ${i + 1}`}
            sandbox=""
            srcDoc={docSlide(s, dados.elementos)}
            className="aspect-video w-full"
          />
        </li>
      ))}
    </ol>
  );
}
