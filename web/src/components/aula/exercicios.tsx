"use client";

// T16 · Exercícios interativos (spec 07): múltipla escolha corrige na hora no
// cliente e manda gravar; aberta vai para POST /api/aulas/<id>/exercicios, que
// corrige com a IA e grava em exercicios_respostas. Se a API falhar, a
// múltipla escolha ainda mostra a correção local com aviso de não-gravado.
import { useMemo, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { gabaritoCorreto, type Questao } from "./artefatos";

export interface RespostaGravada {
  numero: number;
  resposta: string;
  correta: boolean | null;
  feedback: string | null;
}

type EstadoQuestao =
  | { status: "pendente"; rascunho: string }
  | { status: "enviando"; rascunho: string }
  | {
      status: "corrigida";
      rascunho: string;
      correta: boolean | null;
      feedback: string;
      gravado: boolean;
    }
  | { status: "erro"; rascunho: string; mensagem: string };

interface Correcao {
  ok: boolean;
  correta?: boolean | null;
  feedback?: string;
  gravado?: boolean;
  erro?: string;
  detalhe?: string;
}

async function corrigir(
  aulaId: string,
  numero: number,
  resposta: string,
): Promise<Correcao> {
  try {
    const res = await fetch(
      `/api/aulas/${encodeURIComponent(aulaId)}/exercicios`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ questao: numero, resposta }),
      },
    );
    const corpo = (await res.json().catch(() => null)) as Correcao | null;
    if (!corpo) return { ok: false, erro: "resposta vazia do servidor" };
    return corpo;
  } catch (e) {
    return { ok: false, erro: (e as Error).message };
  }
}

export function Exercicios({
  aulaId,
  questoes,
  respostas,
}: {
  aulaId: string;
  questoes: Questao[];
  respostas: RespostaGravada[];
}) {
  // numero → última resposta gravada conhecida (vinda do servidor).
  const previas = useMemo(() => {
    const m = new Map<number, RespostaGravada>();
    for (const r of respostas) m.set(r.numero, r);
    return m;
  }, [respostas]);

  const inicial = (n: number): EstadoQuestao => {
    const r = previas.get(n);
    if (!r) return { status: "pendente", rascunho: "" };
    return {
      status: "corrigida",
      rascunho: r.resposta,
      correta: r.correta,
      feedback: r.feedback ?? "",
      gravado: true,
    };
  };

  const [estados, setEstados] = useState<Record<number, EstadoQuestao>>({});
  const estadoDe = (n: number) => estados[n] ?? inicial(n);
  const setEstado = (n: number, e: EstadoQuestao) =>
    setEstados((s) => ({ ...s, [n]: e }));

  async function enviar(q: Questao, resposta: string) {
    if (!resposta.trim()) return;
    // Múltipla escolha: feedback instantâneo local; a gravação chega do POST.
    if (q.tipo === "multipla_escolha") {
      const certa = gabaritoCorreto(resposta, q);
      setEstado(q.numero, {
        status: "corrigida",
        rascunho: resposta,
        correta: certa,
        feedback: q.explicacao || (certa ? "Isso mesmo!" : "Não foi dessa vez."),
        gravado: false,
      });
    } else {
      setEstado(q.numero, { status: "enviando", rascunho: resposta });
    }
    const r = await corrigir(aulaId, q.numero, resposta);
    if (r.ok) {
      setEstado(q.numero, {
        status: "corrigida",
        rascunho: resposta,
        correta: r.correta ?? null,
        feedback: r.feedback ?? q.explicacao ?? "",
        gravado: r.gravado ?? false,
      });
    } else if (q.tipo === "multipla_escolha") {
      setEstado(q.numero, {
        status: "corrigida",
        rascunho: resposta,
        correta: gabaritoCorreto(resposta, q),
        feedback: q.explicacao,
        gravado: false,
      });
    } else {
      setEstado(q.numero, {
        status: "erro",
        rascunho: resposta,
        mensagem:
          r.detalhe ?? r.erro ?? "Não consegui corrigir agora. Tente de novo.",
      });
    }
  }

  const respondidas = questoes.filter(
    (q) => estadoDe(q.numero).status === "corrigida",
  ).length;
  const acertos = questoes.filter((q) => {
    const e = estadoDe(q.numero);
    return e.status === "corrigida" && e.correta === true;
  }).length;

  return (
    <div className="flex flex-col gap-4">
      {respondidas > 0 ? (
        <p className="text-sm text-muted-foreground">
          {respondidas} de {questoes.length} respondidas · {acertos} certa
          {acertos === 1 ? "" : "s"}
        </p>
      ) : null}
      {questoes.map((q) => (
        <QuestaoCard
          key={q.numero}
          questao={q}
          estado={estadoDe(q.numero)}
          onRascunho={(v) =>
            setEstado(q.numero, { status: "pendente", rascunho: v })
          }
          onEnviar={(v) => void enviar(q, v)}
        />
      ))}
    </div>
  );
}

function QuestaoCard({
  questao: q,
  estado,
  onRascunho,
  onEnviar,
}: {
  questao: Questao;
  estado: EstadoQuestao;
  onRascunho: (v: string) => void;
  onEnviar: (v: string) => void;
}) {
  const corrigida = estado.status === "corrigida";
  return (
    <article className="rounded-xl border border-border p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-medium">
          {q.numero}. {q.enunciado}
        </p>
        {corrigida && estado.correta !== null ? (
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${
              estado.correta
                ? "bg-green-500/10 text-green-700 dark:text-green-300"
                : "bg-red-500/10 text-red-700 dark:text-red-300"
            }`}
          >
            {estado.correta ? "Certa" : "Errada"}
          </span>
        ) : null}
      </div>
      {q.duvida_relacionada ? (
        <p className="mt-1 text-xs text-muted-foreground">
          Cobre a dúvida que você teve na aula: {q.duvida_relacionada}
        </p>
      ) : null}

      {q.tipo === "multipla_escolha" ? (
        <ul className="mt-3 flex flex-col gap-1.5">
          {q.alternativas.map((alt, i) => {
            const letra = String.fromCharCode(97 + i);
            const escolhida =
              corrigida || estado.status === "enviando"
                ? estado.rascunho === alt
                : false;
            const certa = corrigida && gabaritoCorreto(alt, q);
            return (
              <li key={`${q.numero}-${i}`}>
                <button
                  type="button"
                  disabled={corrigida}
                  onClick={() => onEnviar(alt)}
                  className={`w-full rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-default ${
                    certa
                      ? "border-green-500/50 bg-green-500/10"
                      : escolhida
                        ? "border-red-500/50 bg-red-500/10"
                        : "border-border hover:bg-muted"
                  }`}
                >
                  <span className="mr-2 font-mono text-xs text-muted-foreground">
                    {letra})
                  </span>
                  {alt}
                </button>
              </li>
            );
          })}
        </ul>
      ) : corrigida ? (
        <p className="mt-3 whitespace-pre-wrap rounded-lg bg-muted px-3 py-2 text-sm">
          {estado.rascunho}
        </p>
      ) : (
        <div className="mt-3 flex flex-col gap-2">
          <textarea
            value={estado.rascunho}
            onChange={(e) => onRascunho(e.target.value)}
            rows={3}
            placeholder="Escreva sua resposta…"
            disabled={estado.status === "enviando"}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          {estado.status === "erro" ? (
            <p className="text-sm text-destructive">{estado.mensagem}</p>
          ) : null}
          <div>
            <Button
              type="button"
              size="sm"
              disabled={estado.status === "enviando" || !estado.rascunho.trim()}
              onClick={() => onEnviar(estado.rascunho)}
            >
              {estado.status === "enviando"
                ? "Corrigindo…"
                : estado.status === "erro"
                  ? "Tentar de novo"
                  : "Corrigir com o tutor"}
            </Button>
          </div>
        </div>
      )}

      {corrigida ? (
        <div className="mt-3 border-t border-border pt-3">
          {estado.feedback ? (
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {estado.feedback}
            </p>
          ) : null}
          {q.tipo === "multipla_escolha" && estado.correta === false && q.gabarito ? (
            <p className="mt-1 text-sm">
              Resposta certa: <strong>{q.gabarito}</strong>
            </p>
          ) : null}
          {!estado.gravado ? (
            <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
              Corrigida na tela, mas não gravada (servidor ou banco fora).
            </p>
          ) : null}
          {q.tipo === "aberta" ? (
            <button
              type="button"
              onClick={() => onRascunho(estado.rascunho)}
              className="mt-2 text-xs text-muted-foreground underline"
            >
              responder de novo
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
