import { supabaseServer } from "@/src/lib/supabase";
import { caminho, estadoDoEvento, type EstadoAula, type EventoRecall } from "./webhook";

export interface AulaChamada {
  id: string;
  aluno_id: string;
  estado: EstadoAula;
  link: string | null;
  recall_bot_id: string | null;
}

const CAMPOS = "id, aluno_id, estado, link, recall_bot_id";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const temBanco = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const ehUuid = (valor: string) => UUID.test(valor);

export async function buscarAula(aulaId: string): Promise<AulaChamada | null> {
  if (!temBanco() || !ehUuid(aulaId)) return null;
  const { data, error } = await supabaseServer().from("aulas").select(CAMPOS).eq("id", aulaId).maybeSingle();
  if (error) throw error;
  return data as AulaChamada | null;
}

export async function buscarAulaPorBot(botId: string): Promise<AulaChamada | null> {
  if (!temBanco()) return null;
  const { data, error } = await supabaseServer().from("aulas").select(CAMPOS).eq("recall_bot_id", botId).maybeSingle();
  if (error) throw error;
  return data as AulaChamada | null;
}

export async function consentimentoValido(alunoId: string): Promise<boolean> {
  const { data, error } = await supabaseServer().rpc("consentimento_valido", { aluno_id: alunoId });
  if (error) throw error;
  return data === true;
}

export async function gravarBot(aulaId: string, botId: string) {
  const { error } = await supabaseServer().from("aulas").update({ recall_bot_id: botId }).eq("id", aulaId);
  if (error) throw error;
}

export async function processarEvento(evento: EventoRecall) {
  const alvo = estadoDoEvento(evento.event);
  const botId = evento.data?.bot?.id;
  if (!alvo || !botId) return;
  if (!temBanco()) {
    console.warn(`[chamada] ${evento.event} do bot ${botId} sem banco: nada a transicionar`);
    return;
  }
  const aulaId = evento.data?.bot?.metadata?.aula_id;
  const aula = (aulaId ? await buscarAula(aulaId) : null) ?? (await buscarAulaPorBot(botId));
  if (!aula) {
    console.warn(`[chamada] ${evento.event}: nenhuma aula para o bot ${botId}`);
    return;
  }
  const passos = caminho(aula.estado, alvo);
  if (!passos) {
    console.warn(`[chamada] ${evento.event}: transição ${aula.estado} → ${alvo} ignorada (aula ${aula.id})`);
    return;
  }
  let anterior = aula.estado;
  for (const novo of passos) {
    const { error } = await supabaseServer().rpc("transicionar", { aula_id: aula.id, novo, anterior });
    if (error) {
      console.warn(`[chamada] ${evento.event}: transicionar ${anterior} → ${novo} falhou: ${error.message}`);
      return;
    }
    anterior = novo;
  }
  if (passos.length) console.info(`[chamada] ${evento.event}: aula ${aula.id} ${aula.estado} → ${alvo}`);
}
