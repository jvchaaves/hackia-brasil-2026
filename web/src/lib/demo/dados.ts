// T21 · Dataset local da demo sem banco. Espelha supabase/seed.sql (mesmos ids,
// Escola Horizonte, Ana Lima no 2º EM) e acrescenta o que o seed não tem:
// uma aula `entregue` de meiose completa, 5 aulas passadas com material mínimo
// (histórico do painel de progresso), (plano D08, transcrição, 5 artefatos no
// formato da T13, dúvidas, respostas) e uma aula `agendada` futura.
// Datas relativas a "agora", como o seed faz com current_date.
import type { PlanoAula } from "@/src/ia/preparador";
import type { Fala } from "@/src/components/aula/artefatos";
import type { Aluno, Aula, CronogramaItem, Disciplina } from "@/src/lib/tipos";

const DIA = 24 * 60 * 60 * 1000;

/** Data (YYYY-MM-DD) em America/Sao_Paulo, deslocada `dias` de hoje. */
function dataRelativa(dias: number): string {
  return new Date(Date.now() + dias * DIA).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Horário ISO: `dias` a partir de hoje, às `hora`:`min` de Brasília (UTC-3). */
function horarioRelativo(dias: number, hora: number, min = 0): string {
  const d = dataRelativa(dias);
  return new Date(`${d}T${String(hora).padStart(2, "0")}:${String(min).padStart(2, "0")}:00-03:00`).toISOString();
}

export const ESCOLA = { id: "10000000-0000-4000-8000-000000000001", nome: "Escola Horizonte", cidade: "João Pessoa" };

export const TURMAS = [
  { id: "20000000-0000-4000-8000-000000000001", escola_id: ESCOLA.id, serie: "2º EM", turno: "manhã" },
  { id: "20000000-0000-4000-8000-000000000002", escola_id: ESCOLA.id, serie: "6º EF", turno: "tarde" },
];

export const ALUNO_ANA = "30000000-0000-4000-8000-000000000001";
export const ALUNO_CAIO = "30000000-0000-4000-8000-000000000002";

export const ALUNOS: Aluno[] = [
  { id: ALUNO_ANA, nome: "Ana Lima", email: "ana@example.test", turma_id: TURMAS[0].id },
  { id: ALUNO_CAIO, nome: "Caio Souza", email: "caio@example.test", turma_id: TURMAS[1].id },
];

const BIO = "60000000-0000-4000-8000-000000000001";
const MAT = "60000000-0000-4000-8000-000000000002";
const POR = "60000000-0000-4000-8000-000000000003";

// T41 · Professores da demo: mesmos ids da migração 20261128160000_professores.sql.
export const PROFESSORES = [
  { id: "a0000000-0000-4000-8000-000000000001", escola_id: ESCOLA.id, disciplina_id: "60000000-0000-4000-8000-000000000001", nome: "Prof. Rita", email: "rita@example.test" },
  { id: "a0000000-0000-4000-8000-000000000002", escola_id: ESCOLA.id, disciplina_id: "60000000-0000-4000-8000-000000000002", nome: "Prof. André", email: "andre@example.test" },
  { id: "a0000000-0000-4000-8000-000000000003", escola_id: ESCOLA.id, disciplina_id: "60000000-0000-4000-8000-000000000003", nome: "Prof. Lúcia", email: "lucia@example.test" },
];

export const DISCIPLINAS: Disciplina[] = [
  { id: BIO, nome: "Biologia" },
  { id: MAT, nome: "Matemática" },
  { id: POR, nome: "Português" },
];

export type AulaDemo = Aula & { plano: PlanoAula | null };

// Tudo que depende de "agora" é montado na requisição (não no import): com
// cacheComponents, Date.now() durante o prerender vira erro. Cache por dia.
let cache: { dia: string; dados: ReturnType<typeof criarDataset> } | undefined;

export function dataset() {
  const dia = dataRelativa(0);
  if (cache?.dia !== dia) cache = { dia, dados: criarDataset() };
  return cache.dados;
}

function criarDataset() {
  // Mesmas 13 linhas do seed (n, turma, disciplina, dias, tópico).
  const CRONO: [number, number, string, number, string][] = [
    [1, 1, BIO, -12, "Ciclo celular"],
    [2, 1, BIO, -8, "Mitose"],
    [3, 1, BIO, -1, "Meiose"],
    [4, 1, BIO, 3, "Prova de divisão celular"],
    [5, 1, MAT, -9, "Função do 2º grau"],
    [6, 1, MAT, -2, "Raízes e cálculo do delta"],
    [7, 1, MAT, 2, "Gráfico da parábola"],
    [8, 1, POR, -10, "Argumentação"],
    [9, 1, POR, -3, "Coesão textual"],
    [10, 2, MAT, -5, "Frações"],
    [11, 2, MAT, -2, "Números decimais"],
    [12, 2, POR, -4, "Narrador"],
    [13, 2, POR, -1, "Inferência"],
  ];

  const CRONOGRAMA: CronogramaItem[] = CRONO.map(([n, turma, disciplina, dias, topico]) => ({
    id: `80000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    turma_id: TURMAS[turma - 1].id,
    disciplina_id: disciplina,
    data: dataRelativa(dias),
    topico,
  }));

  // ---- Aulas ----

  const AULA_MEIOSE = "90000000-0000-4000-8000-000000000001";
  const AULA_PARABOLA = "90000000-0000-4000-8000-000000000002";

  const contextoAgente = `Você é o tutor de reforço de Ana Lima (2º EM). Aula de Biologia: Meiose. Modo socratico. Cerca de 20 minutos, por voz, com quadro.

  Método: ponte → sondagem → explicação em blocos (desenhe antes de falar) → checagem com as palavras do aluno → prática → fecho.
  Não entregue a resposta antes de o aluno tentar. Se ele errar, pergunte como chegou ali, ache o engano e volte um passo.
  Nível ensino médio: pode abstrair e ligar com ENEM e vestibular.

  Preferências do aluno (siga sempre):
  - Pausa curta a cada bloco, avisando quanto falta.

  Objetivos (o aluno deve saber explicar ao fim):
  - Explicar por que a meiose forma 4 células com metade dos cromossomos
  - Diferenciar meiose I de meiose II
  - Explicar como o crossing-over gera variabilidade genética

  Ponte com a escola: Ontem a turma viu meiose com a Prof. Rita (capítulo 4 de "Biologia em contexto").`;

  const PLANO_MEIOSE: PlanoAula = {
    objetivos: [
      "Explicar por que a meiose forma 4 células com metade dos cromossomos",
      "Diferenciar meiose I de meiose II",
      "Explicar como o crossing-over gera variabilidade genética",
    ],
    ponte_com_a_escola: {
      texto: "Ontem a turma viu meiose com a Prof. Rita; na semana passada, mitose.",
      quando: dataRelativa(-2),
      capitulo: "Capítulo 4 · Meiose (Biologia em contexto)",
    },
    roteiro: [
      {
        bloco_id: "b1",
        passo: 1,
        titulo: "Ponte com a aula da escola",
        explicacao: "Lembrar a aula da Prof. Rita e a mitose: a mitose copia a célula; hoje veremos a divisão que forma gametas.",
        desenho_previsto: { tipo: "titulo", conteudo: "Meiose: a divisão dos gametas", area: "sup_centro" },
        checagem: {
          pergunta: "O que a mitose produz no fim?",
          resposta_esperada: "Duas células iguais à original.",
          erros_comuns: ["Achar que a mitose forma gametas"],
        },
      },
      {
        bloco_id: "b2",
        passo: 2,
        titulo: "Sondagem",
        explicacao: "Perguntar o que a Ana lembra sobre cromossomos homólogos.",
        desenho_previsto: { tipo: "figura", conteudo: "par de cromossomos homólogos, um azul e um vermelho", area: "sup_esq" },
        checagem: {
          pergunta: "O que são cromossomos homólogos?",
          resposta_esperada: "Um par com os mesmos genes, um vindo do pai e outro da mãe.",
          erros_comuns: ["Confundir homólogos com cromátides-irmãs"],
        },
      },
      {
        bloco_id: "b3",
        passo: 3,
        titulo: "Meiose I separa os homólogos",
        explicacao: "Na meiose I os pares de homólogos se separam: a célula 2n vira duas células n.",
        desenho_previsto: { tipo: "diagrama", conteudo: "graph LR; A[Célula 2n] --> B[Célula n]; A --> C[Célula n]", area: "sup_dir" },
        checagem: {
          pergunta: "Depois da meiose I, cada célula tem quantos cromossomos em relação à original?",
          resposta_esperada: "A metade.",
          erros_comuns: ["Dizer que a redução acontece na meiose II"],
        },
      },
      {
        bloco_id: "b4",
        passo: 3,
        titulo: "Crossing-over",
        explicacao: "Na prófase I os homólogos trocam pedaços: é o crossing-over, que mistura genes do pai e da mãe.",
        desenho_previsto: { tipo: "figura", conteudo: "dois cromossomos cruzados trocando pedaços azul/vermelho", area: "inf_esq" },
        checagem: {
          pergunta: "Por que dois irmãos não são idênticos, mesmo com os mesmos pais?",
          resposta_esperada: "Porque o crossing-over e a separação ao acaso formam gametas diferentes.",
          erros_comuns: ["Achar que o crossing-over acontece na meiose II", "Achar que é mutação"],
        },
      },
      {
        bloco_id: "b5",
        passo: 5,
        titulo: "Prática: contando cromossomos",
        explicacao: "Célula humana 2n = 46. Resolver junto quantos cromossomos tem cada gameta e por quê.",
        desenho_previsto: { tipo: "formula", conteudo: "2n = 46 \\Rightarrow n = 23", area: "inf_centro" },
        checagem: {
          pergunta: "Se 2n = 8, quantas células e quantos cromossomos cada uma tem no fim da meiose?",
          resposta_esperada: "Quatro células com 4 cromossomos cada.",
          erros_comuns: ["Responder duas células", "Responder 8 cromossomos"],
        },
      },
      {
        bloco_id: "b6",
        passo: 6,
        titulo: "Fecho",
        explicacao: "Ana resume com as próprias palavras; o tutor completa e lembra a prova de divisão celular em 3 dias.",
        desenho_previsto: { tipo: "texto", conteudo: "1 célula 2n → 4 células n, todas diferentes", area: "inf_dir" },
        checagem: {
          pergunta: "Em uma frase: o que a meiose faz?",
          resposta_esperada: "Forma quatro gametas com metade dos cromossomos e geneticamente diferentes.",
          erros_comuns: ["Esquecer a variabilidade"],
        },
      },
    ],
    glossario: [
      { termo: "Homólogos", definicao: "Par de cromossomos com os mesmos genes, um de origem paterna e outro materna." },
      { termo: "Crossing-over", definicao: "Troca de trechos entre cromossomos homólogos na prófase I." },
      { termo: "Haploide (n)", definicao: "Célula com um cromossomo de cada par." },
    ],
    fontes: [
      { item: "Ponte com a escola", fonte: "Cronograma da turma 2º EM, aula da Prof. Rita" },
      { item: "Capítulo 4", fonte: "Sumário de Biologia em contexto" },
      { item: "Habilidade", fonte: "BNCC EM13CNT208" },
    ],
    desenhos_previstos: [],
    perguntas_checagem: [],
    duvidas_anteriores: [],
    preferencias: ["pausas"],
    contexto_agente: contextoAgente,
    meta: { gerado_em: horarioRelativo(-1, 13, 40), minimo: false, provedor: "anthropic", modelo: "claude-opus-5-5" },
  };
  PLANO_MEIOSE.desenhos_previstos = PLANO_MEIOSE.roteiro.map((b) => ({ bloco_id: b.bloco_id, ...b.desenho_previsto }));
  PLANO_MEIOSE.perguntas_checagem = PLANO_MEIOSE.roteiro.map((b) => ({ bloco_id: b.bloco_id, ...b.checagem }));

  const AULAS: AulaDemo[] = [
    {
      id: AULA_MEIOSE,
      aluno_id: ALUNO_ANA,
      disciplina_id: BIO,
      tema: "Meiose",
      horario: horarioRelativo(-1, 15),
      estado: "entregue",
      link: null,
      modo: "socratico",
      sala: "meet",
      origem: "site",
      plano: PLANO_MEIOSE,
    },
    {
      id: AULA_PARABOLA,
      aluno_id: ALUNO_ANA,
      disciplina_id: MAT,
      tema: "Gráfico da parábola",
      horario: horarioRelativo(1, 15),
      estado: "agendada",
      link: null,
      modo: "socratico",
      sala: "meet",
      origem: "site",
      plano: null,
    },
  ];

  // ---- Transcrição (uma linha por fala, D08) ----

  const FALAS: [Fala["quem"], number, string][] = [
    ["tutor", 0, "Oi, Ana! Ontem sua turma viu meiose com a Prof. Rita, no capítulo 4. Vamos revisar juntas?"],
    ["aluno", 9_500, "Vamos. Eu entendi mais ou menos, a parte das fases me confundiu."],
    ["tutor", 16_000, "Antes de tudo: o que a mitose produz no fim?"],
    ["aluno", 24_800, "Duas células iguais à de antes."],
    ["tutor", 31_200, "Isso. Agora olha o quadro: esse par azul e vermelho são cromossomos homólogos. Você lembra de onde vem cada um?"],
    ["aluno", 45_000, "Um vem do pai e o outro da mãe?"],
    ["tutor", 52_300, "Exato. Na meiose um, esses pares se separam. Se a célula tinha 46, quantos cada nova célula fica?"],
    ["aluno", 66_900, "Continua 46? Ah não, espera... fica 23."],
    ["tutor", 78_400, "Boa correção! A redução acontece na meiose um. Pausa rápida: faltam três blocos."],
    ["tutor", 96_000, "Agora o crossing-over: na prófase um, os homólogos trocam pedaços. Por que isso importa?"],
    ["aluno", 112_500, "Não entendi por que eles trocam. É uma mutação?"],
    ["tutor", 121_000, "Não é mutação: nenhum gene novo aparece. Eles só misturam trechos do pai e da mãe. Pensa em embaralhar duas cartas de baralhos diferentes."],
    ["aluno", 140_200, "Então é por isso que irmãos não são iguais!"],
    ["tutor", 151_000, "Isso! Pratica comigo: se 2n é igual a 8, quantas células e quantos cromossomos no fim da meiose?"],
    ["aluno", 168_700, "Quatro células com quatro cromossomos cada."],
    ["tutor", 180_300, "Perfeito. Me resume em uma frase o que a meiose faz?"],
    ["aluno", 190_000, "Ela faz quatro gametas com metade dos cromossomos e todos diferentes."],
    ["tutor", 201_500, "Excelente, Ana. Na quinta tem a prova de divisão celular; seu material de revisão já vai ficar no site."],
  ];

  const TRANSCRICAO: Record<string, Fala[]> = {
    [AULA_MEIOSE]: FALAS.map(([quem, instante_ms, texto]) => ({ quem, instante_ms, texto })),
  };

  // ---- Dúvidas e respostas ----

  const DUVIDAS: { aula_id: string; topico: string; nota: string }[] = [
    { aula_id: AULA_MEIOSE, topico: "redução cromossômica", nota: "Achou que a célula continuava com 46 após a meiose I; corrigiu sozinha." },
    { aula_id: AULA_MEIOSE, topico: "crossing-over", nota: "Confundiu crossing-over com mutação." },
  ];

  const RESPOSTAS: {
    aula_id: string;
    aluno_id: string;
    questao: number;
    resposta: string;
    correta: boolean;
    feedback: string;
  }[] = [
    { aula_id: AULA_MEIOSE, aluno_id: ALUNO_ANA, questao: 1, resposta: "23", correta: true, feedback: "Isso: os gametas são haploides." },
    {
      aula_id: AULA_MEIOSE,
      aluno_id: ALUNO_ANA,
      questao: 2,
      resposta: "Na meiose II",
      correta: false,
      feedback: "A redução pela metade acontece na meiose I, quando os homólogos se separam.",
    },
  ];

  // ---- Artefatos (formato da T13, src/ia/pos-aula.ts) ----

  const origem = { provedor: "anthropic", modelo: "claude-opus-5-5", gerado_em: horarioRelativo(-1, 15, 25) };
  const fala = (ms: number) => {
    const f = TRANSCRICAO[AULA_MEIOSE].find((x) => x.instante_ms === ms)!;
    return { quem: f.quem, texto: f.texto };
  };

  const ELEMENTOS = PLANO_MEIOSE.desenhos_previstos.map((d) => ({ id: d.bloco_id, tipo: d.tipo, conteudo: d.conteudo, area: d.area }));

  const ARTEFATOS: Record<string, { tipo: string; conteudo: unknown }[]> = {
    [AULA_MEIOSE]: [
      {
        tipo: "topicos",
        conteudo: {
          topicos: [
            { titulo: "Cromossomos homólogos", descricao: "Pares com os mesmos genes, um do pai e outro da mãe.", instante_ms: 31_200, fala: fala(31_200) },
            { titulo: "Meiose I reduz pela metade", descricao: "Os homólogos se separam: de 46 para 23 cromossomos.", instante_ms: 52_300, fala: fala(52_300) },
            { titulo: "Crossing-over", descricao: "Troca de pedaços entre homólogos na prófase I; não é mutação.", instante_ms: 96_000, fala: fala(96_000) },
            { titulo: "Contagem no fim da meiose", descricao: "2n = 8 gera 4 células com 4 cromossomos cada.", instante_ms: 151_000, fala: fala(151_000) },
          ],
          ...origem,
        },
      },
      {
        tipo: "resumo",
        conteudo: {
          titulo: "Meiose em uma página",
          capitulo: "Capítulo 4 · Meiose (Biologia em contexto)",
          texto: `## O que é
  A meiose é a divisão que forma os **gametas** (óvulo e espermatozoide). Uma célula 2n vira **quatro células n**, todas diferentes.

  ## Meiose I
  - Os **cromossomos homólogos** (um do pai, outro da mãe) se separam.
  - É aqui que o número de cromossomos cai pela metade: 46 → 23.
  - Na prófase I acontece o **crossing-over**: os homólogos trocam pedaços.

  ## Meiose II
  - Parecida com a mitose: as cromátides-irmãs se separam.
  - O número de cromossomos não muda.

  ## Por que importa
  O crossing-over e a separação ao acaso dos homólogos geram **variabilidade genética**. Por isso irmãos não são iguais. Crossing-over **não é mutação**: nenhum gene novo aparece.`,
          ...origem,
        },
      },
      {
        tipo: "exercicios",
        conteudo: {
          exercicios: [
            {
              numero: 1,
              tipo: "multipla_escolha",
              enunciado: "Uma célula humana tem 46 cromossomos. Quantos cromossomos tem cada gameta?",
              alternativas: ["46", "23", "92", "12"],
              gabarito: "23",
              explicacao: "Os gametas são haploides (n): têm metade dos cromossomos da célula 2n.",
              duvida_relacionada: "redução cromossômica",
            },
            {
              numero: 2,
              tipo: "multipla_escolha",
              enunciado: "Em que etapa o número de cromossomos cai pela metade?",
              alternativas: ["Meiose I", "Meiose II", "Interfase", "Mitose"],
              gabarito: "Meiose I",
              explicacao: "Na meiose I os homólogos se separam; a meiose II separa cromátides-irmãs.",
              duvida_relacionada: "redução cromossômica",
            },
            {
              numero: 3,
              tipo: "multipla_escolha",
              enunciado: "O crossing-over é:",
              alternativas: [
                "Uma mutação que cria genes novos",
                "A troca de trechos entre cromossomos homólogos",
                "A separação das cromátides-irmãs",
                "A duplicação do DNA",
              ],
              gabarito: "A troca de trechos entre cromossomos homólogos",
              explicacao: "Ele mistura genes do pai e da mãe sem criar genes novos.",
              duvida_relacionada: "crossing-over",
            },
            {
              numero: 4,
              tipo: "aberta",
              enunciado: "Explique, com suas palavras, por que dois irmãos com os mesmos pais não são geneticamente idênticos.",
              alternativas: [],
              gabarito: "Porque na meiose o crossing-over e a separação ao acaso dos homólogos formam gametas diferentes.",
              explicacao: "Cada gameta recebe uma combinação diferente de genes do pai e da mãe.",
              duvida_relacionada: "crossing-over",
            },
            {
              numero: 5,
              tipo: "aberta",
              enunciado: "(ENEM, adaptada) Se uma espécie tem 2n = 8, quantas células e quantos cromossomos em cada uma resultam de uma meiose?",
              alternativas: [],
              gabarito: "Quatro células com 4 cromossomos cada.",
              explicacao: "A meiose forma 4 células haploides: n = 4.",
              duvida_relacionada: "",
            },
          ],
          ...origem,
        },
      },
      {
        tipo: "slides",
        conteudo: {
          slides: [
            { titulo: "Meiose", html: "<h2>Meiose</h2><p>Objetivos de hoje:</p><ul><li>Por que 4 células com metade dos cromossomos</li><li>Meiose I × meiose II</li><li>Crossing-over e variabilidade</li></ul><div data-desenho=\"b1\"></div>", desenhos: ["b1"] },
            { titulo: "Homólogos", html: "<h2>Cromossomos homólogos</h2><p>Um vem do <strong>pai</strong>, o outro da <strong>mãe</strong>.</p><div data-desenho=\"b2\"></div>", desenhos: ["b2"] },
            { titulo: "Meiose I", html: "<h2>Meiose I: a redução</h2><p>Os homólogos se separam: <strong>2n → n</strong>.</p><div data-desenho=\"b3\"></div>", desenhos: ["b3"] },
            { titulo: "Crossing-over", html: "<h2>Crossing-over</h2><p>Troca de pedaços entre homólogos na prófase I. <em>Não é mutação.</em></p><div data-desenho=\"b4\"></div>", desenhos: ["b4"] },
            { titulo: "Contando", html: "<h2>Contando cromossomos</h2><div data-desenho=\"b5\"></div><p>Com 2n = 8: 4 células com 4 cromossomos.</p>", desenhos: ["b5"] },
            { titulo: "Resumo", html: "<h2>Resumo</h2><p>A meiose forma quatro gametas. Cada um tem metade dos cromossomos. Todos são diferentes.</p><div data-desenho=\"b6\"></div>", desenhos: ["b6"] },
          ],
          elementos: ELEMENTOS,
          ...origem,
        },
      },
      {
        tipo: "pontos_de_atencao",
        conteudo: {
          pontos: [
            {
              ponto: "Em que etapa ocorre a redução cromossômica",
              motivo: "Disse primeiro que a célula continuava com 46 após a meiose I e errou a questão 2.",
              sugestao_proxima_aula: "Retomar com um diagrama lado a lado de meiose I e meiose II.",
            },
            {
              ponto: "Crossing-over × mutação",
              motivo: "Perguntou se crossing-over era mutação.",
              sugestao_proxima_aula: "Checar com uma pergunta rápida no início da próxima aula.",
            },
          ],
          ...origem,
        },
      },
    ],
  };

  // ---- Histórico da Ana (T33): aulas passadas para o painel de progresso ----
  // Acerto subindo ao longo de 3 semanas. Material mínimo (resumo, tópicos,
  // exercícios, pontos de atenção), sem plano nem transcrição.
  type Ex = { enunciado: string; alternativas: string[]; gabarito: string; explicacao: string; duvida: string };
  const HISTORICO: {
    n: number;
    disciplina: string;
    tema: string;
    dias: number;
    hora: number;
    resumo: string;
    topicos: [string, string][];
    exercicios: Ex[];
    acertos: boolean[];
    respostasErradas: string[];
    duvidas: [string, string][];
    ponto?: { ponto: string; motivo: string; sugestao: string };
  }[] = [
    {
      n: 11,
      disciplina: BIO,
      tema: "Ciclo celular",
      dias: -19,
      hora: 16,
      resumo: "- **Interfase**: a célula cresce e duplica o DNA (fases G1, S e G2).\n- **Divisão**: mitose ou meiose.\n- A maior parte da vida da célula é interfase.",
      topicos: [
        ["Interfase", "Fase mais longa: crescimento e duplicação do DNA."],
        ["Fases G1, S e G2", "O DNA é duplicado na fase S."],
      ],
      exercicios: [
        { enunciado: "Em que fase da interfase o DNA é duplicado?", alternativas: ["G1", "S", "G2", "Mitose"], gabarito: "S", explicacao: "S vem de síntese: é quando o DNA se duplica.", duvida: "fases da interfase" },
        { enunciado: "Qual é a fase mais longa do ciclo celular?", alternativas: ["Prófase", "Anáfase", "Interfase", "Telófase"], gabarito: "Interfase", explicacao: "A célula passa a maior parte do tempo em interfase.", duvida: "" },
        { enunciado: "O que acontece na fase G1?", alternativas: ["Crescimento da célula", "Duplicação do DNA", "Separação das cromátides", "Formação dos gametas"], gabarito: "Crescimento da célula", explicacao: "Em G1 a célula cresce e produz proteínas.", duvida: "fases da interfase" },
      ],
      acertos: [false, true, false],
      respostasErradas: ["G2", "Duplicação do DNA"],
      duvidas: [["fases da interfase", "Trocou G1 e S: achou que o DNA duplica logo no começo."]],
      ponto: { ponto: "Ordem das fases da interfase", motivo: "Errou duas questões sobre G1 e S.", sugestao: "Começar a próxima aula com a linha do tempo G1 → S → G2." },
    },
    {
      n: 12,
      disciplina: POR,
      tema: "Argumentação",
      dias: -16,
      hora: 15,
      resumo: "- **Tese**: a opinião que o texto defende.\n- **Argumentos**: as razões que sustentam a tese.\n- **Repertório**: dados, fatos e referências que dão força ao argumento.",
      topicos: [
        ["Tese × argumento", "A tese é a opinião; o argumento é o porquê."],
        ["Repertório sociocultural", "Dados e referências que fortalecem o argumento."],
      ],
      exercicios: [
        { enunciado: "Em um texto dissertativo, a tese é:", alternativas: ["O tema proposto", "A opinião defendida pelo autor", "Um dado estatístico", "A conclusão"], gabarito: "A opinião defendida pelo autor", explicacao: "A tese é o ponto de vista que o texto vai defender.", duvida: "tese × argumento" },
        { enunciado: "Qual destes é um argumento por dados?", alternativas: ["Eu acho que sim", "Segundo o IBGE, 30% dos jovens…", "Todos sabem disso", "É óbvio"], gabarito: "Segundo o IBGE, 30% dos jovens…", explicacao: "Argumento por dados usa números de fonte confiável.", duvida: "" },
        { enunciado: "Repertório sociocultural serve para:", alternativas: ["Enfeitar o texto", "Fortalecer o argumento", "Substituir a tese", "Aumentar o número de linhas"], gabarito: "Fortalecer o argumento", explicacao: "O repertório só vale se ajudar a sustentar o argumento.", duvida: "repertório sociocultural" },
      ],
      acertos: [false, true, false],
      respostasErradas: ["O tema proposto", "Enfeitar o texto"],
      duvidas: [
        ["tese × argumento", "Confundiu o tema da proposta com a tese."],
        ["repertório sociocultural", "Usou citação sem ligar ao argumento."],
      ],
      ponto: { ponto: "Diferença entre tema e tese", motivo: "Respondeu que a tese é o tema proposto.", sugestao: "Treinar a escrita de uma tese em uma frase para três temas." },
    },
    {
      n: 13,
      disciplina: MAT,
      tema: "Função do 2º grau",
      dias: -12,
      hora: 15,
      resumo: "- Forma: **f(x) = ax² + bx + c**, com a ≠ 0.\n- Se **a > 0**, a parábola abre para cima; se **a < 0**, para baixo.\n- **c** é onde a parábola corta o eixo y.",
      topicos: [
        ["Forma geral", "f(x) = ax² + bx + c, com a diferente de zero."],
        ["Concavidade", "O sinal de a decide se a parábola abre para cima ou para baixo."],
      ],
      exercicios: [
        { enunciado: "Em f(x) = −2x² + 3x + 1, a parábola abre para:", alternativas: ["Cima", "Baixo", "Direita", "Não é parábola"], gabarito: "Baixo", explicacao: "a = −2 é negativo, então a concavidade é para baixo.", duvida: "sinal do coeficiente a" },
        { enunciado: "Onde f(x) = x² − 4x + 3 corta o eixo y?", alternativas: ["y = 3", "y = −4", "y = 1", "y = 0"], gabarito: "y = 3", explicacao: "Com x = 0, f(0) = c = 3.", duvida: "" },
        { enunciado: "Qual destas é uma função do 2º grau?", alternativas: ["f(x) = 3x + 1", "f(x) = x² − 1", "f(x) = 5", "f(x) = 1/x"], gabarito: "f(x) = x² − 1", explicacao: "Tem termo x² com coeficiente diferente de zero.", duvida: "" },
      ],
      acertos: [false, true, true],
      respostasErradas: ["Cima"],
      duvidas: [["sinal do coeficiente a", "Olhou o sinal de b em vez de a para decidir a concavidade."]],
      ponto: { ponto: "Concavidade pelo sinal de a", motivo: "Errou a questão da parábola com a negativo.", sugestao: "Desenhar três parábolas variando só o sinal de a." },
    },
    {
      n: 14,
      disciplina: BIO,
      tema: "Mitose",
      dias: -8,
      hora: 16,
      resumo: "- Uma célula forma **duas células iguais** à original.\n- Fases: **prófase, metáfase, anáfase e telófase**.\n- Na **anáfase** as cromátides-irmãs vão para polos opostos.",
      topicos: [
        ["Fases da mitose", "Prófase, metáfase, anáfase e telófase."],
        ["Anáfase", "As cromátides-irmãs se separam e vão para os polos."],
      ],
      exercicios: [
        { enunciado: "Quantas células a mitose forma?", alternativas: ["1", "2", "4", "8"], gabarito: "2", explicacao: "A mitose forma duas células iguais à original.", duvida: "" },
        { enunciado: "Em que fase as cromátides-irmãs se separam?", alternativas: ["Prófase", "Metáfase", "Anáfase", "Telófase"], gabarito: "Anáfase", explicacao: "Na anáfase as cromátides são puxadas para os polos.", duvida: "anáfase × metáfase" },
        { enunciado: "Na metáfase, os cromossomos ficam:", alternativas: ["Espalhados", "Alinhados no meio da célula", "Nos polos", "Dentro do núcleo"], gabarito: "Alinhados no meio da célula", explicacao: "Eles se alinham na placa equatorial.", duvida: "anáfase × metáfase" },
      ],
      acertos: [true, false, true],
      respostasErradas: ["Metáfase"],
      duvidas: [["anáfase × metáfase", "Inverteu a ordem de metáfase e anáfase."]],
      ponto: { ponto: "Ordem metáfase → anáfase", motivo: "Disse que a separação acontece na metáfase.", sugestao: "Usar o mnemônico PMAT antes da meiose." },
    },
    {
      n: 15,
      disciplina: MAT,
      tema: "Raízes e cálculo do delta",
      dias: -4,
      hora: 15,
      resumo: "- **Δ = b² − 4ac**.\n- Δ > 0: duas raízes; Δ = 0: uma raiz; Δ < 0: nenhuma raiz real.\n- Raízes: **x = (−b ± √Δ) / 2a**.",
      topicos: [
        ["Cálculo do delta", "Δ = b² − 4ac."],
        ["Quantas raízes", "O sinal de Δ diz quantas raízes reais existem."],
      ],
      exercicios: [
        { enunciado: "Qual é o Δ de x² − 5x + 6?", alternativas: ["1", "−1", "25", "11"], gabarito: "1", explicacao: "Δ = 25 − 24 = 1.", duvida: "" },
        { enunciado: "Se Δ < 0, a equação tem:", alternativas: ["Duas raízes reais", "Uma raiz real", "Nenhuma raiz real", "Infinitas raízes"], gabarito: "Nenhuma raiz real", explicacao: "Não existe raiz quadrada real de número negativo.", duvida: "delta negativo" },
        { enunciado: "Quais são as raízes de x² − 5x + 6?", alternativas: ["2 e 3", "−2 e −3", "1 e 6", "5 e 6"], gabarito: "2 e 3", explicacao: "x = (5 ± 1) / 2, então 2 e 3.", duvida: "" },
      ],
      acertos: [true, true, true],
      respostasErradas: [],
      duvidas: [["delta negativo", "Perguntou o que significa não ter raiz real; entendeu com o gráfico."]],
    },
  ];

  for (const h of HISTORICO) {
    const id = `90000000-0000-4000-8000-${String(h.n).padStart(12, "0")}`;
    const gerado = { provedor: "anthropic", modelo: "claude-opus-5-5", gerado_em: horarioRelativo(h.dias, h.hora, 25) };
    AULAS.push({
      id,
      aluno_id: ALUNO_ANA,
      disciplina_id: h.disciplina,
      tema: h.tema,
      horario: horarioRelativo(h.dias, h.hora),
      estado: "entregue",
      link: null,
      modo: "socratico",
      sala: "meet",
      origem: "site",
      plano: null,
    });
    DUVIDAS.push(...h.duvidas.map(([topico, nota]) => ({ aula_id: id, topico, nota })));
    let erro = 0;
    RESPOSTAS.push(
      ...h.exercicios.map((e, i) => ({
        aula_id: id,
        aluno_id: ALUNO_ANA,
        questao: i + 1,
        resposta: h.acertos[i] ? e.gabarito : h.respostasErradas[erro++],
        correta: h.acertos[i],
        feedback: h.acertos[i] ? "Certo!" : e.explicacao,
      })),
    );
    ARTEFATOS[id] = [
      { tipo: "topicos", conteudo: { topicos: h.topicos.map(([titulo, descricao]) => ({ titulo, descricao, instante_ms: null, fala: null })), ...gerado } },
      { tipo: "resumo", conteudo: { titulo: h.tema, texto: h.resumo, ...gerado } },
      {
        tipo: "exercicios",
        conteudo: {
          exercicios: h.exercicios.map((e, i) => ({
            numero: i + 1,
            tipo: "multipla_escolha",
            enunciado: e.enunciado,
            alternativas: e.alternativas,
            gabarito: e.gabarito,
            explicacao: e.explicacao,
            duvida_relacionada: e.duvida,
          })),
          ...gerado,
        },
      },
      ...(h.ponto
        ? [{ tipo: "pontos_de_atencao", conteudo: { pontos: [{ ponto: h.ponto.ponto, motivo: h.ponto.motivo, sugestao_proxima_aula: h.ponto.sugestao }], ...gerado } }]
        : []),
    ];
  }

  return {
    CRONOGRAMA,
    AULA_MEIOSE,
    AULA_PARABOLA,
    PLANO_MEIOSE,
    AULAS,
    TRANSCRICAO,
    DUVIDAS,
    RESPOSTAS,
    ARTEFATOS,
  };
}
