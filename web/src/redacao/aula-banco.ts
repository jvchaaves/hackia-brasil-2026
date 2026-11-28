// V19 · Pontas reais do fluxo de redação na aula: Supabase (service role, só servidor), LiveKit
// (pacote do servidor) e Recall (chat do bot). As regras ficam em `aula.ts`.
import { DataPacket_Kind, RoomServiceClient } from "livekit-server-sdk";
import { tipoDePresenca } from "@/src/chamada";
import { comRetry, RECALL_BASE } from "@/src/chamada/recall";
import { demoSemBanco } from "@/src/lib/demo";
import { alunoIdAtual } from "@/src/lib/sessao";
import { supabaseServer } from "@/src/lib/supabase";
import { configLiveKit, nomeDaSala } from "@/src/sala/regras";
import { corretorRedacao, corrigirRedacao } from "./index";
import {
  TIPO_EVENTO_LINK,
  TIPO_EVENTO_REDACAO,
  TOPICO_REDACAO,
  Trava,
  type AulaDaRedacao,
  type DepsEnvio,
  type DepsLeitura,
  type DepsLink,
  type EventoRedacao,
  type ResultadoChat,
} from "./aula";

const producao = () => process.env.NODE_ENV === "production";
const TEMPO_LIVEKIT_MS = 5000;
const TEMPO_RECALL_MS = 8000;

// Travas de processo: sobrevivem entre requisições do mesmo servidor.
const travaEnvio = new Trava();
const travaLink = new Trava();

async function buscarAula(aulaId: string): Promise<AulaDaRedacao | null> {
  const { data, error } = await supabaseServer()
    .from("aulas")
    .select("id, aluno_id, estado, recall_bot_id")
    .eq("id", aulaId)
    .maybeSingle();
  if (error) {
    console.warn(`[redacao/aula] leitura da aula ${aulaId} falhou: ${error.message}`);
    throw error;
  }
  return data as AulaDaRedacao | null;
}

async function contarEventos(tipo: string, aulaId: string, desdeIso?: string): Promise<number> {
  let consulta = supabaseServer()
    .from("eventos")
    .select("id", { count: "exact", head: true })
    .eq("tipo", tipo)
    .eq("aula_id", aulaId);
  if (desdeIso) consulta = consulta.gte("criado_em", desdeIso);
  const { count, error } = await consulta;
  if (error) {
    console.warn(`[redacao/aula] contagem de ${tipo} falhou: ${error.message}`);
    throw error;
  }
  return count ?? 0;
}

async function persistir({ aula, tema, texto, correcao }: Parameters<DepsEnvio["persistir"]>[0]): Promise<string> {
  const db = supabaseServer();
  const red = await db.from("redacoes").insert({ aluno_id: aula.aluno_id, tema, texto, correcao }).select("id").single();
  if (red.error || !red.data?.id) {
    console.warn(`[redacao/aula] insert em redacoes falhou (aula ${aula.id}): ${red.error?.message ?? "sem id"}`);
    throw red.error ?? new Error("sem id");
  }
  const id = red.data.id as string;
  const ev = await db.from("eventos").insert({ tipo: TIPO_EVENTO_REDACAO, aula_id: aula.id, dados: { id, tema, texto, correcao } });
  if (ev.error) {
    console.warn(`[redacao/aula] evento ${TIPO_EVENTO_REDACAO} falhou (aula ${aula.id}): ${ev.error.message}`);
    throw ev.error;
  }
  return id;
}

async function avisarSala(aulaId: string, id: string): Promise<boolean> {
  const config = configLiveKit(process.env);
  if (!config.ok) {
    console.warn(`[redacao/aula] LiveKit sem config (${config.faltando.join(", ")}): redação ${id} não avisada`);
    return false;
  }
  const cliente = new RoomServiceClient(config.url, config.apiKey, config.apiSecret);
  const dados = new TextEncoder().encode(JSON.stringify({ id }));
  let relogio: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      cliente.sendData(nomeDaSala(aulaId), dados, DataPacket_Kind.RELIABLE, { topic: TOPICO_REDACAO }),
      new Promise((_, rejeitar) => {
        relogio = setTimeout(() => rejeitar(new Error("tempo esgotado")), TEMPO_LIVEKIT_MS);
      }),
    ]);
    return true;
  } catch (e) {
    console.warn(`[redacao/aula] aviso à sala da aula ${aulaId} falhou: ${(e as Error)?.message ?? e}`);
    return false;
  } finally {
    clearTimeout(relogio);
  }
}

export function depsEnvio(): DepsEnvio {
  return {
    alunoId: alunoIdAtual,
    semBanco: demoSemBanco,
    buscarAula,
    corretor: () => ({ nome: corretorRedacao().nome, url: process.env.TUTORIA_URL }),
    correcoesRecentes: (aulaId, desdeMs) => contarEventos(TIPO_EVENTO_REDACAO, aulaId, new Date(desdeMs).toISOString()),
    corrigir: corrigirRedacao,
    persistir,
    avisarSala,
    trava: travaEnvio,
  };
}

/** Só eventos `aula.redacao_corrigida` desta aula; sem `id`, o mais recente deles. */
async function buscarRedacao(aulaId: string, id: string | null): Promise<EventoRedacao | null> {
  if (demoSemBanco()) return null;
  let consulta = supabaseServer()
    .from("eventos")
    .select("aula_id, dados")
    .eq("tipo", TIPO_EVENTO_REDACAO)
    .eq("aula_id", aulaId);
  if (id) consulta = consulta.eq("dados->>id", id);
  const { data, error } = await consulta.order("criado_em", { ascending: false }).limit(1).maybeSingle();
  if (error) {
    console.warn(`[redacao/aula] leitura da redação ${id ?? "mais recente"} (aula ${aulaId}) falhou: ${error.message}`);
    throw error;
  }
  return (data as EventoRedacao | null) ?? null;
}

export function depsLeitura(): DepsLeitura {
  return { chave: process.env.CHAMADA_CHAVE, buscarRedacao };
}

async function linksEnviados(aulaId: string): Promise<{ total: number; ultimoMs: number | null }> {
  const { data, error, count } = await supabaseServer()
    .from("eventos")
    .select("criado_em", { count: "exact" })
    .eq("tipo", TIPO_EVENTO_LINK)
    .eq("aula_id", aulaId)
    .order("criado_em", { ascending: false })
    .limit(1);
  if (error) {
    console.warn(`[redacao/aula] contagem de links falhou: ${error.message}`);
    throw error;
  }
  const ultimo = data?.[0]?.criado_em as string | undefined;
  return { total: count ?? 0, ultimoMs: ultimo ? Date.parse(ultimo) : null };
}

/** POST /api/v1/bot/{id}/send_chat_message/ {to: "everyone", message} (docs.recall.ai, Send Chat Message). */
async function enviarChat(botId: string, mensagem: string): Promise<ResultadoChat> {
  const chave = process.env.RECALL_API_KEY ?? "";
  let r: Response;
  try {
    r = await comRetry(
      () =>
        fetch(`${RECALL_BASE}/bot/${encodeURIComponent(botId)}/send_chat_message/`, {
          method: "POST",
          headers: { Authorization: `Token ${chave}`, "Content-Type": "application/json" },
          body: JSON.stringify({ to: "everyone", message: mensagem }),
          signal: AbortSignal.timeout(TEMPO_RECALL_MS),
        }),
      { tentativas: 2 },
    );
  } catch (e) {
    console.warn(`[redacao/aula] Recall sem rede ao mandar o link (bot ${botId}): ${(e as Error)?.message ?? e}`);
    return { ok: false, status: 502, erro: "recall_sem_rede" };
  }
  if (r.ok) return { ok: true };
  const detalhe = (await r.text().catch(() => "")).slice(0, 200);
  console.warn(`[redacao/aula] Recall ${r.status} ao mandar o link (bot ${botId}): ${detalhe}`);
  if (r.status === 400) return { ok: false, status: 409, erro: "bot_fora_da_chamada" };
  if (r.status === 404) return { ok: false, status: 404, erro: "bot_nao_encontrado" };
  return { ok: false, status: 502, erro: "recall_chat" };
}

async function registrarLink(aulaId: string): Promise<void> {
  const { error } = await supabaseServer().from("eventos").insert({ tipo: TIPO_EVENTO_LINK, aula_id: aulaId, dados: {} });
  if (error) console.error(`[redacao/aula] link enviado mas não registrado (aula ${aulaId}): ${error.message}`);
}

export function depsLink(): DepsLink {
  return {
    chave: process.env.CHAMADA_CHAVE,
    producao: producao(),
    urlPublica: process.env.URL_PUBLICA,
    recallPronto: () => tipoDePresenca(process.env) === "recall" && Boolean(process.env.RECALL_API_KEY),
    buscarAula: async (aulaId) => (demoSemBanco() ? null : buscarAula(aulaId)),
    linksEnviados,
    enviarChat,
    registrarLink,
    trava: travaLink,
  };
}
