// Ponte da sala do LiveKit para o quadro (D08/D15/D16). Lógica pura: os testes rodam direto no `node --test`.
// O useSala entrega cada mensagem do tópico `quadro` já decodificada; ela entra pela mesma fachada
// `canal.enviar` do useQuadro e passa pelo mesmo redutor (validarEvento/aplicarEvento) da /quadro/teste.
import type { AoReceber, CanalQuadro } from "./canal";
import { aplicarEvento, validarEvento } from "./estado";
import type { EstadoQuadro } from "./tipos";

/** `teste` é a página de ensaio: BroadcastChannel e painel, nada de LiveKit. */
export const AULA_DE_TESTE = "teste";
export const usaSala = (aula: string) => aula !== AULA_DE_TESTE;

/** Redutor do quadro: chega JSON não confiável; evento inválido é ignorado e o estado fica igual. */
export function reduzirQuadro(estado: EstadoQuadro, bruto: unknown): EstadoQuadro {
  const ev = validarEvento(bruto);
  if (!ev) {
    console.warn("[quadro] evento ignorado", bruto);
    return estado;
  }
  return aplicarEvento(estado, ev);
}

/**
 * Canal das páginas do bot: quem envia é a sala (aoQuadro do useSala) ou o atalho `quadro.enviar` do console.
 * Entrega só nesta aba; a sala do LiveKit é a única origem.
 */
export function canalSala(aoReceber: AoReceber): CanalQuadro {
  return {
    enviar(evento) { aoReceber(evento); },
    fechar() {},
  };
}

/**
 * Tempo conectado até a conexão contar como estável e o backoff voltar ao começo. Conexões que caem antes disso
 * (ex.: a mesma página aberta em outra aba, DUPLICATE_IDENTITY) seguem aumentando a espera: o ping-pong desacelera.
 */
export const CONEXAO_ESTAVEL_MS = 15_000;

/** Espera antes de entrar de novo na sala depois de cair ou falhar: base de 1 s, 2 s, 4 s… até 30 s, mais até 20% de jitter (máx. 36 s). */
export function atrasoReentrada(tentativa: number, sorteio: number = Math.random()): number {
  const base = Math.min(30_000, 1000 * 2 ** Math.min(Math.max(tentativa, 0), 5));
  return Math.round(base * (1 + 0.2 * sorteio));
}
