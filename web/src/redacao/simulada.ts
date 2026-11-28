import type { CorrecaoRedacao, CorretorRedacao } from "./tipos";

// Correção fixa e realista, no formato interno. Garante que a demo rode sem o
// TutorIA e sem rede externa (CORRETOR_REDACAO=simulada é o padrão).

const CORRECAO_FIXA = {
  competencias: {
    "1": {
      nota: 160,
      comentario:
        "Bom domínio da norma-padrão, com poucos deslizes de concordância e pontuação. Revise o uso da vírgula antes de conjunções adversativas e atenção à regência de verbos como 'assistir' e 'visar'.",
    },
    "2": {
      nota: 160,
      comentario:
        "O texto respeita o tema e mantém a estrutura dissertativo-argumentativa: tese clara na introdução, dois argumentos e conclusão. O segundo parágrafo tangencia o recorte; amarre melhor cada argumento à tese.",
    },
    "3": {
      nota: 140,
      comentario:
        "Os argumentos são válidos, mas o repertório fica genérico. Traga um repertório sociocultural legitimado (autor, lei, dado, fato histórico) e explique como ele sustenta o seu ponto, em vez de apenas citá-lo.",
    },
    "4": {
      nota: 160,
      comentario:
        "Boa coesão: conectivos variados e retomadas por pronomes e sinônimos. Em dois momentos a repetição de 'além disso' empobrece a articulação; varie com 'outrossim', 'nesse sentido', 'em contrapartida'.",
    },
    "5": {
      nota: 140,
      comentario:
        "A proposta de intervenção existe e cita agente e ação, mas falta detalhar meio e finalidade. Complete: quem faz, o quê, como, com qual meio e para quê — os cinco elementos que a competência cobra.",
    },
  },
  pontuacao_total: 760,
  feedback_geral:
    "Texto consistente e dentro do tema, com tese clara e boa coesão. Para subir de faixa: (1) enriqueça a argumentação com repertório legitimado e explique a relação com a tese; (2) detalhe a proposta de intervenção com meio e finalidade. Nota estimada: 760/1000.",
  referencial_teorico: {
    repertorios_sugeridos: [
      "Constituição Federal de 1988, art. 205 (educação como direito de todos)",
      "Dados do INEP sobre evasão e desempenho escolar",
      "Zigmunt Bauman — 'Modernidade Líquida', para relações sociais e tecnologia",
    ],
  },
} satisfies Omit<CorrecaoRedacao, "fonte" | "ocr_text">;

const OCR_SIMULADO =
  "[OCR simulado] A educação no Brasil enfrenta desafios históricos. Desde o período colonial, o acesso ao ensino foi privilégio de poucos, e essa herança ainda se reflete nas desigualdades atuais. Nesse contexto, é fundamental discutir caminhos para democratizar o conhecimento no país.";

export const simulada: CorretorRedacao = {
  nome: "simulada",

  async corrigir(entrada) {
    // Pausa curta para a tela mostrar o estado de carregando na demo.
    await new Promise((r) => setTimeout(r, 800));
    const base = JSON.parse(JSON.stringify(CORRECAO_FIXA)) as Omit<
      CorrecaoRedacao,
      "fonte" | "ocr_text"
    >;
    return {
      ...base,
      fonte: "simulada",
      ...(entrada.imagem_base64 ? { ocr_text: OCR_SIMULADO } : {}),
    };
  },

  async extrairOcr() {
    await new Promise((r) => setTimeout(r, 400));
    return OCR_SIMULADO;
  },
};
