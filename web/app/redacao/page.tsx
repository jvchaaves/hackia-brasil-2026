// Tela "Treinar redação" (spec 07): form no client + histórico do aluno
// renderizado no servidor a partir de `redacoes`.
// Com Cache Components ligado, o que lê runtime data (searchParams, cookies,
// Supabase) fica dentro de <Suspense> — o cabeçalho vai no shell estático.

import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { listarRedacoes, resolverAlunoId } from "@/src/redacao/supabase";
import { TreinarRedacao } from "./treinar-redacao";

export const metadata: Metadata = { title: "Treinar redação" };

function dataDe(registro: { criado_em?: string; created_at?: string }): string {
  const bruta = registro.criado_em ?? registro.created_at;
  if (!bruta) return "";
  const d = new Date(bruta);
  return Number.isNaN(d.getTime())
    ? String(bruta)
    : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function totalDe(correcao: unknown): string {
  const total = (correcao as { pontuacao_total?: unknown })?.pontuacao_total;
  return typeof total === "number" ? `${total}/1000` : "—";
}

async function CorpoRedacao({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const sp = await searchParams;
  const alunoParam = typeof sp?.aluno === "string" ? sp.aluno : null;
  const alunoId = await resolverAlunoId(alunoParam);
  const historico = await listarRedacoes(alunoId);

  return (
    <>
      <TreinarRedacao alunoId={alunoId} />

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-medium">Histórico de redações</h2>
        {historico.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhuma redação corrigida ainda. Envie a primeira acima.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {historico.map((r, i) => (
              <li
                key={r.id ?? i}
                className="flex items-center justify-between gap-4 rounded-lg border border-border bg-card px-4 py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {r.tema ?? "Redação"}
                  </p>
                  <p className="text-xs text-muted-foreground">{dataDe(r)}</p>
                </div>
                <span className="shrink-0 text-sm font-semibold">
                  {totalDe(r.correcao)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export default function PaginaRedacao({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 p-6">
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Treinar redação
          </h1>
          <p className="text-sm text-muted-foreground">
            Correção pelas 5 competências do ENEM. Escreva ou mande a foto da
            redação — a correção pode levar até 2 minutos.
          </p>
        </div>
        <Link
          href="/"
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          ← Início
        </Link>
      </header>

      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Carregando…</p>
        }
      >
        <CorpoRedacao searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
