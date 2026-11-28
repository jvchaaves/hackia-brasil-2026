export type EstadoBot =
  | "agendado"
  | "entrando"
  | "sala_de_espera"
  | "na_chamada"
  | "gravando"
  | "saiu"
  | "encerrado"
  | "falhou"
  | "desconhecido";

export interface PedidoEntrada {
  aulaId: string;
  meetingUrl: string;
  joinAt?: string;
  /** Query pronta de cada página do bot (`t=...` assinado por papel; ver assinatura.ts). */
  consultas?: { mascote?: string; quadro?: string };
}

export interface Presenca {
  botId: string;
  status: EstadoBot;
  codigo?: string;
}

export interface PresencaNaChamada {
  entrar(pedido: PedidoEntrada): Promise<Presenca>;
  sair(botId: string): Promise<Presenca>;
  status(botId: string): Promise<Presenca>;
}

export const ESTADOS_FINAIS: readonly EstadoBot[] = ["saiu", "encerrado", "falhou"];

export class ErroPresenca extends Error {
  status: number;
  codigo: string;
  constructor(status: number, codigo: string, mensagem?: string) {
    super(mensagem ?? codigo);
    this.status = status;
    this.codigo = codigo;
  }
}
