// Helpers comuns dos workers de IA (preparador T12, pós-aula T13).
// Fila = tabela `eventos` (D08): {id, tipo, aula_id, dados, criado_em, processado_em}.
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabaseServer } from "@/src/lib/supabase";

export type ErroBanco = { code?: string; message?: string } | null | undefined;

/** 42P01 = relation does not exist (Postgres); PGRST205 = tabela fora do schema cache do PostgREST. */
export function tabelaAusente(err: ErroBanco): boolean {
  if (!err) return false;
  return err.code === "42P01" || err.code === "PGRST205" || (err.message ?? "").includes("does not exist");
}

export function descreverErro(tabela: string, err: ErroBanco): string {
  if (tabelaAusente(err)) return `tabela "${tabela}" não existe ainda (núcleo do Meireles?)`;
  return `${tabela}: ${err?.message ?? "erro desconhecido"}${err?.code ? ` (${err.code})` : ""}`;
}

export function logger(rotulo: string) {
  const p = `[${rotulo}]`;
  return {
    info: (...a: unknown[]) => console.log(p, ...a),
    aviso: (...a: unknown[]) => console.warn(p, ...a),
    erro: (...a: unknown[]) => console.error(p, ...a),
  };
}

export class ErroWorker extends Error {
  constructor(message: string, public readonly status = 500) {
    super(message);
    this.name = "ErroWorker";
  }
}

/**
 * Consulta de tabela opcional: erro ou tabela ausente viram [] com aviso no log.
 * Para entradas que enriquecem o prompt mas não podem derrubar o worker.
 */
export async function consultarOpcional<T = Record<string, unknown>>(
  rotulo: string,
  tabela: string,
  consulta: PromiseLike<{ data: unknown; error: ErroBanco }>,
): Promise<T[]> {
  try {
    const { data, error } = await consulta;
    if (error) {
      logger(rotulo).aviso(`seguindo sem ${tabela}: ${descreverErro(tabela, error)}`);
      return [];
    }
    if (Array.isArray(data)) return data as T[];
    return data ? [data as T] : [];
  } catch (e) {
    logger(rotulo).aviso(`seguindo sem ${tabela}: ${(e as Error).message}`);
    return [];
  }
}

/** Passa o estado esperado e o plano à RPC, que publica o evento junto com a transição. */
export async function transicionarProvisorio(
  db: SupabaseClient,
  rotulo: string,
  aulaId: string,
  de: string,
  para: string,
  extra: { plano?: unknown } = {},
): Promise<boolean> {
  const log = logger(rotulo);
  const { data, error } = await db.rpc("transicionar", {
    aula_id: aulaId,
    novo: para,
    anterior: de,
    novo_plano: extra.plano ?? null,
  }).maybeSingle<{ id: string | null }>();
  if (error) throw new ErroWorker(descreverErro("aulas", error));
  if (!data?.id) {
    log.aviso(`aula ${aulaId} não estava mais em "${de}"; não movi para "${para}"`);
    return false;
  }
  log.info(`aula ${aulaId}: ${de} → ${para}`);
  return true;
}

export interface Evento {
  id: string;
  tipo: string;
  aula_id: string;
  dados: unknown;
  criado_em: string;
  processado_em: string | null;
}

export type Resultado = "feito" | "plano_minimo" | "falhou_ia" | "ignorado";

export interface ItemFila {
  evento_id: string;
  aula_id: string;
  resultado: Resultado | "erro";
  detalhe?: string;
}

export interface RespostaFila {
  ok: boolean;
  fila: string;
  ocupado?: boolean;
  processados: ItemFila[];
  erro?: string;
}

const emExecucao = new Set<string>();

/** Tentativas por evento antes de desistir (revisão #10). */
export const MAX_TENTATIVAS_EVENTO = 3;

function dadosDoEvento(ev: Evento): Record<string, unknown> {
  return ev.dados && typeof ev.dados === "object" && !Array.isArray(ev.dados) ? (ev.dados as Record<string, unknown>) : {};
}

/**
 * Registra uma tentativa falha em `eventos.dados.tentativas`. Abaixo do limite, o evento
 * fica pendente (o cron tenta de novo); no limite, marca `processado_em` com `dados.erro`.
 * Devolve true se desistiu.
 */
async function registrarFalha(db: SupabaseClient, rotulo: string, ev: Evento, motivo: string): Promise<boolean> {
  const log = logger(rotulo);
  const dados = dadosDoEvento(ev);
  const tentativas = (Number(dados.tentativas) || 0) + 1;
  const desistiu = tentativas >= MAX_TENTATIVAS_EVENTO;
  const novo = { ...dados, tentativas, ultimo_erro: motivo, ...(desistiu ? { erro: motivo } : {}) };
  const { error } = await db
    .from("eventos")
    .update({ dados: novo, ...(desistiu ? { processado_em: new Date().toISOString() } : {}) })
    .eq("id", ev.id)
    .is("processado_em", null);
  if (error) log.erro(`evento ${ev.id}: não gravei a tentativa: ${descreverErro("eventos", error)}`);
  if (desistiu) {
    log.erro(`evento ${ev.id} (aula ${ev.aula_id}) DESCARTADO após ${tentativas} tentativas: ${motivo}`);
  } else {
    log.aviso(`evento ${ev.id} (aula ${ev.aula_id}) falhou (tentativa ${tentativas}/${MAX_TENTATIVAS_EVENTO}), fica pendente: ${motivo}`);
  }
  return desistiu;
}

/**
 * Lê até `limite` eventos `tipo` não processados (mais antigos primeiro) e trata um por vez.
 * - Sucesso (`feito`, `plano_minimo`, `ignorado`): marca `processado_em`.
 * - `falhou_ia` ou exceção (ex.: banco fora, FK): conta tentativa em `dados.tentativas` e
 *   deixa pendente para o próximo cron; na 3ª falha marca `processado_em` com `dados.erro`.
 */
export async function processarFila(opts: {
  tipo: string;
  rotulo: string;
  limite?: number;
  exigirTranscricaoFinalizada?: boolean;
  tratar: (db: SupabaseClient, evento: Evento) => Promise<{ resultado: Resultado; detalhe?: string }>;
}): Promise<RespostaFila> {
  const { tipo, rotulo, limite = 3, tratar } = opts;
  const log = logger(rotulo);
  if (emExecucao.has(tipo)) return { ok: true, fila: tipo, ocupado: true, processados: [] };
  emExecucao.add(tipo);
  try {
    let db: SupabaseClient;
    try {
      db = supabaseServer();
    } catch (e) {
      throw new ErroWorker((e as Error).message, 503);
    }

    const consulta = db
      .from("eventos")
      .select(opts.exigirTranscricaoFinalizada ? "*, aulas!inner(transcricao_finalizada_em)" : "*")
      .eq("tipo", tipo)
      .is("processado_em", null)
      .order("criado_em", { ascending: true })
      .limit(limite);
    if (opts.exigirTranscricaoFinalizada) consulta.not("aulas.transcricao_finalizada_em", "is", null);
    const { data, error } = await consulta.overrideTypes<Evento[], { merge: false }>();
    if (error) throw new ErroWorker(descreverErro("eventos", error), tabelaAusente(error) ? 503 : 500);

    const eventos = data ?? [];
    if (!eventos.length) log.info(`fila ${tipo} vazia`);

    const processados: ItemFila[] = [];
    for (const ev of eventos) {
      const t0 = Date.now();
      let item: ItemFila;
      try {
        const { resultado, detalhe } = await tratar(db, ev);
        if (resultado === "falhou_ia") {
          // Revisão #9: não consome o evento; a transcrição pode chegar depois ou a IA voltar.
          const desistiu = await registrarFalha(db, rotulo, ev, detalhe ?? "falhou_ia");
          item = { evento_id: ev.id, aula_id: ev.aula_id, resultado, detalhe: `${detalhe ?? ""}${desistiu ? " · descartado" : " · fica pendente"}` };
        } else {
          const marca = await db.from("eventos").update({ processado_em: new Date().toISOString() })
            .eq("id", ev.id).is("processado_em", null);
          if (marca.error) log.erro(`evento ${ev.id}: não marquei processado_em: ${descreverErro("eventos", marca.error)}`);
          item = { evento_id: ev.id, aula_id: ev.aula_id, resultado, detalhe };
        }
        log.info(`evento ${ev.id} (aula ${ev.aula_id}): ${resultado} em ${Date.now() - t0} ms${item.detalhe ? ` · ${item.detalhe}` : ""}`);
      } catch (e) {
        const msg = (e as Error)?.message ?? String(e);
        let desistiu = false;
        try {
          desistiu = await registrarFalha(db, rotulo, ev, msg);
        } catch (e2) {
          log.erro(`evento ${ev.id}: falha ao registrar tentativa: ${(e2 as Error)?.message ?? e2}`);
        }
        item = { evento_id: ev.id, aula_id: ev.aula_id, resultado: "erro", detalhe: `${msg}${desistiu ? " · descartado" : " · fica pendente"}` };
      }
      processados.push(item);
    }
    return { ok: true, fila: tipo, processados };
  } finally {
    emExecucao.delete(tipo);
  }
}

/**
 * Revisão #11: as rotas dos workers exigem `authorization: Bearer $CRON_SECRET`
 * (o Vercel Cron manda esse header sozinho quando a variável existe no projeto).
 * Sem segredo configurado em produção, nega tudo (falha fechada).
 * Bypass só no `next dev` (NODE_ENV=development). DEMO_SEM_BANCO=1 NÃO libera (pentest #7):
 * um deploy demo na Vercel continua exigindo CRON_SECRET.
 */
export function autorizado(req: Request): boolean {
  if (process.env.NODE_ENV === "development") return true;
  const segredo = process.env.CRON_SECRET;
  if (!segredo) {
    logger("workers").erro("CRON_SECRET não configurado: chamada recusada");
    return false;
  }
  return req.headers.get("authorization") === `Bearer ${segredo}`;
}

/** Corpo das rotas GET (Vercel Cron) e POST (chamada manual) de /api/workers/*. */
export async function rotaWorker(req: Request, fn: () => Promise<RespostaFila>, fila: string): Promise<Response> {
  if (!autorizado(req)) {
    const corpo: RespostaFila = { ok: false, fila, processados: [], erro: "não autorizado" };
    return Response.json(corpo, { status: 401 });
  }
  return responderFila(fn, fila);
}

/** Executa a fila e responde em JSON (erros viram status 5xx legível). */
export async function responderFila(fn: () => Promise<RespostaFila>, fila: string): Promise<Response> {
  try {
    return Response.json(await fn());
  } catch (e) {
    const status = e instanceof ErroWorker ? e.status : 500;
    const msg = (e as Error)?.message ?? String(e);
    logger(fila).erro(`worker falhou: ${msg}`);
    const corpo: RespostaFila = { ok: false, fila, processados: [], erro: msg };
    return Response.json(corpo, { status });
  }
}

const repetirAoLiberar = new Set<string>();

/**
 * T40 (QA F4): teto global de gatilhos inline em voo nesta instância. Acima disso o gatilho
 * só registra e sai; o evento fica pendente em `eventos` e a próxima passada (outro gatilho
 * ou o cron) pega. Assim um pico de agendamentos não abre N chamadas de IA em paralelo.
 */
export const MAX_FILAS_EM_VOO = 5;
let filasEmVoo = 0;

/**
 * T30 · Gatilho inline (deploy Hobby da Vercel: cron só 1x/dia, fica como backup).
 * Roda a fila logo depois do evento ser publicado, dentro do `after()` da rota que o publicou.
 * Nunca lança: sem Supabase (modo demo) não faz nada; erro do worker vira só log.
 * Se a fila já está rodando nesta instância, pede uma nova passada quando ela terminar,
 * para o evento recém-publicado não ficar esperando o cron.
 */
export async function dispararFila(tipo: string, fn: () => Promise<RespostaFila>): Promise<void> {
  const log = logger(`gatilho ${tipo}`);
  if (process.env.DEMO_SEM_BANCO === "1" || !process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  if (filasEmVoo >= MAX_FILAS_EM_VOO) {
    repetirAoLiberar.add(tipo); // se uma passada desta fila estiver rodando, ela repete ao fim
    log.aviso(`${filasEmVoo} processamentos em voo (teto ${MAX_FILAS_EM_VOO}); adiado, o evento fica pendente para a próxima passada`);
    return;
  }
  filasEmVoo++;
  try {
    for (let passada = 0; passada < 3; passada++) {
      const r = await fn();
      if (r.ocupado) {
        repetirAoLiberar.add(tipo);
        log.info("fila já em execução; nova passada pedida ao fim dela");
        return;
      }
      log.info(`${r.processados.length} evento(s): ${r.processados.map((p) => `${p.aula_id}=${p.resultado}`).join(", ") || "nenhum"}`);
      if (!repetirAoLiberar.delete(tipo)) return;
    }
  } catch (e) {
    log.erro(`falhou (o cron diário ou POST manual em /api/workers/* recupera): ${(e as Error)?.message ?? e}`);
  } finally {
    filasEmVoo--;
  }
}

/** Lê um campo de linha sem tipo do banco como string (vazio se ausente). */
export function str(v: unknown): string {
  return typeof v === "string" ? v : v == null ? "" : String(v);
}
