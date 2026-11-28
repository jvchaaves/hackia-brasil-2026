"use client";

import { useLayoutEffect, useRef, type CSSProperties } from "react";
import { NOMES_COMPETENCIAS, type NumeroCompetencia } from "../redacao/tipos";
import "./trecho-redacao.css";

// V19 · Trecho da redação no quadro: o parágrafo original do aluno com um grifo literal,
// a competência em foco e, quando houver, a reescrita do próprio aluno.
// Tudo vem do canal (JSON não confiável): só texto React, nunca HTML; nada de nota.

export interface PropsTrechoRedacao {
  texto: string;
  grifo: string;
  competencia: unknown;
  revisao?: string;
}

export type ResultadoGrifo =
  | { estado: "marcado"; inicio: number; fim: number }
  | { estado: "sem_grifo" | "ausente" | "repetido" };

/** Grifo só quando `grifo` aparece literalmente uma única vez em `texto`. Repetido ou ausente: não marca nada. */
export function localizarGrifo(texto: unknown, grifo: unknown): ResultadoGrifo {
  if (typeof texto !== "string" || typeof grifo !== "string" || grifo.trim() === "") return { estado: "sem_grifo" };
  const inicio = texto.indexOf(grifo);
  if (inicio < 0) return { estado: "ausente" };
  // inicio + 1 pega também ocorrências sobrepostas ("aaa" contém "aa" duas vezes)
  if (texto.indexOf(grifo, inicio + 1) >= 0) return { estado: "repetido" };
  return { estado: "marcado", inicio, fim: inicio + grifo.length };
}

const ehObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const textoOuVazio = (v: unknown) => (typeof v === "string" ? v : "");

function numeroCompetencia(v: unknown): NumeroCompetencia | null {
  if (typeof v === "number") return Number.isInteger(v) && v >= 1 && v <= 5 ? (String(v) as NumeroCompetencia) : null;
  if (typeof v !== "string") return null;
  const m = /^\s*(?:c(?:ompet[eê]ncia)?\s*)?([1-5])\s*$/i.exec(v);
  return m ? (m[1] as NumeroCompetencia) : null;
}

/** Aceita `3`, `"3"`, `"C3"`, `"Competência 3"` ou `{numero|competencia, comentario?}`. Nota nunca é lida. */
export function lerCompetencia(c: unknown): { numero: NumeroCompetencia | null; comentario: string } {
  if (!ehObjeto(c)) return { numero: numeroCompetencia(c), comentario: "" };
  return {
    numero: numeroCompetencia(c.numero ?? c.competencia),
    comentario: textoOuVazio(c.comentario).trim(),
  };
}

const ESCALA_MINIMA = 0.45;
const cabe = (el: HTMLElement) => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1;

/**
 * Reduz `--rd-escala` (busca binária, 7 passos) até o conteúdo caber na caixa, sem cortar texto.
 * Caixa sem altura medida (0) conta como "cabe". Se nem na mínima couber, marca `data-transborda`.
 */
export function ajustarEscala(el: HTMLElement): number {
  const aplicar = (e: number) => el.style.setProperty("--rd-escala", String(e));
  aplicar(1);
  let escala = 1;
  if (el.clientHeight > 0 && !cabe(el)) {
    let baixo = ESCALA_MINIMA, alto = 1;
    escala = ESCALA_MINIMA;
    for (let i = 0; i < 7; i++) {
      const meio = (baixo + alto) / 2;
      aplicar(meio);
      if (cabe(el)) { escala = meio; baixo = meio; } else alto = meio;
    }
    aplicar(escala);
  }
  el.dataset.transborda = String(el.clientHeight > 0 && !cabe(el));
  return escala;
}

const AVISOS = {
  ausente: "O trecho indicado não aparece exatamente neste parágrafo. Nada foi grifado.",
  repetido: "O trecho indicado aparece mais de uma vez neste parágrafo. Nada foi grifado, para não marcar o lugar errado.",
} as const;

export function TrechoRedacao({ texto, grifo, competencia, revisao }: PropsTrechoRedacao) {
  const raiz = useRef<HTMLElement>(null);
  const original = textoOuVazio(texto);
  const reescrita = textoOuVazio(revisao).trim() ? textoOuVazio(revisao) : "";
  const { numero, comentario } = lerCompetencia(competencia);
  const r = localizarGrifo(original, grifo);

  useLayoutEffect(() => {
    const el = raiz.current;
    if (!el) return;
    const ajustar = () => ajustarEscala(el);
    ajustar();
    // a fonte manuscrita pode chegar depois e mudar a medida
    document.fonts?.ready.then(ajustar, () => {});
    const obs = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(ajustar);
    obs?.observe(el);
    return () => obs?.disconnect();
  }, [original, grifo, reescrita, numero, comentario]);

  if (!original.trim()) {
    return (
      <section className="qd-rd qd-rd-vazio" aria-label="Trecho da redação">
        <p>Sem parágrafo da redação para mostrar.</p>
      </section>
    );
  }

  const rotulo = numero ? `Competência ${numero} · ${NOMES_COMPETENCIAS[numero]}` : "Competência não identificada";

  return (
    <section
      ref={raiz}
      className="qd-rd"
      aria-label="Trecho da redação em revisão"
      data-grifo={r.estado}
      style={{ "--rd-escala": 1 } as CSSProperties}
    >
      <header className="qd-rd-cabeca">
        <p className="qd-rd-competencia">{rotulo}</p>
        {comentario && (
          <p className="qd-rd-comentario">
            <span className="qd-rd-rotulo">Comentário{numero ? ` da competência ${numero}` : ""}: </span>
            {comentario}
          </p>
        )}
      </header>

      <div className="qd-rd-corpo">
        <div className="qd-rd-bloco" data-autoria="original">
          <h3 className="qd-rd-rotulo">Original do aluno</h3>
          <p className="qd-rd-texto">
            {r.estado === "marcado" ? (
              <>
                {original.slice(0, r.inicio)}
                <span className="qd-rd-sr">[início do trecho grifado] </span>
                <mark className="qd-rd-grifo">{original.slice(r.inicio, r.fim)}</mark>
                <span className="qd-rd-sr"> [fim do trecho grifado]</span>
                {original.slice(r.fim)}
              </>
            ) : (
              original
            )}
          </p>
          {(r.estado === "ausente" || r.estado === "repetido") && (
            <p className="qd-rd-aviso" role="note">{AVISOS[r.estado]}</p>
          )}
        </div>

        <div className="qd-rd-bloco" data-autoria="reescrita" data-pendente={!reescrita}>
          <h3 className="qd-rd-rotulo">Reescrita do aluno</h3>
          {reescrita ? <p className="qd-rd-texto">{reescrita}</p> : <p className="qd-rd-pendente">Ainda sem reescrita.</p>}
        </div>
      </div>
    </section>
  );
}
