"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import {
  animacaoDaCamada,
  TRANSICAO_CENARIO_MS,
  trocarCenario,
  type AnimacaoCamada,
  type CamadaCenario,
  type Fundo,
} from "./tipos";

/**
 * Fundos de escola atrás da coruja na câmera do bot (/tutor/<aula>), 1280×720. O padrão vem de `?fundo=`;
 * depois, o agente troca pelo evento `{ "tipo": "cenario", "fundo": ... }` do tópico `mascote` (matéria da aula).
 * Um SVG parado, sem filtro: o bot roda a 15 fps e sem GPU. A única animação é o crossfade da troca (opacidade).
 * O "desfoque" é de desenho:
 * contraste baixo, nada de traço fino duro, tinta de giz/caneta fraca e uma névoa clara atrás do mascote.
 * Fica atrás do mascote por `z-index: -1` (o palco precisa de `isolation: isolate`); as mesas do quadro branco
 * e da biblioteca ficam na frente (`z-index: 1`), em baixo, cobrindo só o fim do busto.
 */
const LARGURA = 1280;
const ALTURA = 720;

/** Névoa clara atrás da coruja: separa o personagem do fundo sem filtro. Cada fundo usa ids próprios:
 * no crossfade dois fundos ficam na página juntos, e `url(#id)` repetido pegaria o gradiente do outro. */
function Nevoa({ id, cor, forca }: { id: string; cor: string; forca: number }) {
  return (
    <>
      <radialGradient id={id} cx="640" cy="370" r="470" gradientUnits="userSpaceOnUse">
        <stop offset="0" stopColor={cor} stopOpacity={forca} />
        <stop offset="0.6" stopColor={cor} stopOpacity={forca * 0.45} />
        <stop offset="1" stopColor={cor} stopOpacity={0} />
      </radialGradient>
      <rect width={LARGURA} height={ALTURA} fill={`url(#${id})`} />
    </>
  );
}

const GIZ = "#f4f1e6";
const LETRA_GIZ = { fontFamily: 'var(--qd-fonte-titulo, "Comic Sans MS", "Chalkboard SE", cursive)' };

/** (1) Lousa verde de giz com fórmulas e desenhos fracos nas laterais, longe do rosto. */
function Lousa() {
  return (
    <>
      <defs>
        <linearGradient id="fs-parede-lousa" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ece4d2" />
          <stop offset="1" stopColor="#ddd2bb" />
        </linearGradient>
        <linearGradient id="fs-lousa" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#3e6152" />
          <stop offset="1" stopColor="#30503f" />
        </linearGradient>
        <radialGradient id="fs-po">
          <stop offset="0" stopColor="#ffffff" stopOpacity={0.07} />
          <stop offset="1" stopColor="#ffffff" stopOpacity={0} />
        </radialGradient>
      </defs>
      <rect width={LARGURA} height={ALTURA} fill="url(#fs-parede-lousa)" />
      {/* moldura de madeira, lousa (desce até onde o busto termina de esmaecer), calha do giz */}
      <rect x={62} y={30} width={1156} height={622} rx={16} fill="#a4825c" />
      <rect x={80} y={48} width={1120} height={590} rx={8} fill="url(#fs-lousa)" />
      <rect x={44} y={640} width={1192} height={20} rx={6} fill="#8f6f4d" />
      <rect x={180} y={632} width={44} height={10} rx={5} fill="#f2eee2" opacity={0.85} />
      <rect x={244} y={633} width={30} height={9} rx={4.5} fill="#f6dd8a" opacity={0.85} />
      <rect x={1040} y={628} width={70} height={14} rx={4} fill="#6b5a48" />
      {/* poeira de giz apagado */}
      <g fill="url(#fs-po)">
        <ellipse cx={470} cy={190} rx={220} ry={60} />
        <ellipse cx={840} cy={480} rx={240} ry={70} />
        <ellipse cx={1050} cy={100} rx={160} ry={40} />
        <ellipse cx={230} cy={470} rx={170} ry={56} />
      </g>
      {/* desenhos de giz (fracos) */}
      <g fill="none" stroke={GIZ} strokeWidth={3.5} strokeLinecap="round" strokeLinejoin="round" opacity={0.16}>
        <path d="M122 330 L122 212 L292 330 Z" />
        <path d="M122 308 h22 v22" />
        <path d="M118 532 H330 M150 552 V398" />
        <path d="M172 420 Q236 620 304 420" />
        <circle cx={1064} cy={360} r={70} />
        <path d="M1064 360 L1128 334" />
        <path d="M952 474 q44 -34 92 -4 m-14 -14 l14 14 l-20 6" />
      </g>
      <g fill={GIZ} opacity={0.13} style={LETRA_GIZ}>
        <text x={110} y={150} fontSize={40}>a² + b² = c²</text>
        <text x={936} y={150} fontSize={38}>f(x) = 2x + 1</text>
        <text x={1004} y={228} fontSize={32}>π ≈ 3,14</text>
        <text x={970} y={546} fontSize={32}>√49 = 7</text>
      </g>
      <Nevoa id="fs-nevoa-lousa" cor="#f3eedd" forca={0.2} />
    </>
  );
}

/** (2) Sala de aula: quadro branco com rabiscos de caneta fracos e a mesa do professor embaixo. */
function QuadroBranco() {
  const onda = (y: number, n: number) => `M196 ${y} c 15 -12 30 12 45 0${" s 30 12 45 0".repeat(n)}`;
  return (
    <>
      <defs>
        <linearGradient id="fs-parede-qb" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#eef1f5" />
          <stop offset="1" stopColor="#dfe5ec" />
        </linearGradient>
        <linearGradient id="fs-quadro" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#eef2f7" />
        </linearGradient>
      </defs>
      <rect width={LARGURA} height={ALTURA} fill="url(#fs-parede-qb)" />
      {/* quadro branco, moldura de alumínio, brilho, calha com canetas e apagador */}
      <rect x={150} y={50} width={980} height={446} rx={10} fill="url(#fs-quadro)" stroke="#c7ced8" strokeWidth={12} />
      <path d="M760 56 L900 56 L640 490 L500 490 Z" fill="#ffffff" opacity={0.45} />
      <rect x={196} y={496} width={888} height={12} rx={6} fill="#b8c0ca" />
      <rect x={300} y={486} width={52} height={10} rx={5} fill="#5d7fd6" opacity={0.75} />
      <rect x={364} y={486} width={52} height={10} rx={5} fill="#d97b73" opacity={0.75} />
      <rect x={428} y={486} width={52} height={10} rx={5} fill="#5c6878" opacity={0.75} />
      <rect x={910} y={478} width={74} height={18} rx={4} fill="#7c8592" />
      {/* rabiscos de caneta (fracos) e marcas apagadas */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={4}>
        <g stroke="#2458c6" opacity={0.16}>
          <path d={onda(112, 4)} />
          <path d={onda(160, 3)} />
          <path d={onda(208, 4)} />
          <path d={onda(256, 2)} />
        </g>
        <g stroke="#d23c32" opacity={0.15}>
          <circle cx={1014} cy={150} r={42} />
          <path d="M196 290 h150" />
        </g>
        <g stroke="#23825a" opacity={0.16}>
          <path d="M950 440 V320 M950 440 H1084" />
          <path d="M974 440 v-40 M1006 440 v-70 M1038 440 v-55 M1070 440 v-95" strokeWidth={12} />
        </g>
        <path d="M560 380 q120 -40 260 -6" stroke="#8a94a2" strokeWidth={26} opacity={0.05} />
      </g>
      <Nevoa id="fs-nevoa-qb" cor="#ffffff" forca={0.45} />
    </>
  );
}

/** Frente do (2): a mesa do professor fica na frente da coruja e esconde o fim do busto. */
function MesaProfessor() {
  return (
    <>
      {/* tampo em perspectiva, borda e frente */}
      <path d="M40 598 L1240 598 L1280 640 L0 640 Z" fill="#c99c6c" />
      <rect y={640} width={LARGURA} height={16} fill="#b0835a" />
      <rect y={656} width={LARGURA} height={64} fill="#a27851" />
      <path d="M400 670 H880" stroke="#8f6643" strokeWidth={3} opacity={0.6} />
      {/* em cima da mesa, nas pontas: pilha de livros e caneca de lápis */}
      <rect x={104} y={572} width={170} height={26} rx={4} fill="#6f9a96" />
      <rect x={118} y={550} width={150} height={22} rx={4} fill="#c7a15e" />
      <rect x={112} y={530} width={160} height={20} rx={4} fill="#8c96c8" />
      <path d="M1040 540 h62 l-6 58 h-50 Z" fill="#e3d6bd" />
      <path d="M1052 540 l-8 -46 M1068 540 l4 -54 M1086 540 l14 -40" stroke="#d2a24a" strokeWidth={7} strokeLinecap="round" />
    </>
  );
}

/** (3) Tela de projeção com moldura escura e um slide genérico bem fraco (formas, nenhum texto). */
function Projetor() {
  const topicos = [0, 1, 2, 3];
  const barras = [
    { x: 940, h: 80, cor: "#77C7C1" },
    { x: 982, h: 130, cor: "#FFBD44" },
    { x: 1024, h: 104, cor: "#77C7C1" },
    { x: 1066, h: 168, cor: "#FFBD44" },
  ];
  return (
    <>
      <defs>
        <linearGradient id="fs-parede-proj" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#dde2ea" />
          <stop offset="1" stopColor="#c9d0db" />
        </linearGradient>
        <radialGradient id="fs-luz" cx="640" cy="330" r="560" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#e9eef7" />
        </radialGradient>
        <radialGradient id="fs-sombra" cx="640" cy="360" r="760" gradientUnits="userSpaceOnUse">
          <stop offset="0.6" stopColor="#28324a" stopOpacity={0} />
          <stop offset="1" stopColor="#28324a" stopOpacity={0.22} />
        </radialGradient>
      </defs>
      <rect width={LARGURA} height={ALTURA} fill="url(#fs-parede-proj)" />
      {/* caixa da tela, tela com borda preta, barra de peso embaixo */}
      <rect x={108} y={30} width={1064} height={26} rx={13} fill="#6f7884" />
      <rect x={146} y={56} width={988} height={576} fill="url(#fs-luz)" stroke="#3b4450" strokeWidth={12} />
      <rect x={136} y={630} width={1008} height={14} rx={7} fill="#7d8794" />
      {/* slide fraco: barra de título, tópicos, gráfico de barras e paginação */}
      <rect x={206} y={110} width={380} height={30} rx={15} fill="#476EE4" opacity={0.2} />
      <rect x={206} y={156} width={240} height={14} rx={7} fill="#597080" opacity={0.13} />
      {topicos.map((i) => (
        <g key={i} opacity={0.16}>
          <circle cx={214} cy={238 + i * 58} r={8} fill="#476EE4" />
          <rect x={236} y={231 + i * 58} width={[150, 120, 160, 100][i]} height={14} rx={7} fill="#597080" />
        </g>
      ))}
      <g opacity={0.3}>
        {barras.map((b) => <rect key={b.x} x={b.x} y={470 - b.h} width={28} height={b.h} rx={4} fill={b.cor} />)}
      </g>
      <path d="M924 300 V472 H1108" fill="none" stroke="#597080" strokeWidth={4} strokeLinecap="round" opacity={0.2} />
      <g fill="#597080" opacity={0.18}>
        <circle cx={1040} cy={580} r={5} />
        <circle cx={1058} cy={580} r={5} />
        <circle cx={1076} cy={580} r={5} opacity={0.5} />
      </g>
      <rect width={LARGURA} height={ALTURA} fill="url(#fs-sombra)" />
      <Nevoa id="fs-nevoa-proj" cor="#ffffff" forca={0.35} />
    </>
  );
}

/** Lombadas da estante, geradas uma vez com semente fixa (servidor e cliente desenham igual). */
const CORES_LIVRO = ["#5d8f8c", "#6c86c9", "#d9a650", "#c98b8b", "#9d8cc4", "#e8dcc0", "#7a9a6a", "#b5694f", "#4f6f8f"];
const VAOS = [[52, 438], [458, 830], [850, 1228]];
const PRATELEIRAS = [40, 205, 370, 535];
const ALTURA_VAO = 150;

function gerarLivros() {
  let semente = 20261128;
  const sorte = () => (semente = (semente * 16807) % 2147483647) / 2147483647;
  const livros: { x: number; y: number; w: number; h: number; cor: string; giro: number }[] = [];
  for (const topo of PRATELEIRAS) {
    for (const [inicio, fim] of VAOS) {
      let x = inicio + 4;
      while (true) {
        const w = 16 + Math.round(sorte() * 18);
        const h = 104 + Math.round(sorte() * 40);
        if (x + w > fim - 4) break;
        const inclinado = sorte() < 0.06 && x + w + 30 < fim;
        livros.push({ x, y: topo + ALTURA_VAO - h, w, h, cor: CORES_LIVRO[Math.floor(sorte() * CORES_LIVRO.length)], giro: inclinado ? 9 : 0 });
        x += w + (inclinado ? 24 : sorte() < 0.12 ? 8 : 1);
      }
    }
  }
  return livros;
}
const LIVROS = gerarLivros();

/** (4) Estante de biblioteca: três vãos, quatro prateleiras, lombadas sem texto, lavadas por um véu claro. */
function Biblioteca() {
  return (
    <>
      <rect width={LARGURA} height={ALTURA} fill="#e9dfcc" />
      <rect x={30} y={20} width={1220} height={700} rx={6} fill="#8c6646" />
      {VAOS.map(([inicio, fim]) => (
        <rect key={inicio} x={inicio} y={36} width={fim - inicio} height={684} fill="#5e4330" />
      ))}
      {LIVROS.map((l, i) => (
        <g key={i} transform={l.giro ? `rotate(${l.giro} ${l.x + l.w} ${l.y + l.h})` : undefined}>
          <rect x={l.x} y={l.y} width={l.w} height={l.h} rx={2} fill={l.cor} />
          <rect x={l.x} y={l.y + 12} width={l.w} height={5} fill="#ffffff" opacity={0.22} />
          <rect x={l.x} y={l.y + l.h - 18} width={l.w} height={4} fill="#ffffff" opacity={0.18} />
        </g>
      ))}
      {PRATELEIRAS.map((topo) => (
        <g key={topo}>
          <rect x={30} y={topo + ALTURA_VAO} width={1220} height={15} fill="#a07650" />
          <rect x={30} y={topo + ALTURA_VAO} width={1220} height={3} fill="#c09670" />
        </g>
      ))}
      {/* véu de profundidade: empurra a estante para trás */}
      <rect width={LARGURA} height={ALTURA} fill="#f3eadb" opacity={0.4} />
      <Nevoa id="fs-nevoa-bib" cor="#fbf5ea" forca={0.55} />
    </>
  );
}

/** Frente do (4): a mesa de leitura, com um livro aberto e uma pilha deitada nas pontas. */
function MesaLeitura() {
  return (
    <>
      <rect x={104} y={538} width={150} height={20} rx={3} fill="#9d8cc4" />
      <rect x={96} y={558} width={170} height={20} rx={3} fill="#5d8f8c" />
      <path d="M1000 576 L1014 542 Q1060 532 1096 548 Q1132 532 1178 542 L1192 576 Z" fill="#f4ecd9" />
      <path d="M1096 548 V576" stroke="#cdbb98" strokeWidth={3} />
      <path d="M1030 554 h48 M1028 562 h50 M1114 554 h48 M1116 562 h46" stroke="#cdbb98" strokeWidth={3} strokeLinecap="round" />
      <rect y={578} width={LARGURA} height={22} fill="#b88b60" />
      <rect y={578} width={LARGURA} height={3} fill="#d0a57a" />
      <rect y={600} width={LARGURA} height={120} fill="#a07752" />
      <path d="M0 616 H1280" stroke="#8a6343" strokeWidth={3} opacity={0.5} />
    </>
  );
}

/** `atras` fica atrás da coruja; `frente` (opcional) fica na frente dela, em baixo, e esconde o fim do busto. */
const DESENHOS: Record<Exclude<Fundo, "nenhum">, { atras: () => ReactNode; frente?: () => ReactNode }> = {
  lousa: { atras: Lousa },
  quadro_branco: { atras: QuadroBranco, frente: MesaProfessor },
  projetor: { atras: Projetor },
  biblioteca: { atras: Biblioteca, frente: MesaLeitura },
};

const ANIMACAO: Record<Exclude<AnimacaoCamada, null>, string> = { entra: "fs-entra", sai: "fs-sai" };

function Camada({ fundo, z, animacao, duracao, children }: {
  fundo: Fundo; z: number; animacao: AnimacaoCamada; duracao: number; children: ReactNode;
}) {
  const estilo: CSSProperties = { position: "absolute", inset: 0, zIndex: z, pointerEvents: "none" };
  if (animacao && duracao > 0) estilo.animation = `${ANIMACAO[animacao]} ${duracao}ms ease-in-out both`;
  return (
    <svg
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      width={LARGURA}
      height={ALTURA}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
      data-fundo={fundo}
      data-animacao={animacao ?? undefined}
      style={estilo}
    >
      {children}
    </svg>
  );
}

/** Um fundo parado (sem troca). `animar` decide a animação de cada parte durante o crossfade. */
export function FundoSala({ fundo, animar, duracao = 0 }: {
  fundo: Fundo;
  animar?: (parte: "atras" | "frente") => AnimacaoCamada;
  duracao?: number;
}) {
  if (fundo === "nenhum") return null;
  const { atras: Atras, frente: Frente } = DESENHOS[fundo];
  return (
    <>
      <Camada fundo={fundo} z={-1} animacao={animar?.("atras") ?? null} duracao={duracao}><Atras /></Camada>
      {Frente && <Camada fundo={fundo} z={1} animacao={animar?.("frente") ?? null} duracao={duracao}><Frente /></Camada>}
    </>
  );
}

const KEYFRAMES = "@keyframes fs-entra{from{opacity:0}to{opacity:1}}@keyframes fs-sai{from{opacity:1}to{opacity:0}}";

/**
 * O cenário que segue a aula: quando `fundo` muda, o novo aparece por cima do antigo em `duracao` ms
 * (crossfade) e o antigo sai da árvore no fim. `duracao` 0 (menos estímulo) troca na hora.
 */
export function CenarioSala({ fundo, duracao = TRANSICAO_CENARIO_MS }: { fundo: Fundo; duracao?: number }) {
  const [camadas, setCamadas] = useState<CamadaCenario[]>(() => [{ fundo, n: 0 }]);
  // Estado derivado da prop, ajustado no próprio render (padrão do React para "valor anterior").
  const proximas = trocarCenario(camadas, fundo);
  if (proximas !== camadas) setCamadas(duracao > 0 ? proximas : proximas.slice(-1));

  useEffect(() => {
    if (camadas.length < 2) return;
    const t = setTimeout(() => setCamadas((c) => c.slice(-1)), duracao);
    return () => clearTimeout(t);
  }, [camadas, duracao]);

  return (
    <>
      {camadas.length > 1 && <style>{KEYFRAMES}</style>}
      {camadas.map((c, i) => (
        <FundoSala key={c.n} fundo={c.fundo} duracao={duracao} animar={(parte) => animacaoDaCamada(camadas, i, parte)} />
      ))}
    </>
  );
}
