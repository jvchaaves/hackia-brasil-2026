import { connection } from "next/server";
import type { RedacaoRegistro } from "@/src/redacao/supabase";
import type { CorrecaoRedacao, NumeroCompetencia } from "@/src/redacao";

// Histórico de exemplo da Ana no modo demo sem banco (T35): três redações
// nas últimas semanas, com a nota subindo. Nada disso vai para o banco.
const DIA = 24 * 60 * 60 * 1000;

function correcao(notas: number[], feedback: string): CorrecaoRedacao {
  const competencias = Object.fromEntries(
    notas.map((nota, i) => [String(i + 1), { nota, comentario: "" }]),
  ) as Record<NumeroCompetencia, { nota: number; comentario: string }>;
  return {
    competencias,
    pontuacao_total: notas.reduce((a, b) => a + b, 0),
    feedback_geral: feedback,
    fonte: "simulada",
  };
}

export async function historicoDemo(): Promise<RedacaoRegistro[]> {
  await connection();
  const agora = Date.now();
  return [
    {
      id: "demo-red-3",
      tema: "O impacto das redes sociais na saúde mental dos jovens",
      texto: "",
      correcao: correcao(
        [160, 160, 140, 160, 120],
        "Boa progressão; detalhe mais a proposta.",
      ),
      criado_em: new Date(agora - 3 * DIA).toISOString(),
    },
    {
      id: "demo-red-2",
      tema: "Caminhos para combater a evasão escolar no Brasil",
      texto: "",
      correcao: correcao(
        [140, 160, 120, 120, 100],
        "Argumentos bons, conectivos repetidos.",
      ),
      criado_em: new Date(agora - 10 * DIA).toISOString(),
    },
    {
      id: "demo-red-1",
      tema: "Desafios da educação digital no Brasil",
      texto: "",
      correcao: correcao(
        [120, 120, 100, 120, 80],
        "Tese clara; faltou repertório.",
      ),
      criado_em: new Date(agora - 18 * DIA).toISOString(),
    },
  ];
}
