import { ErroPresenca, type EstadoBot, type PedidoEntrada, type Presenca, type PresencaNaChamada } from "./presenca";

export const RECALL_BASE = "https://us-west-2.recall.ai/api/v1";
const TEMPO_LIMITE_MS = 8000;

type Fetch = typeof fetch;

export interface OpcoesRetry {
  tentativas?: number;
  baseMs?: number;
  esperar?: (ms: number) => Promise<void>;
  aleatorio?: () => number;
}

const dormir = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export function deveRepetir(status: number) {
  return status === 429 || status >= 500;
}

export async function comRetry(fazer: () => Promise<Response>, opcoes: OpcoesRetry = {}): Promise<Response> {
  const { tentativas = 3, baseMs = 400, esperar = dormir, aleatorio = Math.random } = opcoes;
  for (let i = 1; ; i++) {
    let resposta: Response | undefined;
    let erro: unknown;
    try {
      resposta = await fazer();
    } catch (e) {
      erro = e;
    }
    if (resposta && !deveRepetir(resposta.status)) return resposta;
    if (i >= tentativas) {
      if (resposta) return resposta;
      throw new ErroPresenca(502, "recall_sem_rede", erro instanceof Error ? erro.message : String(erro));
    }
    await esperar(baseMs * 2 ** (i - 1) * (0.5 + aleatorio()));
  }
}

const CODIGOS: Record<string, EstadoBot> = {
  ready: "agendado",
  joining_call: "entrando",
  in_waiting_room: "sala_de_espera",
  in_call_not_recording: "na_chamada",
  recording_permission_allowed: "na_chamada",
  recording_permission_denied: "na_chamada",
  in_call_recording: "gravando",
  call_ended: "saiu",
  done: "encerrado",
  analysis_done: "encerrado",
  media_expired: "encerrado",
  fatal: "falhou",
};

export function estadoDoCodigo(codigo: string | undefined): EstadoBot {
  return (codigo && CODIGOS[codigo]) || "desconhecido";
}

interface BotRecall {
  id: string;
  join_at?: string | null;
  status_changes?: { code: string; sub_code?: string | null }[];
}

function presencaDoBot(bot: BotRecall, semMudancas: EstadoBot): Presenca {
  const ultima = bot.status_changes?.at(-1);
  if (!ultima) return { botId: bot.id, status: semMudancas };
  return { botId: bot.id, status: estadoDoCodigo(ultima.code), codigo: ultima.code };
}

export interface ConfigRecall {
  chave: string;
  urlPublica: string;
  nome?: string;
  fetch?: Fetch;
  retry?: OpcoesRetry;
}

function urlDaPagina(base: string, pagina: "tutor" | "quadro", aulaId: string, consulta?: string) {
  const q = consulta ? `?${consulta.replace(/^\?/, "")}` : "";
  return `${base.replace(/\/+$/, "")}/${pagina}/${encodeURIComponent(aulaId)}${q}`;
}

export function corpoCriarBot(pedido: PedidoEntrada, config: Pick<ConfigRecall, "urlPublica" | "nome">) {
  const camera = urlDaPagina(config.urlPublica, "tutor", pedido.aulaId, pedido.consultas?.mascote);
  const tela = urlDaPagina(config.urlPublica, "quadro", pedido.aulaId, pedido.consultas?.quadro);
  return {
    meeting_url: pedido.meetingUrl,
    bot_name: config.nome || "Tutor",
    ...(pedido.joinAt ? { join_at: pedido.joinAt } : {}),
    variant: { google_meet: "web_4_core" },
    output_media: {
      camera: { kind: "webpage", config: { url: camera } },
      screenshare: { kind: "webpage", config: { url: tela } },
    },
    recording_config: { retention: null },
    metadata: { aula_id: pedido.aulaId },
  };
}

export class PresencaRecall implements PresencaNaChamada {
  private config: ConfigRecall;
  constructor(config: ConfigRecall) {
    if (!config.chave) throw new ErroPresenca(500, "recall_sem_chave");
    if (!config.urlPublica) throw new ErroPresenca(500, "sem_url_publica");
    this.config = config;
  }

  private async pedir(metodo: string, caminho: string, corpo?: unknown) {
    const f = this.config.fetch ?? fetch;
    return comRetry(
      () =>
        f(`${RECALL_BASE}${caminho}`, {
          method: metodo,
          headers: { Authorization: `Token ${this.config.chave}`, "Content-Type": "application/json" },
          body: corpo === undefined ? undefined : JSON.stringify(corpo),
          signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
        }),
      this.config.retry,
    );
  }

  private async falha(resposta: Response, codigo: string): Promise<never> {
    const detalhe = (await resposta.text().catch(() => "")).slice(0, 300);
    throw new ErroPresenca(resposta.status === 404 ? 404 : 502, codigo, `Recall ${resposta.status}: ${detalhe}`);
  }

  async entrar(pedido: PedidoEntrada): Promise<Presenca> {
    const r = await this.pedir("POST", "/bot/", corpoCriarBot(pedido, this.config));
    if (!r.ok) return this.falha(r, "recall_criar");
    return presencaDoBot((await r.json()) as BotRecall, pedido.joinAt ? "agendado" : "entrando");
  }

  async sair(botId: string): Promise<Presenca> {
    const id = encodeURIComponent(botId);
    const r = await this.pedir("POST", `/bot/${id}/leave_call/`);
    if (r.ok) return { botId, status: "saiu" };
    if (r.status !== 400) return this.falha(r, "recall_sair");
    const apagar = await this.pedir("DELETE", `/bot/${id}/`);
    if (apagar.ok) return { botId, status: "encerrado" };
    if (apagar.status === 405) throw new ErroPresenca(409, "recall_nao_pode_sair");
    return this.falha(apagar, "recall_sair");
  }

  async status(botId: string): Promise<Presenca> {
    const r = await this.pedir("GET", `/bot/${encodeURIComponent(botId)}/`);
    if (!r.ok) return this.falha(r, "recall_status");
    const bot = (await r.json()) as BotRecall;
    return presencaDoBot(bot, bot.join_at ? "agendado" : "desconhecido");
  }
}
