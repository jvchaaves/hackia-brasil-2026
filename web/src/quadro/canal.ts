// Canal por onde os eventos chegam ao quadro. A página não sabe de onde vêm.
// - local: BroadcastChannel do navegador (páginas de teste, outra aba manda eventos)
// - livekit: canal de dados da sala, tópico "quadro" (M3, depois do contrato D12)

export type AoReceber = (bruto: unknown) => void;

export interface CanalQuadro {
  enviar(evento: unknown): void;
  fechar(): void;
}

export function canalLocal(aula: string, aoReceber: AoReceber): CanalQuadro {
  const bc = new BroadcastChannel(`quadro:${aula}`);
  bc.onmessage = (m) => aoReceber(m.data);
  return {
    // o BroadcastChannel não entrega para quem enviou; entregamos na mesma aba também
    enviar(evento) { bc.postMessage(evento); aoReceber(evento); },
    fechar() { bc.close(); },
  };
}
