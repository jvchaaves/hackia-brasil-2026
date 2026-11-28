import Link from "next/link";
import { Suspense } from "react";
import { IconeMateria } from "@/src/components/aula-item";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { BannerDemo } from "@/src/components/nav";
import { Button } from "@/src/components/ui/button";
import { listarProfessores } from "../dados";
import { entrarProfessor } from "./acoes";

// T41 · Login do professor (espelho de /entrar): sem senha na demo, a lista vem de
// `professores`, escolheu, entrou. O cookie é assinado (src/lib/sessao-professor.ts).

const ERROS: Record<string, string> = {
  escolha: "Escolha um professor para entrar.",
  professor: "Esse professor não existe mais. Escolha outro.",
  banco: "Não foi possível falar com o banco. Tente de novo.",
};

type Params = Promise<Record<string, string | string[] | undefined>>;

export default function EntrarProfessorPage({ searchParams }: { searchParams: Params }) {
  return (
    <>
      <BannerDemo />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-6">
        <div className="text-center">
          <p className="selo mb-2 inline-flex bg-tutor-lilas-fundo text-tutor-azul-forte">Portal do professor</p>
          <h1 className="text-2xl font-semibold tracking-tight">Entrar como professor</h1>
          <p className="mt-1 text-sm text-muted-foreground">Demo: escolha um professor de teste.</p>
        </div>
        <Suspense fallback={<Carregando texto="Buscando professores…" />}>
          <Lista searchParams={searchParams} />
        </Suspense>
        <p className="text-center text-sm text-muted-foreground">
          <Link href="/entrar" className="underline-offset-4 hover:text-foreground hover:underline">
            Sou aluno
          </Link>
        </p>
      </main>
    </>
  );
}

async function Lista({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const codigoErro = typeof sp.erro === "string" ? sp.erro : undefined;
  const res = await listarProfessores();

  return (
    <div className="flex flex-col gap-3">
      {codigoErro ? <Erro titulo={ERROS[codigoErro] ?? "Não foi possível entrar."} /> : null}
      {!res.ok ? (
        <Erro
          titulo="Banco indisponível"
          detalhe={`Não foi possível listar os professores (a migração de professores foi aplicada?). ${res.erro}`}
        />
      ) : res.dados.length === 0 ? (
        <Vazio titulo="Nenhum professor cadastrado">A migração de professores ainda não rodou.</Vazio>
      ) : (
        res.dados.map((p) => (
          <form key={p.id} action={entrarProfessor}>
            <input type="hidden" name="professor_id" value={p.id} />
            <Button type="submit" variant="outline" className="h-auto w-full justify-start gap-3 px-4 py-3">
              <IconeMateria nome={p.disciplina} />
              <span className="flex flex-col items-start gap-0.5">
                {/* Sem e-mail na lista pública, como na de alunos. */}
                <span className="font-medium">{p.nome}</span>
                <span className="text-xs text-muted-foreground">
                  {p.disciplina} · {p.escola}
                </span>
              </span>
            </Button>
          </form>
        ))
      )}
    </div>
  );
}
