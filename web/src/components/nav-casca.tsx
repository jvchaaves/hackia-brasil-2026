"use client";

import { useEffect, useRef } from "react";

// Topo fixo: marca `data-rolado` quando a página sai do topo (o CSS cuida da
// sombra e do encolhimento). Um listener passivo com rAF, sem re-render.
export function CascaTopo({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    let quadro = 0;
    const medir = () => {
      quadro = 0;
      ref.current?.toggleAttribute("data-rolado", window.scrollY > 8);
    };
    const aoRolar = () => {
      if (!quadro) quadro = requestAnimationFrame(medir);
    };
    medir();
    window.addEventListener("scroll", aoRolar, { passive: true });
    return () => {
      window.removeEventListener("scroll", aoRolar);
      cancelAnimationFrame(quadro);
    };
  }, []);
  return (
    <header
      ref={ref}
      className="topo-flutuante group/topo pointer-events-none sticky top-0 z-30 px-2.5 pt-2.5 sm:px-4 sm:pt-3"
    >
      {children}
    </header>
  );
}
