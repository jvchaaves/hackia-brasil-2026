// T49 · Roteiro do vídeo (docs/VIDEO-ROTEIRO.md): textos da coluna "Narração" e a montagem de cada shot.
// Toda imagem vem do produto real: public/clips/*.mp4 e public/telas/*.png (scripts/capturar.mjs).

export const NARRACAO = [
  "A Prof. Rita registra o que ensinou em sala: meiose, no segundo ano.",
  "A Ana, aluna dela, não entendeu a matéria. Ela entra no Sapio.",
  "Ela marca um reforço. O tutor já sugere o tema, porque conhece o cronograma da escola.",
  "Na hora, o tutor prepara a aula com o livro e o cronograma — e já deixa o Meet pronto.",
  "O plano tem ponte com a escola, explicação em blocos e desenho previsto.",
  "Durante a aula, o tutor entra no Meet, fala por voz e desenha neste quadro, no ritmo da fala.",
  "Depois da aula, chega o material: tópicos com o momento exato da fala, resumo ligado ao livro…",
  "…slides com os mesmos desenhos do quadro…",
  "…e ela conversa com a aula. O tutor responde com o que foi dito e mostra quando foi dito.",
  "Em Meu progresso, a Ana vê o que já domina e onde ainda trava.",
  "E treina redação: o Sapio corrige nas cinco competências do ENEM.",
  "E a Prof. Rita vê no painel o que a turma perguntou ao tutor — o que travou depois da aula dela.",
  "Pelo WhatsApp, a Ana recebe revisão dois dias depois e o responsável acompanha tudo, com consentimento.",
  "Não é um chatbot: é um tutor que trabalha antes, durante e depois da aula.",
];

/** Ponto de foco (px de 1920×1080) e zoom num instante do shot (segundos). */
export type Quadro = { t: number; x: number; y: number; zoom: number };

export type Shot =
  | { tipo: "clip"; arquivo: string; inicio: number; taxa: number; duracao: number; camera: Quadro[]; fase: Fase }
  | { tipo: "tela"; arquivo: string; duracao: number; camera: Quadro[]; fase: Fase }
  | { tipo: "plano"; duracao: number; fase: Fase }
  | { tipo: "meet"; duracao: number; fase: Fase }
  | { tipo: "final"; duracao: number; fase: null };

export type Fase = "Antes da aula" | "Durante a aula" | "Depois da aula";

const C = (t: number, x: number, y: number, zoom: number): Quadro => ({ t, x, y, zoom });

export const SHOTS: Shot[] = [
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
  // 11 · Responsável
  { tipo: "tela", arquivo: "11-responsavel.png", duracao: 7.2, fase: "Depois da aula",
    camera: [C(0, 960, 360, 1.25), C(7.2, 960, 200, 1.6)] },
  // 12 · Cartão final
  { tipo: "final", duracao: 5.4, fase: null },
];

export const FPS = 30;
/** Sobreposição entre shots (dissolve curto), em quadros. */
export const DISSOLVE = 8;
/** Atraso da narração em relação ao início do shot (s). */
export const ATRASO_FALA = 0.35;
