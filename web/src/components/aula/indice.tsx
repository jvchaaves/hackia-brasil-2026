"use client";

// Índice fixo da tela da aula: chips que levam a cada seção e acompanham a
// rolagem (a seção visível fica destacada).
import { useEffect, useRef, useState } from "react";
import { MessagesSquare } from "lucide-react";

export type ItemIndice = { id: string; rotulo: string };

export function IndiceAula({
  itens,
  atalhoConversa,
}: {
  itens: ItemIndice[];
  /** id da seção do chat: mostra o botão flutuante "Perguntar" no celular. */
  atalhoConversa?: string;
}) {
  const [atual, setAtual] = useState(itens[0]?.id);
  const listaRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const alvos = itens
      .map((i) => document.getElementById(i.id))
      .filter((el): el is HTMLElement => el !== null);
    const obs = new IntersectionObserver(
      (entradas) => {
        const visiveis = entradas
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visiveis[0]) setAtual(visiveis[0].target.id);
      },
      { rootMargin: "-120px 0px -55% 0px" },
    );
    alvos.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [itens]);

  useEffect(() => {
    const chip = listaRef.current?.querySelector<HTMLElement>(
      `[data-id="${atual}"]`,
    );
    chip?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [atual]);

  return (
    <>
      <nav
        aria-label="Seções da aula"
        className="sticky top-[calc(var(--topo)-1px)] z-20 -mx-4 bg-background/85 px-4 py-2 backdrop-blur-md sm:mx-0 sm:rounded-full sm:border sm:border-border sm:px-2 sm:py-1.5"
      >
        <ul
          ref={listaRef}
          className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {itens.map((i) => (
            <li key={i.id} data-id={i.id} className="shrink-0">
              <a
                href={`#${i.id}`}
                aria-current={atual === i.id ? "location" : undefined}
                className={`block rounded-full px-3 py-1.5 text-sm font-semibold whitespace-nowrap transition-colors ${
                  atual === i.id
                    ? "bg-tinta text-white"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {atual === i.id ? (
                  <span
                    className="mr-1.5 inline-block size-1.5 -translate-y-px rounded-full bg-urucum align-middle"
                    aria-hidden
                  />
                ) : null}
                {i.rotulo}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {atalhoConversa && atual !== atalhoConversa ? (
        <a
          href={`#${atalhoConversa}`}
          className="surgir fixed right-4 bottom-[calc(6.25rem+env(safe-area-inset-bottom))] z-20 inline-flex items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-bold text-primary-foreground shadow-[0_10px_24px_rgb(71_110_228/0.4)] transition-transform hover:scale-105 active:scale-95 md:bottom-6 lg:hidden"
        >
          <MessagesSquare className="size-5" aria-hidden /> Perguntar
        </a>
      ) : null}
    </>
  );
}
