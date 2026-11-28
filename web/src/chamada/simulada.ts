import { ErroPresenca, type PedidoEntrada, type Presenca, type PresencaNaChamada } from "./presenca";

interface BotSimulado extends Presenca {
  pedido: PedidoEntrada;
}

const chave = Symbol.for("tutor.chamada.simulada");
const armazem = globalThis as unknown as Record<symbol, Map<string, BotSimulado> | undefined>;

export class PresencaSimulada implements PresencaNaChamada {
  readonly bots: Map<string, BotSimulado>;
  constructor(bots?: Map<string, BotSimulado>) {
    this.bots = bots ?? (armazem[chave] ??= new Map());
  }

  async entrar(pedido: PedidoEntrada): Promise<Presenca> {
    const botId = `sim_${crypto.randomUUID()}`;
    const bot: BotSimulado = { botId, status: pedido.joinAt ? "agendado" : "na_chamada", pedido };
    this.bots.set(botId, bot);
    return { botId, status: bot.status };
  }

  async sair(botId: string): Promise<Presenca> {
    const bot = this.bots.get(botId);
    if (!bot) throw new ErroPresenca(404, "bot_nao_encontrado");
    bot.status = bot.status === "agendado" ? "encerrado" : "saiu";
    return { botId, status: bot.status };
  }

  async status(botId: string): Promise<Presenca> {
    const bot = this.bots.get(botId);
    if (!bot) throw new ErroPresenca(404, "bot_nao_encontrado");
    return { botId, status: bot.status };
  }
}
