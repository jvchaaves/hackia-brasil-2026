"use client";

import { useEffect, useId, useRef, type CSSProperties } from "react";
import type { EstadoMascote } from "./tipos";
import "./mascote.css";

// Classes de mascote.css (prefixo msc-). CSS global: a regra turbopack "*.css" do next.config desliga os CSS Modules.
const s = new Proxy({} as Record<string, string>, { get: (_, k) => `msc-${String(k)}` });

interface Props {
  estado: EstadoMascote;
  /** Lido a cada quadro (requestAnimationFrame); 0 = bico fechado, 1 = aberto. */
  obterBoca?: () => number;
  tamanho?: number;
  menosEstimulo?: boolean;
}

/** Acima deste tamanho o mascote é a câmera do bot (/tutor/<aula>) e veste o palco de 1280×720. */
const TAMANHO_PALCO = 400;

/** A coruja tutora (ilustração em feltro, fundo já removido). O exportador troca por base64 nos SVGs avulsos. */
export const IMAGEM_TUTOR = "/mascote/tutor-base.png";

/** Partículas da comemoração: direção (dx, dy) a partir do rosto, cor e forma. */
const PARTICULAS: { dx: number; dy: number; cor: string; estrela?: boolean }[] = [
  { dx: -150, dy: -110, cor: "marca", estrela: true },
  { dx: 150, dy: -120, cor: "marca", estrela: true },
  { dx: -180, dy: 0, cor: "azul" },
  { dx: 180, dy: 10, cor: "vermelha" },
  { dx: -95, dy: -165, cor: "laranja" },
  { dx: 100, dy: -170, cor: "verde" },
  { dx: -165, dy: 90, cor: "verde" },
  { dx: 170, dy: 95, cor: "azul", estrela: true },
];
const ESTRELA = "M0 -11 L3 -3 L11 0 L3 3 L0 11 L-3 3 L-11 0 L-3 -3 Z";

/**
 * Bico medido na imagem (coordenadas do viewBox 400×400). O de cima vai do alto (200,157) aos cantos
 * (176.5,178.5)/(223,178.5) e desce em V até a ponta (200,191.8). A mandíbula de baixo vai da linha da boca
 * até a base em y≈199.6. As duas peças são recortes da própria imagem: a textura de feltro fica idêntica.
 */
const BICO_CIMA =
  "M200 156.8 C 208 156.8 212 162 215 168 C 218 173 221 176 223.2 178.5 C 221 181.5 216 183.5 211 185.5 " +
  "C 206 187.5 203 190 200 191.8 C 197 190 194 187.5 189 185.5 C 184 183.5 179 181.5 176.8 178.5 " +
  "C 179 176 182 173 185 168 C 188 162 192 156.8 200 156.8 Z";
const MANDIBULA =
  "M177.6 178.6 C 180.5 180.6 184 182.5 187.5 184 C 192 186 196 188.5 200 190.8 C 204 188.5 208 186 212.5 184 " +
  "C 216 182.5 219.5 180.6 222.4 178.6 C 222 183 220.2 187.2 217 191 C 213 195.2 207 198.8 200 199 " +
  "C 193 198.8 187 195.2 183 191 C 179.8 187.2 178 183 177.6 178.6 Z";

/**
 * O tutor: a coruja de feltro de moletom azul-petróleo (imagem), com a mandíbula de baixo em SVG articulada
 * pelo volume da voz. Os estados mudam postura (transforms CSS leves), aura e elementos em volta.
 * Nada de filtro SVG: o bot do Recall roda a 15 fps e sem GPU.
 * Reserva sem Rive: a interface (estado + boca) continua a mesma no Rive.
 */
export function MascoteSvg({ estado, obterBoca, tamanho = 560, menosEstimulo }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  const mandibula = useRef<SVGGElement>(null);
  const interior = useRef<SVGPathElement>(null);

  // Bico articulado pelo volume. Sem áudio chegando (volume ~0) no estado "falando",
  // um movimento de fala suave e contínuo, para o bico nunca ficar travado enquanto o tutor fala.
  useEffect(() => {
    const baixo = mandibula.current, boca = interior.current;
    if (!baixo || !boca) return;
    const aplicar = (v: number) => {
      baixo.style.transform = `translateY(${(v * 10).toFixed(2)}px)`;
      boca.style.opacity = v > 0.02 ? "1" : "0";
    };
    if (estado !== "falando") { aplicar(0); return; }
    let raf = 0;
    const inicio = performance.now();
    const laco = (agora: number) => {
      let v = obterBoca?.() ?? 0;
      if (v < 0.05) {
        const t = (agora - inicio) / 1000;
        const viva = 0.3 + 0.2 * Math.sin(t * 10.5) * (0.55 + 0.45 * Math.sin(t * 2.3));
        v = Math.max(v, menosEstimulo ? viva * 0.6 : viva);
      }
      aplicar(Math.min(1, v));
      raf = requestAnimationFrame(laco);
    };
    raf = requestAnimationFrame(laco);
    return () => cancelAnimationFrame(raf);
  }, [obterBoca, estado, menosEstimulo]);

  return (
    <svg
      viewBox="0 0 400 400"
      width={tamanho}
      height={tamanho}
      className={`${s.mascote} ${menosEstimulo ? s.calmo : ""}`}
      data-estado={estado}
      data-palco={tamanho >= TAMANHO_PALCO ? "" : undefined}
      role="img"
      aria-label={`tutor coruja: ${estado}`}
    >
      <defs>
        <radialGradient id={`aura${id}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" className={s.auraCentro} />
          <stop offset="55%" className={s.auraMeio} />
          <stop offset="100%" className={s.auraBorda} />
        </radialGradient>
        <clipPath id={`recorteBicoCima${id}`}><path d={BICO_CIMA} /></clipPath>
        <clipPath id={`recorteMandibula${id}`}><path d={MANDIBULA} /></clipPath>
        <radialGradient id={`boca${id}`} cx="50%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#8e3527" />
          <stop offset="100%" stopColor="#4a1810" />
        </radialGradient>
      </defs>

      {/* aura do estado (cor sutil atrás do personagem) */}
      <circle cx={200} cy={190} r={196} fill={`url(#aura${id})`} className={s.aura} />

      <g className={s.corpo}>
        <image href={IMAGEM_TUTOR} x={0} y={0} width={400} height={400} preserveAspectRatio="xMidYMid meet" className={s.ilustracao} />

        {/* bico (só no "falando"): o interior escuro cobre o bico de baixo original; a mandíbula, recortada da
            própria imagem, desce pelo volume; o bico de cima, também recortado, fica por cima dela */}
        <g className={s.bocaFala}>
          <path ref={interior} d={MANDIBULA} fill={`url(#boca${id})`} className={s.bocaInterior} />
          <g ref={mandibula} className={s.mandibula}>
            <image href={IMAGEM_TUTOR} x={0} y={0} width={400} height={400} clipPath={`url(#recorteMandibula${id})`} />
          </g>
          <image href={IMAGEM_TUTOR} x={0} y={0} width={400} height={400} clipPath={`url(#recorteBicoCima${id})`} />
        </g>
      </g>

      {/* ouvindo: ondas chegando do lado em que ele se inclina */}
      <g className={s.ondas}>
        <path d="M322 140 q14 20 0 40" className={s.onda} />
        <path d="M340 128 q24 32 0 64" className={s.onda} />
        <path d="M358 116 q34 44 0 88" className={s.onda} />
      </g>

      {/* pensando: balão com três pontinhos (do lado oposto à inclinação) */}
      <g className={s.pensamento}>
        <circle cx={76} cy={36} r={5} />
        <circle cx={60} cy={18} r={7.5} />
        <ellipse cx={30} cy={-8} rx={40} ry={26} />
        <circle cx={14} cy={-8} r={5.5} className={s.ponto} />
        <circle cx={30} cy={-8} r={5.5} className={s.ponto} />
        <circle cx={46} cy={-8} r={5.5} className={s.ponto} />
      </g>

      {/* comemorando: estrelas e confete saindo do rosto (uma vez, < 1 s) */}
      <g className={s.particulas}>
        {PARTICULAS.map((p, i) => (
          <g key={i} transform="translate(200 160)">
            <g className={s.particula} style={{ "--dx": `${p.dx}px`, "--dy": `${p.dy}px`, "--i": i } as CSSProperties}>
              {p.estrela
                ? <path d={ESTRELA} className={s[`cor_${p.cor}`]} />
                : <rect x={-5} y={-8} width={10} height={16} rx={2} className={s[`cor_${p.cor}`]} />}
            </g>
          </g>
        ))}
      </g>

      {/* cuidado: um coração pequeno e parado, sem nada chamativo */}
      <path d="M58 140 c -9 -14 -30 -6 -24 10 c 4 10 24 22 24 22 c 0 0 20 -12 24 -22 c 6 -16 -15 -24 -24 -10 Z" className={s.coracao} />
    </svg>
  );
}
