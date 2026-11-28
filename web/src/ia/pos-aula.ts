// T13 · Pós-aula (spec 06, contrato D08): consome `aula.concluida`, gera os 5 artefatos
// em `aula_artefatos` e move a aula para `entregue`. Falha esgotada: a aula fica
// `concluida` e nenhuma linha é criada (o site mostra "em preparo").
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
import { DesenhoIASchema, normalizarDesenho } from "@/src/ia/preparador";
import {
  conteudoAntigo,
  montarPedidoMaterial,
  montarPedidoSlides,
  SISTEMA_POS_AULA,
  type ContextoPosAula,
  type Fala,
  type ElementoQuadro,
} from "@/src/prompts/pos-aula";

const ROTULO = "pos-aula";
const log = logger(ROTULO);

const entre = (a: number, b: number) => (x: unknown[]) => x.length >= a && x.length <= b;

// Sem .min/.max (saída estruturada do Claude não aceita); limites em .refine.
export const MaterialSchema = z.object({
  topicos: z
    .array(z.object({ titulo: z.string(), descricao: z.string(), instante_ms: z.number() }))
    .refine(entre(3, 6), "3–6 tópicos"),
  resumo: z.object({ titulo: z.string(), texto: z.string(), capitulo: z.string() }),
  exercicios: z
    .array(
      z.object({
        numero: z.number(),
        tipo: z.enum(["multipla_escolha", "aberta"]),
        enunciado: z.string(),
        alternativas: z.array(z.string()),
        gabarito: z.string(),
        explicacao: z.string(),
        duvida_relacionada: z.string(),
      }),
    )
    .refine((x) => x.length === 5, "exatamente 5 exercícios"),
  pontos_de_atencao: z.array(
    z.object({ ponto: z.string(), motivo: z.string(), sugestao_proxima_aula: z.string() }),
  ),
});

// `desenhos_novos` usa o mesmo vocabulário D15 do preparador (T27): redesenha o que veio
// em texto livre (plano/quadro antigo) e cria desenho para slide que não tem.
export const SlidesSchema = z.object({
  slides: z
    .array(z.object({ titulo: z.string(), html: z.string(), desenhos: z.array(z.string()) }))
    .refine(entre(5, 8), "5–8 slides"),
  desenhos_novos: z.array(z.object({ id: z.string(), desenho: DesenhoIASchema })).refine(entre(0, 6), "0–6 desenhos novos"),
});

type Material = z.infer<typeof MaterialSchema>;
type Slides = z.infer<typeof SlidesSchema>;
type Linha = Record<string, unknown>;

/** Leva o instante citado para a fala real mais próxima e anexa o trecho dela. */
function ancorarTopicos(topicos: Material["topicos"], falas: Fala[]) {
  return topicos.map((t) => {
    let melhor = falas[0];
    for (const f of falas) if (Math.abs(f.instante_ms - t.instante_ms) < Math.abs(melhor.instante_ms - t.instante_ms)) melhor = f;
    return { ...t, instante_ms: melhor.instante_ms, fala: { quem: melhor.quem, texto: melhor.texto.slice(0, 280) } };
  });
}

/**
 * Elementos do artefato `slides`: os do quadro/plano (já D15) mais os `desenhos_novos` da IA,
 * normalizados como no preparador. Novo com id de um antigo substitui o texto livre; novo
 * com id de um elemento já tipado é ignorado (o que foi desenhado na aula manda).
 */
export function montarElementosSlides(base: ElementoQuadro[], novos: Slides["desenhos_novos"]): ElementoQuadro[] {
  const porId = new Map(base.map((e) => [e.id, e]));
  for (const { id, desenho } of novos) {
    const chave = id.trim();
    if (!chave || desenho.tipo === "seta") continue;
    const atual = porId.get(chave);
    if (atual && !conteudoAntigo(atual)) continue;
    const d = normalizarDesenho(desenho);
    porId.set(chave, { id: chave, tipo: d.tipo, conteudo: d.conteudo, area: d.area });
  }
  return [...porId.values()];
}

/** Elementos desenhados, de `quadro_eventos` (D08: payload {tipo:"desenhar", elementos:[...]}). */
function extrairElementos(linhas: Linha[]): ElementoQuadro[] {
  const vistos = new Map<string, ElementoQuadro>();
  for (const l of linhas) {
    const p = l.payload as { tipo?: string; elementos?: ElementoQuadro[] } | null;
    if (p?.tipo !== "desenhar" || !Array.isArray(p.elementos)) continue;
    for (const e of p.elementos) if (e?.id) vistos.set(String(e.id), e);
  }
  return [...vistos.values()];
}

async function carregarContexto(db: SupabaseClient, aula: Linha): Promise<ContextoPosAula> {
  const aulaId = str(aula.id);
  const { data, error } = await db
    .from("aula_transcricao")
    .select("quem, texto, instante_ms")
    .eq("aula_id", aulaId)
    .order("instante_ms", { ascending: true });
  if (error) throw new ErroWorker(descreverErro("aula_transcricao", error));
  const falas = ((data ?? []) as Linha[])
    .map((f) => ({ quem: str(f.quem), texto: str(f.texto), instante_ms: Number(f.instante_ms) || 0 }))
    .filter((f) => f.texto.trim());

  const duvidas = await consultarOpcional<Linha>(ROTULO, "aula_duvidas", db.from("aula_duvidas").select("*").eq("aula_id", aulaId));
  const quadro = await consultarOpcional<Linha>(
    ROTULO,
    "quadro_eventos",
    db.from("quadro_eventos").select("seq, payload").eq("aula_id", aulaId).order("seq", { ascending: true }),
  );
  const [aluno] = aula.aluno_id
    ? await consultarOpcional<Linha>(ROTULO, "alunos", db.from("alunos").select("*").eq("id", str(aula.aluno_id)).limit(1))
    : [];
  const [turma] = aluno?.turma_id
    ? await consultarOpcional<Linha>(ROTULO, "turmas", db.from("turmas").select("*").eq("id", str(aluno.turma_id)).limit(1))
    : [];

  const plano = (aula.plano ?? null) as ContextoPosAula["plano"];
  // Sem quadro gravado, usa os desenhos previstos no plano para os slides.
  let elementos = extrairElementos(quadro);
  if (!elementos.length && plano?.desenhos_previstos?.length) {
    elementos = plano.desenhos_previstos.map((d) => ({ id: d.bloco_id, tipo: d.tipo, conteudo: d.conteudo, area: d.area }));
  }

  return {
    tema: str(aula.tema) || "tema não informado",
    aluno: { nome: str(aluno?.nome) || "aluno", serie: str(turma?.serie) },
    plano,
    falas,
    duvidas: duvidas.map((d) => [str(d.topico), str(d.nota)].filter(Boolean).join(": ")).filter(Boolean),
    elementos,
  };
}

/** Gera os cinco artefatos. Lança se a IA esgotar (quem chama decide o fallback). */
export async function gerarArtefatos(ctx: ContextoPosAula) {
  // Duas chamadas em paralelo: menos risco de cortar em max_tokens e mais rápido (meta ~2 min).
  const [m, s] = await Promise.all([
    gerar({ sistema: SISTEMA_POS_AULA, mensagens: [{ papel: "user", conteudo: montarPedidoMaterial(ctx) }], schema: MaterialSchema }),
    gerar({ sistema: SISTEMA_POS_AULA, mensagens: [{ papel: "user", conteudo: montarPedidoSlides(ctx) }], schema: SlidesSchema }),
  ]);
  const material: Material = m.objeto;
  const slides: Slides = s.objeto;

  if (ctx.duvidas.length && !material.exercicios.some((e) => e.duvida_relacionada.trim())) {
    log.aviso("nenhum exercício ligado a dúvida registrada (spec 06 pede pelo menos um)");
  }
  const origem = { provedor: m.provedor, modelo: m.modelo, gerado_em: new Date().toISOString() };
  return {
    topicos: { topicos: ancorarTopicos(material.topicos, ctx.falas), ...origem },
    resumo: { ...material.resumo, ...origem },
    exercicios: { exercicios: material.exercicios, ...origem },
    slides: {
      slides: slides.slides,
      elementos: montarElementosSlides(ctx.elementos, slides.desenhos_novos),
      provedor: s.provedor,
      modelo: s.modelo,
      gerado_em: origem.gerado_em,
    },
    pontos_de_atencao: { pontos: material.pontos_de_atencao, ...origem },
  };
}

export async function processarAulaConcluida(db: SupabaseClient, ev: Evento): Promise<{ resultado: Resultado; detalhe?: string }> {
  const { data, error } = await db.from("aulas").select("*").eq("id", ev.aula_id).limit(1);
  if (error) throw new ErroWorker(descreverErro("aulas", error));
  const aula = data?.[0] as Linha | undefined;
  if (!aula) return { resultado: "ignorado", detalhe: "aula não encontrada" };
  if (aula.estado !== "concluida") return { resultado: "ignorado", detalhe: `estado atual "${str(aula.estado)}"` };

  const ctx = await carregarContexto(db, aula);
  if (!ctx.falas.length) {
    log.aviso(`aula ${ev.aula_id} sem transcrição; fica concluida, artefatos em preparo`);
    return { resultado: "falhou_ia", detalhe: "sem transcrição" };
  }

  let artefatos: Awaited<ReturnType<typeof gerarArtefatos>>;
  try {
    artefatos = await gerarArtefatos(ctx);
  } catch (e) {
    const msg = (e as Error)?.message ?? String(e);
    log.aviso(`aula ${ev.aula_id}: IA esgotada; fica concluida, artefatos em preparo · ${msg}`);
    return { resultado: "falhou_ia", detalhe: msg };
  }

  // Idempotente: troca os artefatos da aula, se houver de uma tentativa anterior.
  const del = await db.from("aula_artefatos").delete().eq("aula_id", ev.aula_id);
  if (del.error) throw new ErroWorker(descreverErro("aula_artefatos", del.error));
  const linhas = Object.entries(artefatos).map(([tipo, conteudo]) => ({ aula_id: ev.aula_id, tipo, conteudo }));
  const ins = await db.from("aula_artefatos").insert(linhas);
  if (ins.error) throw new ErroWorker(descreverErro("aula_artefatos", ins.error));

  await transicionarProvisorio(db, ROTULO, ev.aula_id, "concluida", "entregue");
  return { resultado: "feito", detalhe: `5 artefatos (${artefatos.slides.slides.length} slides) via ${artefatos.resumo.provedor}` };
}

export function processarFilaPosAula() {
  return processarFila({ tipo: "aula.concluida", rotulo: ROTULO, tratar: processarAulaConcluida });
}
