import { ESTADOS_FINAIS, ErroPresenca, presenca, type PresencaNaChamada } from "@/src/chamada";
import { consultasDasPaginas } from "@/src/chamada/assinatura";
import { consentimentoValido, temBanco } from "@/src/chamada/banco";
import { meetingUrlValida } from "@/src/chamada/protecao";
import { supabaseServer } from "@/src/lib/supabase";
import type { Fundo } from "@/src/mascote/tipos";

// Orquestrador do bot (D11, D27): quando a aula fica `preparada`, o Sapio é agendado no Meet
// da aula com join_at = horário − 15 s. Mesma lógica de /api/chamada/entrar, sem HTTP para si mesmo.

export const ANTECEDENCIA_BOT_MS = 15_000;
/** O Recall só garante bot agendado com 10 min de antecedência; abaixo disso, entra na hora. */
export const MINIMO_AGENDADO_MS = 10 * 60_000;
/** Passado o fim da aula de 30 min, não faz sentido mandar o bot. */
const FIM_DA_AULA_MS = 30 * 60_000;
const NOME_PADRAO = "Sapio";

// Espelho de `cenario_da_disciplina` em agente/ferramentas.py (D26).
const CENARIO_POR_DISCIPLINA: Record<string, Fundo> = {
  ...Object.fromEntries(["matematica", "fisica", "quimica"].map((d) => [d, "lousa"])),
  ...Object.fromEntries(["biologia", "ciencias"].map((d) => [d, "projetor"])),
  ...Object.fromEntries(
    ["portugues", "redacao", "literatura", "historia", "geografia", "filosofia", "sociologia", "ingles"].map((d) => [d, "biblioteca"]),
  ),
};

export function cenarioDaDisciplina(disciplina: string | null | undefined): Fundo {
  const nome = (disciplina ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
  return CENARIO_POR_DISCIPLINA[nome] ?? "quadro_branco";
}

/** join_at do Recall, ou undefined para entrar já (aula a menos de 10 min). */
export function joinAtDaAula(horario: Date, agoraMs = Date.now()): string | undefined {
  const entrada = horario.getTime() - ANTECEDENCIA_BOT_MS;
  return entrada - agoraMs >= MINIMO_AGENDADO_MS ? new Date(entrada).toISOString() : undefined;
}

export interface AulaBot {
  id: string;
  aluno_id: string;
  estado: string;
  link: string | null;
  horario: string;
  recall_bot_id: string | null;
  disciplina: string | null;
}

export interface DepsBot {
  carregar: (aulaId: string) => Promise<AulaBot | null>;
  consentimento: (alunoId: string) => Promise<boolean>;
  /** Grava o bot só se `recall_bot_id` ainda for `anterior`; false = outro processo gravou antes. */
  gravar: (aulaId: string, botId: string, anterior: string | null) => Promise<boolean>;
  presenca: () => PresencaNaChamada;
  env: Record<string, string | undefined>;
  agoraMs: number;
}

export type ResultadoBot =
  | { ok: true; botId: string; status: string; joinAt?: string }
  | { ok: false; motivo: string; botId?: string };

async function carregarDoBanco(aulaId: string): Promise<AulaBot | null> {
  const { data, error } = await supabaseServer().from("aulas")
    .select("id, aluno_id, estado, link, horario, recall_bot_id, disciplinas(nome)")
    .eq("id", aulaId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const { disciplinas, ...aula } = data as Omit<AulaBot, "disciplina"> & { disciplinas: { nome: string } | { nome: string }[] | null };
  const disciplina = Array.isArray(disciplinas) ? disciplinas[0]?.nome : disciplinas?.nome;
  return { ...aula, disciplina: disciplina ?? null };
}

async function gravarNoBanco(aulaId: string, botId: string, anterior: string | null): Promise<boolean> {
  const update = supabaseServer().from("aulas").update({ recall_bot_id: botId }).eq("id", aulaId);
  const { data, error } = await (anterior ? update.eq("recall_bot_id", anterior) : update.is("recall_bot_id", null))
    .select("id").maybeSingle();
  if (error) throw error;
  return Boolean(data);
}

function depsPadrao(env: Record<string, string | undefined>): DepsBot {
  return {
    carregar: carregarDoBanco,
    consentimento: consentimentoValido,
    gravar: gravarNoBanco,
    presenca: () => presenca({ ...env, TUTOR_NOME: env.TUTOR_NOME || NOME_PADRAO }),
    env,
    agoraMs: Date.now(),
  };
}

const mensagem = (erro: unknown) => (erro instanceof Error ? erro.message : String(erro));

/**
 * Agenda o bot do Recall para a aula `preparada`. Idempotente: com bot não final já gravado,
 * não cria outro (salvo `substituir`, na remarcação). Nunca lança: o resultado vai para o log.
 */
export async function agendarBotDaAula(
  aulaId: string,
  opcoes: Partial<DepsBot> & { substituir?: boolean } = {},
): Promise<ResultadoBot> {
  const env = opcoes.env ?? process.env;
  const deps = { ...depsPadrao(env), ...opcoes };
  const recusar = (motivo: string, botId?: string): ResultadoBot => {
    console.info(`[bot] aula ${aulaId}: bot não agendado (${motivo})`);
    return { ok: false, motivo, botId };
  };

  try {
    if (!opcoes.carregar && !temBanco()) return recusar("sem_banco");
    const aula = await deps.carregar(aulaId);
    if (!aula) return recusar("aula_nao_encontrada");
    if (aula.estado !== "preparada") return recusar(`estado_${aula.estado}`);
    if (!aula.link || !meetingUrlValida(aula.link)) return recusar("sem_meet");
    const horario = new Date(aula.horario);
    if (horario.getTime() + FIM_DA_AULA_MS <= deps.agoraMs) return recusar("aula_passada");
    if (!(await deps.consentimento(aula.aluno_id))) return recusar("consentimento");

    const chamada = deps.presenca();
    if (aula.recall_bot_id) {
      const atual = await chamada.status(aula.recall_bot_id)
        .catch((erro: unknown) => (erro instanceof Error ? erro : new Error(String(erro))));
      const sumiu = atual instanceof ErroPresenca && atual.status === 404;
      if (!sumiu && atual instanceof Error && !opcoes.substituir) return recusar("status_indisponivel", aula.recall_bot_id);
      const ativo = !(atual instanceof Error) && !ESTADOS_FINAIS.includes(atual.status);
      if (ativo && !opcoes.substituir) return recusar("bot_existente", aula.recall_bot_id);
      if (opcoes.substituir && !sumiu) {
        await chamada.sair(aula.recall_bot_id).catch((erro) =>
          console.warn(`[bot] aula ${aulaId}: bot antigo ${aula.recall_bot_id} não saiu: ${mensagem(erro)}`));
      }
    }

    const joinAt = joinAtDaAula(horario, deps.agoraMs);
    const chave = deps.env.CHAMADA_CHAVE;
    const assinadas = chave ? consultasDasPaginas(chave, aulaId, joinAt, deps.agoraMs) : undefined;
    const fundo = `fundo=${cenarioDaDisciplina(aula.disciplina)}`;
    const consultas = {
      mascote: assinadas?.mascote ? `${assinadas.mascote}&${fundo}` : fundo,
      ...(assinadas?.quadro ? { quadro: assinadas.quadro } : {}),
    };
    const bot = await chamada.entrar({ aulaId, meetingUrl: aula.link, joinAt, consultas });

    if (!(await deps.gravar(aulaId, bot.botId, aula.recall_bot_id))) {
      // Outro processo gravou um bot antes: este sai para a aula não ter dois.
      await chamada.sair(bot.botId).catch(() => undefined);
      return recusar("corrida", bot.botId);
    }
    console.info(`[bot] aula ${aulaId}: bot ${bot.botId} ${bot.status}${joinAt ? ` (join_at ${joinAt})` : " (entra já)"}`);
    return { ok: true, botId: bot.botId, status: bot.status, joinAt };
  } catch (erro) {
    console.error(`[bot] aula ${aulaId}: falha ao agendar o bot: ${mensagem(erro)}`);
    return { ok: false, motivo: "erro" };
  }
}

/** Tira o bot da aula cancelada. Nunca lança. */
export async function retirarBot(botId: string, chamada?: PresencaNaChamada): Promise<void> {
  try {
    await (chamada ?? depsPadrao(process.env).presenca()).sair(botId);
    console.info(`[bot] bot ${botId} retirado`);
  } catch (erro) {
    console.warn(`[bot] bot ${botId} não foi retirado: ${mensagem(erro)}`);
  }
}
