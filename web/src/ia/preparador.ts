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

  // Nome assumido: `bncc_habilidades` (codigo, descricao, disciplina_id, serie?). Ausente → segue sem.
  const bncc = disciplinaId
    ? await consultarOpcional<Linha>(ROTULO, "bncc_habilidades", db.from("bncc_habilidades").select("*").eq("disciplina_id", disciplinaId).limit(30))
    : [];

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

/** Plano mínimo (spec 03): tema + objetivos, sem bloquear a chamada. */
export function planoMinimo(ctx: ContextoPreparo, aviso: string): PlanoAula {
  return completarPlano(
    {
      objetivos: [`Explicar com as próprias palavras o essencial de ${ctx.tema}`, `Resolver um exercício simples sobre ${ctx.tema}`],
      ponte_com_a_escola: { texto: "não encontrado", quando: "não encontrado", capitulo: "não encontrado" },
      roteiro: [],
      glossario: [],
      fontes: [],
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
