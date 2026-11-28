"use client";

import { useEffect, useMemo, useReducer, useRef } from "react";
import { canalLocal, type CanalQuadro } from "./canal";
import { aplicarEvento, estadoInicial, validarEvento } from "./estado";
import type { EstadoQuadro } from "./tipos";

function redutor(estado: EstadoQuadro, bruto: unknown): EstadoQuadro {
  const ev = validarEvento(bruto);
  if (!ev) {
    console.warn("[quadro] evento ignorado", bruto);
    return estado;
  }
  return aplicarEvento(estado, ev);
}

/**
 * Assina o canal da aula e devolve o estado do quadro.
 * Por enquanto só o canal local (BroadcastChannel); o LiveKit entra na M3 sem mudar a página.
 */
export function useQuadro(aula: string) {
  const [estado, despachar] = useReducer(redutor, undefined, estadoInicial);
  const atual = useRef<CanalQuadro | null>(null);

  useEffect(() => {
    const c = canalLocal(aula, despachar);
    atual.current = c;
    // atalho de depuração: quadro.enviar({...}) no console do navegador
    (window as unknown as { quadro: CanalQuadro }).quadro = c;
    return () => { c.fechar(); atual.current = null; };
  }, [aula]);

  /** Fachada estável: o painel de teste envia por aqui sem depender de quando o canal abriu. */
  const canal = useMemo<CanalQuadro>(() => ({
    enviar: (ev) => atual.current?.enviar(ev),
    fechar: () => atual.current?.fechar(),
  }), []);

  return { estado, canal };
}
