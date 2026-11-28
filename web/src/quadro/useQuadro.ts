"use client";

import { useEffect, useMemo, useReducer, useRef } from "react";
import { canalLocal, type CanalQuadro } from "./canal";
import { estadoCadernoInicial, folhaEmFoco, reduzirCaderno } from "./caderno";
import { canalSala, usaSala } from "./canal-livekit";

/**
 * Abre o canal da aula e devolve o caderno (todas as folhas) e `estado`, a folha em foco (a que o Meet mostra).
 * `teste`: canal local (BroadcastChannel). Outras aulas: canal da sala; a página liga `canal.enviar`
 * no `aoQuadro` do useSala (ver TelaQuadro e sala-aluno.tsx). Os dois passam pelo mesmo redutor.
 */
export function useQuadro(aula: string) {
  const [caderno, despachar] = useReducer(reduzirCaderno, undefined, estadoCadernoInicial);
  const atual = useRef<CanalQuadro | null>(null);

  useEffect(() => {
    const c = usaSala(aula) ? canalSala(despachar) : canalLocal(aula, despachar);
    atual.current = c;
    // atalho de depuração: quadro.enviar({...}) no console do navegador
    (window as unknown as { quadro: CanalQuadro }).quadro = c;
    return () => { c.fechar(); atual.current = null; };
  }, [aula]);

  /** Fachada estável: o painel de teste e a sala enviam por aqui sem depender de quando o canal abriu. */
  const canal = useMemo<CanalQuadro>(() => ({
    enviar: (ev) => atual.current?.enviar(ev),
    fechar: () => atual.current?.fechar(),
  }), []);

  return { caderno, estado: folhaEmFoco(caderno), canal };
}
