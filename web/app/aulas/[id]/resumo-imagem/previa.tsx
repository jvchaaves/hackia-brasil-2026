"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

/** Na tela do aluno o cartão de 1080 px é reduzido (zoom) para caber; a captura usa o tamanho real. */
export function PreviaCartao({ children }: { children: ReactNode }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | null>(null);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setZoom(Math.min(1, el.clientWidth / 1080));
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <div ref={caixa} className="w-full min-w-0 overflow-hidden">
      <div className="rs-previa mx-auto" style={{ "--rs-zoom": zoom ?? 0 } as CSSProperties} data-medido={zoom !== null}>
        {children}
      </div>
    </div>
  );
}
