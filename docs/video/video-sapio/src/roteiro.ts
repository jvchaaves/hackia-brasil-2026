import TEMPOS from "../public/narracao/tempos.json";

// T49 · Roteiro do vídeo (docs/VIDEO-ROTEIRO.md): textos da coluna "Narração" e a montagem de cada shot.
// Toda imagem vem do produto real: public/clips/*.mp4 e public/telas/*.png (scripts/capturar.mjs).

export { NARRACAO } from "./falas";

/** Ponto de foco (px de 1920×1080) e zoom num instante do shot (segundos). */
export type Quadro = { t: number; x: number; y: number; zoom: number };

export type Shot =
  | { tipo: "clip"; arquivo: string; inicio: number; taxa: number; duracao: number; camera: Quadro[]; fase: Fase }
  | { tipo: "tela"; arquivo: string; duracao: number; camera: Quadro[]; fase: Fase }
  | { tipo: "plano"; duracao: number; fase: Fase }
  | { tipo: "meet"; duracao: number; fase: Fase }
  | { tipo: "whatsapp"; duracao: number; fase: Fase }
  | { tipo: "final"; duracao: number; fase: null };

export type Fase = "Antes da aula" | "Durante a aula" | "Depois da aula";

const C = (t: number, x: number, y: number, zoom: number): Quadro => ({ t, x, y, zoom });

const BASE: Shot[] = [
  // 1 · Prof. Rita: entrar → turma → registrar assunto (o envio não é feito na gravação)
  { tipo: "clip", arquivo: "01-professor", inicio: 0.6, taxa: 2.2, duracao: 6, fase: "Antes da aula",
    camera: [C(0, 960, 540, 1.2), C(2.2, 960, 540, 1.3), C(4.4, 940, 620, 1.35), C(7.2, 900, 680, 1.4)] },
  // 2 · Ana entra pela tela nova
  { tipo: "clip", arquivo: "02-entrar", inicio: 0.3, taxa: 1, duracao: 4.6, fase: "Antes da aula",
    camera: [C(0, 980, 520, 1.15), C(5.4, 1020, 500, 1.25)] },
  // 3 · Marcar: Biologia → sugestão do cronograma → dia e hora
  { tipo: "clip", arquivo: "03-marcar", inicio: 0.4, taxa: 1.3, duracao: 6.6, fase: "Antes da aula",
    camera: [C(0, 960, 540, 1), C(1.6, 960, 540, 1), C(2.6, 960, 400, 1.3), C(4.4, 960, 400, 1.3), C(5.4, 960, 560, 1.12), C(8, 900, 640, 1.15)] },
  // 4 · Minhas aulas: Preparada + link do Meet
  { tipo: "tela", arquivo: "04-minhas-aulas.png", duracao: 6, fase: "Antes da aula",
    camera: [C(0, 960, 540, 1), C(1.8, 960, 520, 1.05), C(3.6, 960, 320, 1.7), C(7, 980, 315, 1.8)] },
  // 5 · O plano gerado (aulas.plano)
  { tipo: "plano", duracao: 5.2, fase: "Antes da aula" },
  // 6 · Quadro se desenhando sozinho
  { tipo: "meet", duracao: 10, fase: "Durante a aula" },
  // 7 · Página da aula: topo → tópicos → resumo
  { tipo: "clip", arquivo: "07-aula", inicio: 0.3, taxa: 1.12, duracao: 7.4, fase: "Depois da aula",
    camera: [C(0, 960, 300, 1.15), C(2, 960, 300, 1.2), C(3.4, 700, 560, 1.3), C(9.2, 700, 560, 1.32)] },
  // 8 · Slides de revisão
  { tipo: "clip", arquivo: "08-slides", inicio: 0.9, taxa: 1.05, duracao: 6, fase: "Depois da aula",
    camera: [C(0, 700, 520, 1.15), C(1.4, 520, 420, 1.45), C(7.4, 520, 420, 1.5)] },
  // 9 · Conversar com a aula (pergunta real, resposta real em streaming)
  { tipo: "clip", arquivo: "09-conversa", inicio: 1.0, taxa: 1.6, duracao: 9, fase: "Depois da aula",
    camera: [C(0, 1200, 420, 1.2), C(1, 1410, 380, 1.5), C(5.3, 1410, 380, 1.5), C(6.5, 1410, 690, 1.35), C(10, 1410, 760, 1.4)] },
  // 9b · Meu progresso (métricas da Ana)
  { tipo: "clip", arquivo: "13-progresso", inicio: 0.3, taxa: 1.1, duracao: 5.2, fase: "Depois da aula",
    camera: [C(0, 960, 500, 1.1), C(5.2, 960, 540, 1.2)] },
  // 9c · Redação
  { tipo: "clip", arquivo: "14-redacao", inicio: 0.3, taxa: 1.1, duracao: 5.2, fase: "Depois da aula",
    camera: [C(0, 960, 500, 1.1), C(5.2, 960, 540, 1.2)] },
  // 10 · Painel da Prof. Rita
  { tipo: "clip", arquivo: "10-painel", inicio: 0.4, taxa: 1.1, duracao: 7, fase: "Depois da aula",
    camera: [C(0, 960, 540, 1.05), C(2, 960, 520, 1.15), C(7.6, 960, 560, 1.22)] },
  // 11 · WhatsApp: revisão da Ana (48 h depois) e resumo de domingo da responsável (conversa simulada)
  { tipo: "whatsapp", duracao: 9, fase: "Depois da aula" },
  // 12 · Cartão final
  { tipo: "final", duracao: 5.4, fase: null },
];

export const FPS = 30;
/** Sobreposição entre shots (dissolve), em quadros. */
export const DISSOLVE = 12;
/** Respiro no começo do vídeo e o cartão final segurando depois da última fala (s). */
const ENTRADA = 0.4, SEGURA_FINAL = 1.6;
/** Atraso da narração em relação ao início do shot (s): só no 1º; depois a fala é contínua entre os shots. */
export const atrasoFala = (i: number) => (i === 0 ? ENTRADA : 0);

// Duração de cada trecho da tomada única (scripts/narracao-continua.mjs).
// Duração real de cada clipe (s), para nunca pedir quadro além do fim.
const CLIPES: Record<string, number> = {
  "01-professor": 16.2, "02-entrar": 5.8, "03-marcar": 10.6, "07-aula": 12.9, "08-slides": 10,
  "09-conversa": 21.1, "10-painel": 11.1, "13-progresso": 6.8, "14-redacao": 6.6,
};

/**
 * Cada shot dura exatamente o seu trecho de fala + o dissolve; assim o áudio de um shot termina
 * onde o do próximo começa e não sobra silêncio entre os cortes. A câmera escala junto.
 */
export const SHOTS: Shot[] = BASE.map((s, i) => {
  const fala = (TEMPOS as number[])[i] ?? s.duracao;
  const duracao = fala + DISSOLVE / FPS + (i === BASE.length - 1 ? SEGURA_FINAL : 0) + (i === 0 ? ENTRADA : 0);
  if (s.tipo === "clip") {
    const k = duracao / s.duracao;
    const camera = s.camera.map((c) => ({ ...c, t: c.t * k }));
    const taxa = Math.min(s.taxa, (CLIPES[s.arquivo] - s.inicio - 0.1) / duracao);
    return { ...s, duracao, camera, taxa };
  }
  if (s.tipo === "tela") return { ...s, duracao, camera: s.camera.map((c) => ({ ...c, t: c.t * (duracao / s.duracao) })) };
  return { ...s, duracao };
});
