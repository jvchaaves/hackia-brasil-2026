// T16/T31 · Slides de revisão (spec 06/07). O artefato `slides` traz HTML gerado pelo
// pós-aula com marcadores `<div data-desenho="ID">` apontando para `elementos` (D15).
// Renderizado em React, sem iframe: o HTML passa por `sanitizarHtml` (allowlist de tags,
// sem atributos) e cada marcador vira o desenho real do quadro (<DesenhoNoSlide>, que usa
// o renderer do Marcello). Elemento no formato antigo (conteúdo em texto) vira cartão de texto.
// Componente servidor: é daqui que vêm as fontes do quadro (next/font só em servidor).
import { classesFontes } from "@/src/quadro/fontes";
import { partesDoSlide, type Slides as SlidesTipo } from "./artefatos";
import { DesenhoNoSlide } from "./desenho-slide";

const ESTILO_HTML =
  "text-[0.95rem] leading-relaxed [&_h1]:mb-3 [&_h1]:text-xl [&_h1]:font-semibold [&_h2]:mb-3 [&_h2]:text-xl [&_h2]:font-semibold " +
  "[&_h3]:mb-2 [&_h3]:font-semibold [&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5";

export function Slides({ dados }: { dados: SlidesTipo }) {
  if (dados.slides.length === 0) return null;
  return (
    <>
      {dados.slides.length > 1 ? (
        <p className="mb-2 text-xs font-medium text-muted-foreground">
          {dados.slides.length} slides · arraste para o lado para ver os próximos →
        </p>
      ) : null}
      <ol className={`flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 ${classesFontes}`}>
        {dados.slides.map((s, i) => (
          <li
            key={i}
            className="flex w-[min(32rem,85vw)] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-border bg-background"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border bg-tutor-lilas-fundo/40 px-4 py-2 text-sm font-semibold">
              <span className="truncate">{s.titulo || `Slide ${i + 1}`}</span>
              <span className="selo shrink-0 bg-card text-muted-foreground">
                {i + 1}/{dados.slides.length}
              </span>
            </div>
            <div className="min-h-[18rem] flex-1 bg-white px-5 py-4 text-zinc-900">
              {partesDoSlide(s, dados.elementos).map((p, j) =>
                p.tipo === "html" ? (
                  <div key={j} className={ESTILO_HTML} dangerouslySetInnerHTML={{ __html: p.html }} />
                ) : p.tipo === "desenho" ? (
                  <DesenhoNoSlide key={j} elemento={p.elemento} />
                ) : (
                  <div key={j} className="my-3 rounded-xl border-[1.5px] border-dashed border-zinc-400 bg-zinc-50 px-3 py-2.5">
                    <span className="text-[0.7rem] uppercase tracking-wider text-zinc-500">{p.rotulo}</span>
                    <p className="mt-1 font-mono text-sm">{p.texto}</p>
                  </div>
                ),
              )}
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
