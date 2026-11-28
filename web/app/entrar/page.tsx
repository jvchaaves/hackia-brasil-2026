import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { BannerDemo } from "@/src/components/nav";
import { entrarAluno } from "@/src/lib/acoes";
import { listarAlunos } from "@/src/lib/dados";

// Login da demo (spec 07): sem senha — a lista vem de `alunos`, escolheu, entrou.

const ERROS: Record<string, string> = {
  escolha: "Escolha um aluno para entrar.",
  aluno: "Esse aluno não existe mais. Escolha outro.",
  banco: "Não foi possível falar com o banco. Tente de novo.",
};

export default function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <>
    <BannerDemo />
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-6 p-6">
      <div className="text-center">
        <h1 className="text-2xl font-semibold tracking-tight">Tutor digital</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Demo: escolha um aluno de teste para entrar.
        </p>
      </div>
      <Suspense fallback={<Carregando texto="Buscando alunos…" />}>
        <ListaAlunos searchParams={searchParams} />
      </Suspense>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/professor" className="underline-offset-4 hover:text-foreground hover:underline">
          Sou professor
        </Link>
      </p>
    </main>
    </>
  );
}

async function ListaAlunos({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const codigoErro = typeof sp.erro === "string" ? sp.erro : undefined;

  const res = await listarAlunos();

  return (
    <div className="flex flex-col gap-3">
      {codigoErro ? (
        <Erro titulo={ERROS[codigoErro] ?? "Não foi possível entrar."} />
      ) : null}
      {!res.ok ? (
        <Erro
          titulo="Banco indisponível"
          detalhe={`Não foi possível listar os alunos (a tabela ainda pode não existir). ${res.erro}`}
        />
      ) : res.dados.length === 0 ? (
        <Vazio titulo="Nenhum aluno de teste cadastrado">
          O seed da demo ainda não rodou.
        </Vazio>
      ) : (
        res.dados.map((aluno) => (
          <form key={aluno.id} action={entrarAluno}>
            <input type="hidden" name="aluno_id" value={aluno.id} />
            <Button
              type="submit"
              variant="outline"
              className="h-auto w-full flex-col items-start gap-0.5 px-4 py-3"
            >
              {/* Só o nome (pentest #6): e-mail de menor não aparece na lista pública. */}
              <span className="font-medium">{aluno.nome}</span>
            </Button>
          </form>
        ))
      )}
    </div>
  );
}
