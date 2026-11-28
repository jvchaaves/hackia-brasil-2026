// T12 · Preparador (spec 03 + spec 10, contrato D08): consome `aula.agendada`,
// gera `aulas.plano` e move a aula para `preparada`.
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { gerar } from "@/src/ia";
import {
  consultarOpcional,
  descreverErro,
  ErroWorker,
  logger,
  processarFila,
  str,
  transicionarProvisorio,
  type Evento,
  type Resultado,
} from "@/src/ia/workers";
import {
  montarContextoAgente,
  montarPedidoPreparador,
  normalizarPreferencias,
  SISTEMA_PREPARADOR,
  type ContextoPreparo,
} from "@/src/prompts/preparador";

const ROTULO = "preparador";
const log = logger(ROTULO);

// Vocabulário do quadro (spec 05). `seta` e `destaque` entram separados.
export const TIPOS_ELEMENTO = ["titulo", "texto", "formula", "grafico_funcao", "diagrama", "figura", "seta", "destaque"] as const;
// Grade do quadro (proposta, ver relatório/DECISIONS): 3 colunas × 2 linhas, ~6 elementos visíveis.
export const AREAS_QUADRO = ["sup_esq", "sup_centro", "sup_dir", "inf_esq", "inf_centro", "inf_dir"] as const;

// Sem .min/.max: a saída estruturada do Claude rejeita restrições numéricas/de tamanho.
// Os limites ficam em .refine (validados aqui, fora do JSON Schema enviado).
const entre = (a: number, b: number) => (x: unknown[]) => x.length >= a && x.length <= b;

export const BlocoSchema = z.object({
  bloco_id: z.string(),
  passo: z.number().refine((n) => Number.isInteger(n) && n >= 1 && n <= 6, "passo deve ser 1–6 (spec 10)"),
  titulo: z.string(),
  explicacao: z.string(),
  desenho_previsto: z.object({
    tipo: z.enum(TIPOS_ELEMENTO),
    conteudo: z.string(),
    area: z.enum(AREAS_QUADRO),
  }),
  checagem: z.object({
    pergunta: z.string(),
    resposta_esperada: z.string(),
    erros_comuns: z.array(z.string()),
  }),
});
export type Bloco = z.infer<typeof BlocoSchema>;

/** O que a IA gera. O resto do plano é derivado ou vem do banco. */
export const PlanoIASchema = z.object({
  objetivos: z.array(z.string()).refine(entre(2, 3), "2–3 objetivos"),
  ponte_com_a_escola: z.object({
    texto: z.string(),
    quando: z.string(),
    capitulo: z.string(),
  }),
  roteiro: z
    .array(BlocoSchema)
    .refine(entre(4, 8), "roteiro com 4–8 blocos")
    .refine((r) => r.some((b) => b.passo === 3), "roteiro precisa de explicação (passo 3)"),
  glossario: z.array(z.object({ termo: z.string(), definicao: z.string() })),
  fontes: z.array(z.object({ item: z.string(), fonte: z.string() })),
});
export type PlanoIA = z.infer<typeof PlanoIASchema>;

/** `aulas.plano` (D08). */
export interface PlanoAula extends PlanoIA {
  desenhos_previstos: { bloco_id: string; tipo: string; conteudo: string; area: string }[];
  perguntas_checagem: { bloco_id: string; pergunta: string; resposta_esperada: string; erros_comuns: string[] }[];
  duvidas_anteriores: string[];
  preferencias: string[];
  contexto_agente: string;
  meta: { gerado_em: string; minimo: boolean; provedor?: string; modelo?: string; aviso?: string };
}

type Linha = Record<string, unknown>;

async function carregarContexto(db: SupabaseClient, aula: Linha): Promise<ContextoPreparo> {
  const aulaId = str(aula.id);
  const alunoId = str(aula.aluno_id);
  const disciplinaId = str(aula.disciplina_id);

  const [aluno] = alunoId ? await consultarOpcional<Linha>(ROTULO, "alunos", db.from("alunos").select("*").eq("id", alunoId).limit(1)) : [];
  const [disciplina] = disciplinaId
    ? await consultarOpcional<Linha>(ROTULO, "disciplinas", db.from("disciplinas").select("*").eq("id", disciplinaId).limit(1))
    : [];
  const turmaId = str(aluno?.turma_id);
  const [turma] = turmaId ? await consultarOpcional<Linha>(ROTULO, "turmas", db.from("turmas").select("*").eq("id", turmaId).limit(1)) : [];

  let cronograma: Linha[] = [];
  if (turmaId) {
    let q = db.from("cronograma_itens").select("*").eq("turma_id", turmaId);
    if (disciplinaId) q = q.eq("disciplina_id", disciplinaId);
    cronograma = await consultarOpcional<Linha>(ROTULO, "cronograma_itens", q.order("data", { ascending: false }).limit(15));
  }

  let livros: Linha[] = [];
  if (disciplinaId) {
    let q = db.from("livros").select("*").eq("disciplina_id", disciplinaId);
    if (turma?.escola_id) q = q.eq("escola_id", str(turma.escola_id));
    livros = await consultarOpcional<Linha>(ROTULO, "livros", q.limit(2));
  }

  // BNCC: não há tabela nas migrations (revisão #12); o prompt recebe "não encontrado".
  // Se a tabela entrar no núcleo, registrar na DECISIONS e voltar a consultar aqui.
  const bncc: Linha[] = [];

  // Dúvidas e pontos de atenção das aulas anteriores do mesmo aluno (spec 03 e 06).
  let duvidas: Linha[] = [];
  let pontos: Linha[] = [];
  if (alunoId) {
    const anteriores = await consultarOpcional<Linha>(
      ROTULO,
      "aulas",
      db.from("aulas").select("id").eq("aluno_id", alunoId).neq("id", aulaId).order("horario", { ascending: false }).limit(10),
    );
    const ids = anteriores.map((a) => str(a.id)).filter(Boolean);
    if (ids.length) {
      duvidas = await consultarOpcional<Linha>(ROTULO, "aula_duvidas", db.from("aula_duvidas").select("*").in("aula_id", ids).limit(30));
      pontos = await consultarOpcional<Linha>(
        ROTULO,
        "aula_artefatos",
        db.from("aula_artefatos").select("aula_id, conteudo").eq("tipo", "pontos_de_atencao").in("aula_id", ids).limit(5),
      );
    }
  }

  return {
    tema: str(aula.tema) || "tema não informado",
    modo: str(aula.modo) || "socratico",
    disciplina: str(disciplina?.nome) || "disciplina não informada",
    aluno: { nome: str(aluno?.nome) || "aluno", serie: str(turma?.serie) },
    preferencias: normalizarPreferencias(aluno?.preferencias),
    cronograma,
    livros,
    bncc,
    duvidasAnteriores: duvidas.map((d) => [str(d.topico), str(d.nota)].filter(Boolean).join(": ")).filter(Boolean),
    pontosDeAtencao: pontos.map((p) => p.conteudo),
  };
}

function completarPlano(
  ia: PlanoIA,
  ctx: ContextoPreparo,
  meta: PlanoAula["meta"],
): PlanoAula {
  const base = {
    ...ia,
    desenhos_previstos: ia.roteiro.map((b) => ({ bloco_id: b.bloco_id, ...b.desenho_previsto })),
    perguntas_checagem: ia.roteiro.map((b) => ({ bloco_id: b.bloco_id, ...b.checagem })),
    duvidas_anteriores: ctx.duvidasAnteriores,
    preferencias: ctx.preferencias,
    meta,
  };
  return { ...base, contexto_agente: montarContextoAgente(ctx, base) };
}

/** Último item do cronograma da turma para o tema (ou o mais recente), para a ponte do plano mínimo. */
function itemPonte(ctx: ContextoPreparo): Linha | undefined {
  const tema = ctx.tema.toLowerCase();
  return ctx.cronograma.find((c) => str(c.topico).toLowerCase().includes(tema)) ?? ctx.cronograma[0];
}

/**
 * Plano mínimo (spec 03, revisão #13): sem IA, ainda sai um roteiro de 4 blocos
 * genéricos nos passos da spec 10 (ponte → sondagem → explicação → checagem),
 * para o agente de voz nunca entrar sem roteiro.
 */
export function planoMinimo(ctx: ContextoPreparo, aviso: string): PlanoAula {
  const t = ctx.tema;
  const item = itemPonte(ctx);
  const ponte = item
    ? {
        texto: `Na escola, a turma viu "${str(item.topico)}".`,
        quando: str(item.data) || "não encontrado",
        capitulo: str(item.capitulo) ? `Capítulo ${str(item.capitulo)}${str(item.secao) ? ` · ${str(item.secao)}` : ""}` : "não encontrado",
      }
    : { texto: "não encontrado", quando: "não encontrado", capitulo: "não encontrado" };

  const roteiro: Bloco[] = [
    {
      bloco_id: "b1",
      passo: 1,
      titulo: "Ponte com a escola",
      explicacao: item
        ? `Ligar a aula ao que a turma viu na escola: "${str(item.topico)}". Perguntar o que o aluno lembra dessa aula.`
        : `Apresentar o tema ${t} e perguntar onde o aluno já ouviu falar dele.`,
      desenho_previsto: { tipo: "titulo", conteudo: t, area: "sup_centro" },
      checagem: {
        pergunta: `O que você lembra da aula sobre ${t} na escola?`,
        resposta_esperada: "Qualquer lembrança, mesmo parcial; serve para ajustar o nível.",
        erros_comuns: ["Dizer que não lembra nada: começar do mais básico"],
      },
    },
    {
      bloco_id: "b2",
      passo: 2,
      titulo: "Sondagem",
      explicacao: `Fazer uma ou duas perguntas simples para descobrir o que o aluno já sabe sobre ${t} e ajustar o nível.`,
      desenho_previsto: { tipo: "texto", conteudo: `O que você já sabe sobre ${t}?`, area: "sup_esq" },
      checagem: {
        pergunta: `Como você explicaria ${t} para um colega, em uma frase?`,
        resposta_esperada: "Uma ideia central do tema, nas palavras do aluno.",
        erros_comuns: ["Repetir uma definição decorada sem entender"],
      },
    },
    {
      bloco_id: "b3",
      passo: 3,
      titulo: "Explicação da ideia principal",
      explicacao: `Explicar a ideia principal de ${t} em frases curtas, com um exemplo concreto. Desenhar antes de falar. Uma ideia por vez.`,
      desenho_previsto: { tipo: "texto", conteudo: `${t}: ideia principal + exemplo`, area: "sup_dir" },
      checagem: {
        pergunta: "Qual foi a ideia principal que acabamos de ver?",
        resposta_esperada: "A ideia central explicada no bloco, com as palavras do aluno.",
        erros_comuns: ["Confundir o exemplo com a regra"],
      },
    },
    {
      bloco_id: "b4",
      passo: 4,
      titulo: "Checagem e fecho",
      explicacao: `Pedir que o aluno explique ${t} com as próprias palavras e resolva um exemplo curto. Completar o que faltar e dizer o que vem na próxima aula.`,
      desenho_previsto: { tipo: "texto", conteudo: `Explique ${t} com suas palavras`, area: "inf_centro" },
      checagem: {
        pergunta: `Me resume em uma frase: o que é ${t}?`,
        resposta_esperada: "Um resumo correto da ideia principal.",
        erros_comuns: ["Resumo incompleto: completar sem dar a resposta pronta"],
      },
    },
  ];

  return completarPlano(
    {
      objetivos: [`Explicar com as próprias palavras o essencial de ${t}`, `Resolver um exercício simples sobre ${t}`],
      ponte_com_a_escola: ponte,
      roteiro,
      glossario: [],
      fontes: item ? [{ item: "Ponte com a escola", fonte: "Cronograma da turma" }] : [],
    },
    ctx,
    { gerado_em: new Date().toISOString(), minimo: true, aviso },
  );
}

/** Gera o plano. Nunca lança por falha de IA: cai no plano mínimo. */
export async function gerarPlano(ctx: ContextoPreparo): Promise<PlanoAula> {
  try {
    const r = await gerar({
      sistema: SISTEMA_PREPARADOR,
      mensagens: [{ papel: "user", conteudo: montarPedidoPreparador(ctx) }],
      schema: PlanoIASchema,
    });
    return completarPlano(r.objeto, ctx, {
      gerado_em: new Date().toISOString(),
      minimo: false,
      provedor: r.provedor,
      modelo: r.modelo,
    });
  } catch (e) {
    const aviso = `IA esgotada, plano mínimo: ${(e as Error)?.message ?? e}`;
    log.aviso(aviso);
    return planoMinimo(ctx, aviso);
  }
}

export async function prepararAula(db: SupabaseClient, ev: Evento): Promise<{ resultado: Resultado; detalhe?: string }> {
  const { data, error } = await db.from("aulas").select("*").eq("id", ev.aula_id).limit(1);
  if (error) throw new ErroWorker(descreverErro("aulas", error));
  const aula = data?.[0] as Linha | undefined;
  if (!aula) return { resultado: "ignorado", detalhe: "aula não encontrada" };
  if (aula.estado !== "agendada") return { resultado: "ignorado", detalhe: `estado atual "${str(aula.estado)}"` };

  const ctx = await carregarContexto(db, aula);
  const plano = await gerarPlano(ctx);
  await transicionarProvisorio(db, ROTULO, ev.aula_id, "agendada", "preparada", { plano });

  return plano.meta.minimo
    ? { resultado: "plano_minimo", detalhe: plano.meta.aviso }
    : { resultado: "feito", detalhe: `${plano.roteiro.length} blocos via ${plano.meta.provedor}` };
}

export function processarFilaPreparador() {
  return processarFila({ tipo: "aula.agendada", rotulo: ROTULO, tratar: prepararAula });
}
