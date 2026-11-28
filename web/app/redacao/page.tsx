// Tela "Treinar redação" (spec 07): form no client + histórico do aluno
// renderizado no servidor a partir de `redacoes`.
// Com Cache Components ligado, o que lê runtime data (searchParams, cookies,
// Supabase) fica dentro de <Suspense>.

import { Suspense } from "react";
import type { Metadata } from "next";
import { History, PenLine, Trophy, TrendingUp } from "lucide-react";
import { Carregando, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { buscarAluno } from "@/src/lib/dados";
import { exigirAlunoId } from "@/src/lib/sessao";
import { demoSemBanco } from "@/src/lib/demo";
import { formatarDataHora } from "@/src/lib/tipos";
import { COMPETENCIAS, type CorrecaoRedacao } from "@/src/redacao";
import { listarRedacoes, type RedacaoRegistro } from "@/src/redacao/supabase";
import { historicoDemo } from "./demo-historico";
import { AnelNota, nivelDaNota } from "./resultado";
import { TreinarRedacao } from "./treinar-redacao";

export const metadata: Metadata = { title: "Treinar redação" };

function totalDe(correcao: unknown): number | null {
  const total = (correcao as { pontuacao_total?: unknown })?.pontuacao_total;
  return typeof total === "number" ? total : null;
}

function notasDe(correcao: unknown): number[] | null {
  const comp = (correcao as CorrecaoRedacao | null)?.competencias;
  if (!comp) return null;
  return COMPETENCIAS.map((n) => comp[n]?.nota ?? 0);
}

const NOMES_CURTOS = [
  "Norma culta",
  "Tema",
  "Argumentação",
  "Coesão",
  "Proposta",
];

// Sessão (T25, revisão #7): só o cookie, via exigirAlunoId() (sem cookie →
// /entrar; no modo demo, a aluna padrão). Nada de `?aluno=` na URL.
async function CorpoRedacao() {
  const alunoId = await exigirAlunoId();
  const [historico, alunoRes] = await Promise.all([
    demoSemBanco() ? historicoDemo() : listarRedacoes(alunoId),
    buscarAluno(alunoId),
  ]);
  const nome = alunoRes.ok ? alunoRes.dados?.nome : undefined;

  return (
    <>
      <Nav alunoNome={nome} />
      <main
        id="conteudo"
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8"
      >
        <header className="surgir flex flex-col gap-3">
          <div className="flex items-center gap-3">
            <span className="ladrilho size-11 bg-tutor-creme text-amber-700">
              <PenLine className="size-5" aria-hidden />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-tinta sm:text-3xl">
              Treinar <span className="risco-urucum">redação</span>
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Escreva ou mande a foto da redação. O Sapio corrige nas 5
            competências do ENEM e explica cada nota, em até 2 minutos.
          </p>
          <ul
            className="flex flex-wrap gap-1.5"
            aria-label="Competências avaliadas"
          >
            {NOMES_CURTOS.map((n, i) => (
              <li
                key={n}
                className="selo border border-border bg-card text-muted-foreground"
              >
                <span className="font-bold text-tutor-azul-forte">
                  C{i + 1}
                </span>{" "}
                {n}
              </li>
            ))}
          </ul>
        </header>

        <TreinarRedacao />

        <Historico historico={historico} />
      </main>
    </>
  );
}

export default function PaginaRedacao() {
  return (
    <Suspense fallback={<Carregando texto="Carregando redação…" />}>
      <CorpoRedacao />
    </Suspense>
  );
}

function Historico({ historico }: { historico: RedacaoRegistro[] }) {
  const comNota = historico
    .map((r) => ({ r, total: totalDe(r.correcao) }))
    .filter(
      (x): x is { r: RedacaoRegistro; total: number } => x.total !== null,
    );
  const melhor = comNota.length
    ? Math.max(...comNota.map((x) => x.total))
    : null;
  const media = comNota.length
    ? Math.round(comNota.reduce((a, x) => a + x.total, 0) / comNota.length)
    : null;
  const ultima = comNota[0]?.total ?? null;
  const evolucao = [...comNota].reverse();
  const ganho =
    evolucao.length > 1 ? evolucao.at(-1)!.total - evolucao[0].total : null;

  return (
    <section className="flex flex-col gap-3" aria-labelledby="hist">
      <h2 id="hist" className="flex items-center gap-2 text-lg font-bold">
        <History className="size-5 text-tutor-azul" aria-hidden />
        Seu histórico
        {historico.length > 0 ? (
          <span className="selo bg-muted text-muted-foreground">
            {historico.length}
          </span>
        ) : null}
      </h2>
      {historico.length === 0 ? (
        <Vazio titulo="Nenhuma redação corrigida ainda">
          <p>Envie a primeira acima e a nota aparece aqui.</p>
        </Vazio>
      ) : (
        <>
          {ultima !== null ? (
            <div className="cartao flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
              <AnelNota total={ultima} tamanho={104} />
              <dl className="grid flex-1 grid-cols-3 gap-3 text-center sm:text-left">
                <div>
                  <dt className="text-xs text-muted-foreground">Última</dt>
                  <dd
                    className={`text-xl font-bold tabular-nums ${nivelDaNota(ultima).cor}`}
                  >
                    {ultima}
                  </dd>
                </div>
                <div>
                  <dt className="flex items-center justify-center gap-1 text-xs text-muted-foreground sm:justify-start">
                    <Trophy className="size-3 text-tutor-ambar" aria-hidden />
                    Melhor
                  </dt>
                  <dd className="text-xl font-bold tabular-nums">{melhor}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">Média</dt>
                  <dd className="text-xl font-bold tabular-nums">{media}</dd>
                </div>
              </dl>
              {ganho !== null ? (
                <div className="w-full sm:w-40">
                  <Evolucao totais={evolucao.map((x) => x.total)} />
                  <p className="mt-1 flex items-center justify-center gap-1 text-xs text-muted-foreground sm:justify-start">
                    <TrendingUp
                      className="size-3.5 text-tutor-teal-forte"
                      aria-hidden
                    />
                    {ganho >= 0 ? `+${ganho}` : ganho} pontos desde a primeira
                    redação
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}
          <ul className="flex flex-col gap-2">
            {historico.map((r, i) => {
              const total = totalDe(r.correcao);
              const notas = notasDe(r.correcao);
              return (
                <li
                  key={r.id ?? i}
                  className="cartao elevar flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">
                      {r.tema ?? "Redação"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatarDataHora(r.criado_em)}
                    </p>
                  </div>
                  {notas ? (
                    <ul
                      className="flex items-end gap-1.5"
                      aria-label="Notas por competência"
                    >
                      {notas.map((nota, j) => (
                        <li
                          key={j}
                          className="flex w-8 flex-col items-center gap-1"
                        >
                          <span
                            className="flex h-7 w-2.5 items-end overflow-hidden rounded-full bg-tutor-lilas-fundo"
                            aria-hidden
                          >
                            <span
                              className="block w-full rounded-full bg-tutor-azul"
                              style={{ height: `${(nota / 200) * 100}%` }}
                            />
                          </span>
                          <span className="text-[0.6rem] leading-none text-muted-foreground tabular-nums">
                            <span className="sr-only">
                              Competência {j + 1}:{" "}
                            </span>
                            <span aria-hidden>C{j + 1}</span>
                            <span className="sr-only">{nota}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <span className="shrink-0 sm:w-16 sm:text-right">
                    <span
                      className={`text-xl leading-none font-bold tabular-nums ${total !== null ? nivelDaNota(total).cor : ""}`}
                    >
                      {total ?? "—"}
                    </span>
                    <span className="text-[0.65rem] text-muted-foreground">
                      {" "}
                      /1000
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}

function Evolucao({ totais }: { totais: number[] }) {
  const n = totais.length;
  const pts = totais
    .map((t, i) => `${(i / (n - 1)) * 100},${100 - (t / 1000) * 100}`)
    .join(" ");
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="h-10 w-full overflow-visible"
      role="img"
      aria-label={`Notas em ordem: ${totais.join(", ")}`}
    >
      <polyline
        points={pts}
        fill="none"
        stroke="var(--tutor-teal-forte)"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
