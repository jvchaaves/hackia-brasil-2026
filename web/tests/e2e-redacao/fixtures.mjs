// Ensaio e2e da redação (V19) · dados 100% fictícios. Ninguém real, nenhuma redação real.
import { CORRECAO_TUTORIA } from "./stubs.mjs";

export const ANA = "a0000000-0000-4000-8000-000000000001"; // aluna da aula
export const CAIO = "a0000000-0000-4000-8000-000000000002"; // outro aluno: nunca pode ver nada da Ana
export const DISCIPLINA = "d0000000-0000-4000-8000-000000000001";

export const AULA_ANA = "b0000000-0000-4000-8000-000000000001"; // em andamento (o Meet está aberto)
export const AULA_CAIO = "b0000000-0000-4000-8000-000000000002"; // em andamento, de outro aluno
export const AULA_ENTREGUE = "b0000000-0000-4000-8000-000000000003"; // da Ana, já entregue: tem caderno
export const AULA_INEXISTENTE = "b0000000-0000-4000-8000-0000000000ff";

export const CHAVE_CHAMADA = "chave-de-ensaio-nao-e-segredo";
export const SALA_LIVEKIT = (aulaId) => `aula_${aulaId}`;

const agora = Date.now();
const aula = (id, aluno_id, estado) => ({
  id,
  aluno_id,
  disciplina_id: DISCIPLINA,
  tema: "Redação ENEM (ensaio)",
  horario: new Date(agora - 3_600_000).toISOString(),
  estado,
  modo: "socratico",
  sala: "meet",
  link: "https://meet.google.com/aaa-bbbb-ccc",
  origem: "site",
  plano: null,
  recall_bot_id: null,
  livekit_room: null,
});

export function semente() {
  return {
    alunos: [
      { id: ANA, nome: "Ana Ensaio", serie: "3º médio", turma_id: null },
      { id: CAIO, nome: "Caio Ensaio", serie: "3º médio", turma_id: null },
    ],
    disciplinas: [{ id: DISCIPLINA, nome: "Redação" }],
    aulas: [aula(AULA_ANA, ANA, "em_andamento"), aula(AULA_CAIO, CAIO, "em_andamento"), aula(AULA_ENTREGUE, ANA, "entregue")],
    redacoes: [],
    eventos: [],
    quadro_eventos: [],
    aula_artefatos: [],
    aula_transcricao: [],
    aula_duvidas: [],
    exercicios_respostas: [],
  };
}

// Proposta inventada para o ensaio. Cada parágrafo tem uma frase única, que o grifo cita literal.
export const TEMA = "Desafios para valorizar a leitura entre jovens no Brasil";
export const GRIFO_LITERAL = "o hábito de ler perdeu espaço para as telas";
export const PARAGRAFOS = [
  `Nos últimos anos, ${GRIFO_LITERAL} na rotina dos jovens brasileiros, o que preocupa educadores e famílias.`,
  "Em primeiro lugar, as escolas ainda tratam a leitura como tarefa de prova, e não como prazer. Por isso, muitos estudantes associam o livro à obrigação.",
  "Além disso, faltam bibliotecas acessíveis em bairros afastados, porém essa carência raramente entra no debate público.",
  "Portanto, o Ministério da Educação deve ampliar bibliotecas comunitárias por meio de verbas federais, a fim de aproximar o livro da vida dos jovens.",
];
export const TEXTO = PARAGRAFOS.join("\n\n");

/** Resposta esperada do TutorIA (o stub devolve exatamente isto), já normalizada pelo adaptador. */
export const NOTA_ESPERADA = CORRECAO_TUTORIA.pontuacao_total;

/** Texto de outro aluno que não pode vazar em nenhuma resposta destinada à Ana. */
export const SEGREDO_DO_CAIO = "texto-privado-do-caio-que-ninguem-mais-le";
export const REDACAO_DO_CAIO = {
  id: "c0000000-0000-4000-8000-000000000001",
  aluno_id: CAIO,
  tema: "Tema do Caio",
  texto: `${SEGREDO_DO_CAIO} aparece aqui.`,
  correcao: { ...CORRECAO_TUTORIA, fonte: "tutoria" },
  criado_em: new Date(agora - 86_400_000).toISOString(),
};
