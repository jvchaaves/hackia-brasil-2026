import React from "react";
import { AbsoluteFill, Easing, interpolate, Sequence, useCurrentFrame } from "remotion";
import { DISSOLVE, FPS, Fase, Quadro, Shot } from "./roteiro";
import { Fade, Final, fontFamily, SeloFase, ShotClip, ShotMeet, ShotPlano, TINTA } from "./Video";

// GIF de apresentação do README (~25 s, sem som): os mesmos clipes do vídeo demo (T49),
// mais curtos e com uma legenda fixa por passo no lugar da narração.
// Câmera parada em cada passo: o zoom contínuo do vídeo muda todo quadro e o GIF passaria de 10 MB.
// Renderizar: npm run gif → ../../arte/sapio-demo.gif

const C = (t: number, x: number, y: number, zoom: number): Quadro => ({ t, x, y, zoom });
type Clip = Extract<Shot, { tipo: "clip" }>;
const clip = (arquivo: string, inicio: number, taxa: number, duracao: number, fase: Fase, camera: Quadro[]): Clip =>
  ({ tipo: "clip", arquivo, inicio, taxa, duracao, fase, camera });

type Passo = { duracao: number; fase: Fase | null; legenda: string | null; cena: React.ReactNode };

const PASSOS: Passo[] = [
  {
    duracao: 4.4, fase: "Antes da aula", legenda: "O aluno marca a aula. O tema vem do cronograma da turma.",
    cena: <ShotClip s={clip("03-marcar", 0.4, 2.05, 4.4, "Antes da aula", [C(0, 960, 560, 1.45)])} />,
  },
  {
    duracao: 3.6, fase: "Antes da aula", legenda: "O Sapio se prepara com o material da escola.",
    cena: <ShotPlano duracao={3.6} estatico />,
  },
  {
    duracao: 5, fase: "Durante a aula", legenda: "Entra sozinho no Meet, fala e desenha no quadro.",
    cena: <ShotMeet estatico />,
  },
  {
    duracao: 4, fase: "Depois da aula", legenda: "Depois: resumo, tópicos, slides e exercícios.",
    cena: <ShotClip s={clip("07-aula", 0.3, 2, 4, "Depois da aula", [C(0, 860, 520, 1.45)])} />,
  },
  {
    duracao: 5, fase: "Depois da aula", legenda: "E um chat que responde citando a própria aula.",
    cena: <ShotClip s={clip("09-conversa", 1, 2.8, 5, "Depois da aula", [C(0, 1380, 500, 1.6)])} />,
  },
  {
    duracao: 3.8, fase: "Depois da aula", legenda: "A professora acompanha a turma no painel.",
    cena: <ShotClip s={clip("10-painel", 0.4, 1.6, 3.8, "Depois da aula", [C(0, 960, 540, 1.3)])} />,
  },
  { duracao: 2.6, fase: null, legenda: null, cena: <Final /> },
];

const quadros = (s: number) => Math.round(s * FPS);
const INICIOS = PASSOS.reduce<number[]>((acc, p, i) => {
  acc.push(i === 0 ? 0 : acc[i - 1] + quadros(PASSOS[i - 1].duracao) - DISSOLVE);
  return acc;
}, []);
export const DURACAO_GIF = INICIOS.at(-1)! + quadros(PASSOS.at(-1)!.duracao);

const suave = Easing.bezier(0.45, 0, 0.25, 1);

/** Legenda fixa do passo, no pé da tela (mesmo estilo das legendas do vídeo). */
const Legenda: React.FC<{ texto: string }> = ({ texto }) => {
  const frame = useCurrentFrame();
  const entra = interpolate(frame, [DISSOLVE - 4, DISSOLVE + 6], [0, 1], { easing: suave, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 56, pointerEvents: "none" }}>
      <div style={{
        fontFamily, fontWeight: 700, fontSize: 52, lineHeight: 1.25, color: "#fff", textAlign: "center",
        background: "rgba(28,39,53,.92)", padding: "16px 36px", borderRadius: 22, maxWidth: 1640,
        boxShadow: "0 10px 30px rgba(0,0,0,.25)", opacity: entra, transform: `translateY(${(1 - entra) * 16}px)`,
      }}>{texto}</div>
    </AbsoluteFill>
  );
};

export const GifSapio: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: "#F9FBFF", color: TINTA }}>
    {PASSOS.map((p, i) => {
      const dur = quadros(p.duracao);
      return (
        <Sequence key={i} from={INICIOS[i]} durationInFrames={dur} name={`passo ${i + 1}`}>
          <Fade duracao={dur} primeiro={i === 0}>
            {p.cena}
            {p.fase ? <SeloFase fase={p.fase} /> : null}
            {p.legenda ? <Legenda texto={p.legenda} /> : null}
          </Fade>
        </Sequence>
      );
    })}
  </AbsoluteFill>
);
