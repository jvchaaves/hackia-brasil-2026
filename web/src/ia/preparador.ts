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
import { agendarBotDaAula } from "@/src/nucleo/bot";
import type { Area, Elemento, PecaFigura } from "@/src/quadro/tipos";
import {
  montarContextoAgente,
  montarPedidoPreparador,
  normalizarPreferencias,
  SISTEMA_PREPARADOR,
  type ContextoPreparo,
} from "@/src/prompts/preparador";

const ROTULO = "preparador";
const log = logger(ROTULO);

// Vocabulário do quadro (spec 05, D15; tipos em src/quadro/tipos.ts). `destaque` é evento à parte
// (ferramenta `destacar` do agente), então não entra no desenho previsto do plano.
export const TIPOS_DESENHO = ["titulo", "texto", "formula", "grafico_funcao", "diagrama", "figura", "seta"] as const;
// Grade da D15 (1280×720): faixa do título, 6 células, 3 colunas inteiras e 2 linhas inteiras.
export const AREAS_QUADRO = [
  "topo",
  "sup_esq",
  "sup_centro",
  "sup_dir",
  "inf_esq",
  "inf_centro",
  "inf_dir",
  "esquerda",
  "centro",
  "direita",
  "superior",
  "inferior",
] as const satisfies readonly Area[];
export const FORMAS_DIAGRAMA = ["fluxo", "ciclo", "mapa"] as const;
export const PECAS_FIGURA = ["celula", "cromossomo", "triangulo", "atomo", "fracao"] as const satisfies readonly PecaFigura[];

// Sem .min/.max: a saída estruturada do Claude rejeita restrições numéricas/de tamanho.
// Os limites ficam em .refine (validados aqui, fora do JSON Schema enviado).
const entre = (a: number, b: number) => (x: unknown[]) => x.length >= a && x.length <= b;

// ---- Desenho previsto: o que a IA gera ----
// Para caber em qualquer provedor (Claude/OpenAI/Ollama), todo campo é obrigatório: "" / [] / 0 = ausente.
// `normalizarDesenho` tira os vazios e devolve o `conteudo` exato da D15.
// `z.union` (anyOf no JSON Schema) em vez de `z.discriminatedUnion` (oneOf), que a saída estruturada não garante;
// o discriminador continua sendo `tipo` (enum de um valor em cada ramo).
const faixa = z.array(z.number()).refine((a) => a.length === 0 || (a.length === 2 && a[0] < a[1]), "faixa: [] ou [min, max]");
const desenhoIA = <T extends (typeof TIPOS_DESENHO)[number], C extends z.ZodType>(tipo: T, conteudo: C) =>
  z.object({ tipo: z.enum([tipo]), conteudo, area: z.enum(AREAS_QUADRO) });

export const DesenhoIASchema = z.union([
  desenhoIA("titulo", z.object({ texto: z.string() })),
  desenhoIA("texto", z.object({ itens: z.array(z.string()).refine(entre(1, 4), "texto: 1–4 itens curtos") })),
  desenhoIA("formula", z.object({ tex: z.string(), legenda: z.string() })),
  desenhoIA(
    "grafico_funcao",
    z.object({
      expressao: z.string(),
      x: faixa,
      y: faixa,
      pontos: z.array(z.object({ x: z.number(), y: z.number(), rotulo: z.string() })),
      rotulo: z.string(),
    }),
  ),
  desenhoIA(
    "diagrama",
    z
      .object({
        forma: z.enum(FORMAS_DIAGRAMA),
        nos: z.array(z.object({ id: z.string(), texto: z.string() })).refine(entre(2, 6), "diagrama: 2–6 nós"),
        ligacoes: z.array(z.object({ de: z.string(), para: z.string(), rotulo: z.string() })),
      })
      .refine(
        (d) => d.ligacoes.every((l) => d.nos.some((n) => n.id === l.de) && d.nos.some((n) => n.id === l.para)),
        "diagrama: ligação para nó inexistente",
      ),
  ),
  desenhoIA(
    "figura",
    z
      .object({
        peca: z.enum(PECAS_FIGURA),
        rotulos: z.array(z.object({ parte: z.string(), texto: z.string() })),
        legenda: z.string(),
        partes: z.number(),
        pintadas: z.number(),
      })
      .refine(
        (f) => f.peca !== "fracao" || (Number.isInteger(f.partes) && f.partes >= 1 && f.pintadas >= 0 && f.pintadas <= f.partes),
        "fracao precisa de partes ≥ 1 e 0 ≤ pintadas ≤ partes",
      ),
  ),
  desenhoIA("seta", z.object({ de: z.string(), para: z.string(), rotulo: z.string() })),
]);
export type DesenhoIA = z.infer<typeof DesenhoIASchema>;

// ---- Desenho previsto: a forma gravada em `aulas.plano` (exatamente a D15) ----
const opc = <T extends z.ZodType>(t: T) => t.optional();
const desenhoD15 = <T extends (typeof TIPOS_DESENHO)[number], C extends z.ZodType>(tipo: T, conteudo: C) =>
  z.object({ tipo: z.literal(tipo), conteudo, area: z.enum(AREAS_QUADRO) });

/** Validação da forma final (D15). Não vai para o provedor; serve para testes e consumidores. */
export const DesenhoPlanoSchema = z.discriminatedUnion("tipo", [
  desenhoD15("titulo", z.object({ texto: z.string() })),
  desenhoD15("texto", z.object({ itens: opc(z.array(z.string()).max(4)), texto: opc(z.string()) })),
  desenhoD15("formula", z.object({ tex: z.string(), legenda: opc(z.string()) })),
  desenhoD15(
    "grafico_funcao",
    z.object({
      expressao: z.string(),
      x: opc(z.tuple([z.number(), z.number()])),
      y: opc(z.tuple([z.number(), z.number()])),
      pontos: opc(z.array(z.object({ x: z.number(), y: z.number(), rotulo: opc(z.string()) }))),
      rotulo: opc(z.string()),
    }),
  ),
  desenhoD15(
    "diagrama",
    z.object({
      forma: z.enum(FORMAS_DIAGRAMA),
      nos: z.array(z.object({ id: z.string(), texto: z.string() })),
      ligacoes: opc(z.array(z.object({ de: z.string(), para: z.string(), rotulo: opc(z.string()) }))),
    }),
  ),
  desenhoD15(
    "figura",
    z.object({
      peca: z.enum(PECAS_FIGURA),
      rotulos: opc(z.record(z.string(), z.string())),
      legenda: opc(z.string()),
      partes: opc(z.number()),
      pintadas: opc(z.number()),
    }),
  ),
  desenhoD15("seta", z.object({ de: z.string(), para: z.string(), rotulo: opc(z.string()) })),
]);

type ElementoPrevisto = Exclude<Elemento, { tipo: "destaque" }>;
/** `desenho_previsto` gravado: `{tipo, conteudo, area}` com o conteúdo dos tipos do quadro (src/quadro/tipos.ts). */
export type DesenhoPlano = { [K in ElementoPrevisto["tipo"]]: { tipo: K; conteudo: Extract<ElementoPrevisto, { tipo: K }>["conteudo"]; area: Area } }[ElementoPrevisto["tipo"]];

const cheio = (s: string) => s.trim() !== "";
const semVazios = <T extends Record<string, unknown>>(o: T): T =>
  Object.fromEntries(
    Object.entries(o).filter(([, v]) => !(v === "" || v === undefined || (Array.isArray(v) && v.length === 0))),
  ) as T;

/** IA → D15: tira "", [] e 0 de campo opcional; `rotulos` vira objeto. */
export function normalizarDesenho(d: DesenhoIA): DesenhoPlano {
  const { area } = d;
  switch (d.tipo) {
    case "titulo":
      return { tipo: d.tipo, area, conteudo: { texto: d.conteudo.texto } };
    case "texto":
      return { tipo: d.tipo, area, conteudo: { itens: d.conteudo.itens.filter(cheio) } };
    case "formula":
      return { tipo: d.tipo, area, conteudo: semVazios({ tex: d.conteudo.tex, legenda: d.conteudo.legenda.trim() }) };
    case "grafico_funcao": {
      const c = d.conteudo;
      return {
        tipo: d.tipo,
        area,
        conteudo: semVazios({
          expressao: c.expressao,
          x: c.x.length === 2 ? ([c.x[0], c.x[1]] as [number, number]) : undefined,
          y: c.y.length === 2 ? ([c.y[0], c.y[1]] as [number, number]) : undefined,
          pontos: c.pontos.map((p) => semVazios({ x: p.x, y: p.y, rotulo: p.rotulo.trim() })),
          rotulo: c.rotulo.trim(),
        }),
      };
    }
    case "diagrama":
      return {
        tipo: d.tipo,
        area,
        conteudo: semVazios({
          forma: d.conteudo.forma,
          nos: d.conteudo.nos,
          ligacoes: d.conteudo.ligacoes.map((l) => semVazios({ de: l.de, para: l.para, rotulo: l.rotulo.trim() })),
        }),
      };
    case "figura": {
      const c = d.conteudo;
      const rotulos = Object.fromEntries(c.rotulos.filter((r) => cheio(r.parte) && cheio(r.texto)).map((r) => [r.parte.trim(), r.texto.trim()]));
      const fracao = c.peca === "fracao";
      return {
        tipo: d.tipo,
        area,
        conteudo: semVazios({
          peca: c.peca,
          rotulos: Object.keys(rotulos).length ? rotulos : undefined,
          legenda: c.legenda.trim(),
          partes: fracao ? c.partes : undefined,
          pintadas: fracao ? c.pintadas : undefined,
        }),
      };
    }
    case "seta":
      return { tipo: d.tipo, area, conteudo: semVazios({ de: d.conteudo.de, para: d.conteudo.para, rotulo: d.conteudo.rotulo.trim() }) };
  }
}

export const BlocoSchema = z.object({
  bloco_id: z.string(),
  passo: z.number().refine((n) => Number.isInteger(n) && n >= 1 && n <= 6, "passo deve ser 1–6 (spec 10)"),
  titulo: z.string(),
  explicacao: z.string(),
  desenho_previsto: DesenhoIASchema,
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

export type BlocoPlano = Omit<Bloco, "desenho_previsto"> & { desenho_previsto: DesenhoPlano };

/** Plano que o preparador gera hoje (D08 + D15 + D16): conteúdo por tipo e campos da aula no topo. */
export interface PlanoGerado extends Omit<PlanoIA, "roteiro"> {
  tema: string;
  disciplina: string;
  serie: string;
  modo: string;
  roteiro: BlocoPlano[];
  desenhos_previstos: ({ bloco_id: string } & DesenhoPlano)[];
  perguntas_checagem: { bloco_id: string; pergunta: string; resposta_esperada: string; erros_comuns: string[] }[];
  duvidas_anteriores: string[];
  preferencias: string[];
  contexto_agente: string;
  meta: { gerado_em: string; minimo: boolean; provedor?: string; modelo?: string; aviso?: string };
}

/**
 * Formato antigo (antes da T27): `conteudo` em texto livre e sem tema/disciplina/serie/modo.
 * Ainda pode estar gravado em `aulas.plano` (e no dataset demo); o agente aceita os dois.
 */
export interface PlanoAulaV1 extends Omit<PlanoGerado, "tema" | "disciplina" | "serie" | "modo" | "roteiro" | "desenhos_previstos"> {
  roteiro: (Omit<Bloco, "desenho_previsto"> & { desenho_previsto: { tipo: string; conteudo: string; area: string } })[];
  desenhos_previstos: { bloco_id: string; tipo: string; conteudo: string; area: string }[];
}

/** O que pode estar em `aulas.plano`. O preparador só escreve `PlanoGerado`. */
export type PlanoAula = PlanoGerado | PlanoAulaV1;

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
    // T36: até 7 dias depois da aula (provas próximas entram). Sem isso, itens lançados
    // para meses à frente ocupavam a janela de 15 e empurravam para fora o que o
    // professor acabou de postar no portal.
    const diaAula = new Date(str(aula.horario) || Date.now());
    if (!Number.isNaN(diaAula.getTime())) {
      const ate = new Date(diaAula.getTime() + 7 * 24 * 60 * 60 * 1000).toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
      q = q.lte("data", ate);
    }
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
  meta: PlanoGerado["meta"],
): PlanoGerado {
  const roteiro: BlocoPlano[] = ia.roteiro.map((b) => ({ ...b, desenho_previsto: normalizarDesenho(b.desenho_previsto) }));
  const base = {
    tema: ctx.tema,
    disciplina: ctx.disciplina,
    serie: ctx.aluno.serie || "não informada",
    modo: ctx.modo,
    ...ia,
    roteiro,
    desenhos_previstos: roteiro.map((b) => ({ bloco_id: b.bloco_id, ...b.desenho_previsto })),
    perguntas_checagem: roteiro.map((b) => ({ bloco_id: b.bloco_id, ...b.checagem })),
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
export function planoMinimo(ctx: ContextoPreparo, aviso: string): PlanoGerado {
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
      desenho_previsto: { tipo: "titulo", conteudo: { texto: t }, area: "topo" },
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
      desenho_previsto: { tipo: "texto", conteudo: { itens: [`O que você já sabe sobre ${t}?`] }, area: "sup_esq" },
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
      desenho_previsto: { tipo: "texto", conteudo: { itens: [`${t}: ideia principal`, "Exemplo concreto"] }, area: "sup_centro" },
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
      desenho_previsto: { tipo: "texto", conteudo: { itens: [`Explique ${t} com suas palavras`, "Um exemplo curto"] }, area: "sup_dir" },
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
export async function gerarPlano(ctx: ContextoPreparo): Promise<PlanoGerado> {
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
  // D11/D27: aula preparada agenda o Sápio no Meet (nunca lança; o resultado vai para o log).
  if (await transicionarProvisorio(db, ROTULO, ev.aula_id, "agendada", "preparada", { plano })) await agendarBotDaAula(ev.aula_id);

  return plano.meta.minimo
    ? { resultado: "plano_minimo", detalhe: plano.meta.aviso }
    : { resultado: "feito", detalhe: `${plano.roteiro.length} blocos via ${plano.meta.provedor}` };
}

export function processarFilaPreparador() {
  return processarFila({ tipo: "aula.agendada", rotulo: ROTULO, tratar: prepararAula });
}
