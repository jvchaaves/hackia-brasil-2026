// Tela "Treinar redação" (spec 07): form no client + histórico do aluno
// renderizado no servidor a partir de `redacoes`.
// Com Cache Components ligado, o que lê runtime data (searchParams, cookies,
// Supabase) fica dentro de <Suspense>.

import { Suspense } from "react";
import type { Metadata } from "next";
import { FileText, History, PenLine } from "lucide-react";
import { Carregando, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { buscarAluno } from "@/src/lib/dados";
import { exigirAlunoId } from "@/src/lib/sessao";
import { listarRedacoes } from "@/src/redacao/supabase";
import { TreinarRedacao } from "./treinar-redacao";

export const metadata: Metadata = { title: "Treinar redação" };

function dataDe(registro: { criado_em?: string | null }): string {
  const bruta = registro.criado_em;
  if (!bruta) return "";
  const d = new Date(bruta);
  return Number.isNaN(d.getTime())
    ? String(bruta)
    : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function totalDe(correcao: unknown): number | null {
  const total = (correcao as { pontuacao_total?: unknown })?.pontuacao_total;
  return typeof total === "number" ? total : null;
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
    listarRedacoes(alunoId),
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
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Treinar redação
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Escreva ou mande a foto da redação. O tutor corrige nas 5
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

        <section className="flex flex-col gap-3" aria-labelledby="hist">
          <h2 id="hist" className="flex items-center gap-2 text-lg font-bold">
            <History className="size-5 text-tutor-azul" aria-hidden />
            Histórico de redações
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
            <ul className="flex flex-col gap-2">
              {historico.map((r, i) => {
                const total = totalDe(r.correcao);
                return (
                  <li
                    key={r.id ?? i}
                    className="cartao flex items-center gap-3 px-4 py-3"
                  >
                    <span className="ladrilho size-10 bg-tutor-lilas-fundo text-tutor-azul-forte">
                      <FileText className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {r.tema ?? "Redação"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {dataDe(r)}
                      </p>
                      {total !== null ? (
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-tutor-lilas-fundo">
                          <div
                            className="h-full rounded-full bg-tutor-teal-forte"
                            style={{ width: `${total / 10}%` }}
                          />
                        </div>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-right">
                      <span className="block text-lg leading-none font-bold text-tutor-azul-forte">
                        {total ?? "—"}
                      </span>
                      <span className="text-[0.65rem] text-muted-foreground">
                        /1000
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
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
