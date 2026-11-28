import type { CSSProperties, ReactNode } from "react";
import { BookOpen, MessageSquareText, RotateCcw, ScanText } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import {
  COMPETENCIAS,
  NOMES_COMPETENCIAS,
  type CorrecaoRedacao,
} from "@/src/redacao";
import "./redacao.css";

export function nivelDaNota(total: number) {
  if (total >= 900)
    return {
      rotulo: "Excelente",
      cor: "text-tutor-teal-forte",
      traco: "var(--tutor-teal-forte)",
    };
  if (total >= 700)
    return {
      rotulo: "Muito bom",
      cor: "text-tutor-azul-forte",
      traco: "var(--tutor-azul-forte)",
    };
  if (total >= 500)
    return {
      rotulo: "No caminho",
      cor: "text-amber-700",
      traco: "var(--tutor-ambar)",
    };
  return { rotulo: "Precisa de treino", cor: "text-red-700", traco: "#e25555" };
}

function corDaCompetencia(nota: number) {
  if (nota >= 160) return "bg-tutor-teal-forte";
  if (nota >= 120) return "bg-tutor-azul";
  if (nota >= 80) return "bg-tutor-ambar";
  return "bg-red-400";
}

export function AnelNota({
  total,
  tamanho = 132,
}: {
  total: number;
  tamanho?: number;
}) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const nivel = nivelDaNota(total);
  return (
    <div
      className="relative shrink-0"
      style={{ width: tamanho, height: tamanho }}
    >
      <svg viewBox="0 0 120 120" className="size-full" aria-hidden>
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke="var(--tutor-lilas-fundo)"
          strokeWidth="10"
        />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          stroke={nivel.traco}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.min(1, total / 1000))}
          className="rd-anel"
          style={{ "--total": c } as CSSProperties}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl leading-none font-bold tracking-tight tabular-nums">
          {total}
        </span>
        <span className="text-[0.65rem] font-semibold text-muted-foreground">
          de 1000
        </span>
      </div>
    </div>
  );
}

export function ResultadoCorrecao({
  correcao,
  rotuloFonte,
  referencial,
  aoRecomecar,
}: {
  correcao: CorrecaoRedacao;
  rotuloFonte: string;
  referencial: ReactNode;
  aoRecomecar: () => void;
}) {
  const total = correcao.pontuacao_total;
  const nivel = nivelDaNota(total);
  const notas = COMPETENCIAS.map((n) => ({
    n,
    nota: correcao.competencias?.[n]?.nota ?? 0,
  }));
  const melhor = [...notas].sort((a, b) => b.nota - a.nota)[0];
  const pior = [...notas].sort((a, b) => a.nota - b.nota)[0];

  return (
    <div
      className={`rd-surgir flex flex-col gap-5 border-t border-border pt-5`}
      aria-live="polite"
    >
      <div className="flex flex-col items-center gap-4 rounded-2xl bg-gradient-to-br from-tutor-lilas-fundo to-tutor-teal-fundo/60 p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5">
        <AnelNota total={total} />
        <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center sm:items-start sm:text-left">
          <span className="selo bg-card text-muted-foreground">
            {rotuloFonte}
          </span>
          <h2 className={`text-2xl font-bold tracking-tight ${nivel.cor}`}>
            {nivel.rotulo}
          </h2>
          <p className="text-sm text-muted-foreground">
            Ponto forte:{" "}
            <strong className="text-foreground">C{melhor.n}</strong> (
            {melhor.nota}). Para subir mais, foque na{" "}
            <strong className="text-foreground">C{pior.n}</strong> ({pior.nota}
            ).
          </p>
        </div>
      </div>

      <ul
        className="grid gap-3 sm:grid-cols-2"
        aria-label="Nota por competência"
      >
        {COMPETENCIAS.map((n, i) => {
          const comp = correcao.competencias?.[n];
          const nota = comp?.nota ?? 0;
          return (
            <li
              key={n}
              className={`rd-surgir elevar flex flex-col gap-2 rounded-2xl border border-border bg-card p-4 ${n === "5" ? "sm:col-span-2" : ""}`}
              style={{ animationDelay: `${120 + i * 70}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-tutor-lilas-fundo text-xs font-bold text-tutor-azul-forte">
                    C{n}
                  </span>
                  <p className="text-sm leading-snug font-semibold">
                    {NOMES_COMPETENCIAS[n]}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-bold tabular-nums">
                  {nota}
                  <span className="text-xs font-medium text-muted-foreground">
                    /200
                  </span>
                </p>
              </div>
              <div className="flex h-2 gap-0.5" aria-hidden>
                {[40, 80, 120, 160, 200].map((faixa, j) => (
                  <span
                    key={faixa}
                    className="flex-1 overflow-hidden rounded-full bg-tutor-lilas-fundo"
                  >
                    <span
                      className={`rd-crescer block h-full rounded-full ${corDaCompetencia(nota)}`}
                      style={{
                        width: `${Math.max(0, Math.min(1, (nota - (faixa - 40)) / 40)) * 100}%`,
                        animationDelay: `${250 + i * 70 + j * 60}ms`,
                      }}
                    />
                  </span>
                ))}
              </div>
              {comp?.comentario ? (
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {comp.comentario}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>

      {correcao.feedback_geral ? (
        <div className="flex gap-3 rounded-2xl border border-tutor-azul/20 bg-tutor-lilas-fundo/50 p-4">
          <MessageSquareText
            className="mt-0.5 size-5 shrink-0 text-tutor-azul"
            aria-hidden
          />
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-bold">O que o tutor achou</h3>
            <p className="text-sm whitespace-pre-wrap text-muted-foreground">
              {correcao.feedback_geral}
            </p>
          </div>
        </div>
      ) : null}

      {referencial ? (
        <details className="group rounded-2xl border border-border p-4">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold">
            <BookOpen className="size-4 text-tutor-azul" aria-hidden />
            Referencial teórico
          </summary>
          <div className="mt-3">{referencial}</div>
        </details>
      ) : null}

      {correcao.ocr_text ? (
        <details className="rounded-2xl border border-border p-4">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-bold">
            <ScanText className="size-4 text-tutor-azul" aria-hidden />
            Texto lido da sua foto
          </summary>
          <p className="mt-2 text-sm whitespace-pre-wrap text-muted-foreground">
            {correcao.ocr_text}
          </p>
        </details>
      ) : null}

      <Button variant="outline" className="self-start" onClick={aoRecomecar}>
        <RotateCcw aria-hidden />
        Corrigir outra redação
      </Button>
    </div>
  );
}
