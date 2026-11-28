"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { LARGURA } from "@/src/quadro/estado";
import { Quadro } from "@/src/quadro/Quadro";
import type { EstadoQuadro } from "@/src/quadro/tipos";

/**
 * Uma folha do caderno: o mesmo <Quadro> 1280×720 da chamada, reduzido com `zoom`
 * para caber na largura da tela. Na impressão, caderno.css fixa o zoom da página A4.
 */
export function FolhaCaderno({ estado, numero, total }: { estado: EstadoQuadro; numero: number; total: number }) {
  const caixa = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState<number | null>(null);

  useEffect(() => {
    const el = caixa.current;
    if (!el) return;
    const medir = () => setZoom(Math.min(1, el.clientWidth / LARGURA));
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return (
    <figure className="caderno-folha" aria-label={`Folha ${numero} de ${total}`}>
      <div ref={caixa} className="caderno-caixa">
        <div className="caderno-zoom" style={{ "--zoom-tela": zoom ?? 0 } as CSSProperties} data-medido={zoom !== null}>
          <Quadro estado={estado} />
        </div>
      </div>
      <figcaption className="caderno-legenda">
        Folha {numero} de {total}
      </figcaption>
    </figure>
  );
}
