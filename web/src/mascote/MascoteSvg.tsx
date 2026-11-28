"use client";

import { useEffect, useRef } from "react";
import type { EstadoMascote } from "./tipos";
import "./mascote.css";

// Classes de mascote.css (prefixo msc-). CSS global: a regra turbopack "*.css" do next.config desliga os CSS Modules.
const s = new Proxy({} as Record<string, string>, { get: (_, k) => `msc-${String(k)}` });

interface Props {
  estado: EstadoMascote;
  /** Lido a cada quadro (requestAnimationFrame); 0 = boca fechada, 1 = aberta. */
  obterBoca?: () => number;
  tamanho?: number;
  menosEstimulo?: boolean;
}

/**
 * Reserva sem Rive (spec 09): personagem PROVISÓRIO em SVG, estados por classe CSS.
 * O desenho final é do Marcello (M4); a interface (estado + boca) continua a mesma no Rive.
 */
export function MascoteSvg({ estado, obterBoca, tamanho = 560, menosEstimulo }: Props) {
  const boca = useRef<SVGEllipseElement>(null);

  useEffect(() => {
    if (!obterBoca) return;
    let raf = 0;
    const laco = () => {
      const v = obterBoca();
      if (boca.current) boca.current.style.transform = `scaleY(${0.08 + 0.92 * v}) scaleX(${0.85 + 0.15 * v})`;
      raf = requestAnimationFrame(laco);
    };
    raf = requestAnimationFrame(laco);
    return () => cancelAnimationFrame(raf);
  }, [obterBoca]);

  return (
    <svg viewBox="0 0 400 400" width={tamanho} height={tamanho} className={`${s.mascote} ${menosEstimulo ? s.calmo : ""}`} data-estado={estado} role="img" aria-label={`mascote: ${estado}`}>
      <defs>
        <radialGradient id="brilho-mascote" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="var(--mascote-claro)" />
          <stop offset="100%" stopColor="var(--mascote-cor)" />
        </radialGradient>
      </defs>
      <g className={s.corpo}>
        <ellipse cx={200} cy={372} rx={110} ry={12} className={s.sombra} />
        <g className={s.cabeca}>
          {/* marca própria provisória: faísca de "ideia" no topo */}
          <path d="M200 38 l10 26 l26 10 l-26 10 l-10 26 l-10 -26 l-26 -10 l26 -10 z" className={s.marca} />
          <rect x={70} y={92} width={260} height={260} rx={110} fill="url(#brilho-mascote)" className={s.rosto} />
          <ellipse cx={130} cy={262} rx={22} ry={12} className={s.bochecha} />
          <ellipse cx={270} cy={262} rx={22} ry={12} className={s.bochecha} />
          <g className={s.sobrancelhas}>
            <path d="M128 172 q22 -12 44 0" />
            <path d="M228 172 q22 -12 44 0" />
          </g>
          <g className={s.olhos}>
            <ellipse cx={150} cy={214} rx={17} ry={24} />
            <ellipse cx={250} cy={214} rx={17} ry={24} />
            <circle cx={156} cy={204} r={5} className={s.reflexo} />
            <circle cx={256} cy={204} r={5} className={s.reflexo} />
          </g>
          <path d="M172 276 q28 26 56 0" className={s.sorriso} />
          <ellipse ref={boca} cx={200} cy={284} rx={30} ry={24} className={s.bocaAberta} />
        </g>
        <g className={s.brilhos}>
          <path d="M70 90 l6 14 l14 6 l-14 6 l-6 14 l-6 -14 l-14 -6 l14 -6 z" />
          <path d="M330 120 l5 11 l11 5 l-11 5 l-5 11 l-5 -11 l-11 -5 l11 -5 z" />
          <path d="M342 260 l4 9 l9 4 l-9 4 l-4 9 l-4 -9 l-9 -4 l9 -4 z" />
        </g>
      </g>
    </svg>
  );
}
