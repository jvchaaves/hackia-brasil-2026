import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import { sairAluno } from "@/src/lib/acoes";
import { demoSemBanco } from "@/src/lib/demo";

// Navegação do site do aluno. `alunoNome` vem da página (que já buscou o aluno).
export function Nav({ alunoNome }: { alunoNome?: string }) {
  const link = "text-sm text-muted-foreground hover:text-foreground";
  return (
    <header className="border-b border-border">
      <BannerDemo />
      <div className="mx-auto flex w-full max-w-3xl items-center gap-4 px-4 py-3">
        <Link href="/" className="font-semibold tracking-tight">
          Tutor digital
        </Link>
        <nav className="flex flex-1 items-center gap-4">
          <Link className={link} href="/marcar">
            Marcar aula
          </Link>
          <Link className={link} href="/minhas-aulas">
            Minhas aulas
          </Link>
          <Link className={link} href="/redacao">
            Treinar redação
          </Link>
          <Link className={link} href="/progresso">
            Meu progresso
          </Link>
        </nav>
        {alunoNome ? (
          <form action={sairAluno} className="flex items-center gap-2">
            <span className="hidden text-sm text-muted-foreground sm:inline">
              {alunoNome}
            </span>
            <Button variant="outline" size="sm" type="submit">
              Sair
            </Button>
          </form>
        ) : (
          <Link className={link} href="/entrar">
            Entrar
          </Link>
        )}
      </div>
    </header>
  );
}

// Faixa discreta do modo demo sem banco (T21). `connection()` força a leitura do
// env em tempo de requisição: sem isso o prerender gravaria o valor do build.
async function FaixaDemo() {
  await connection();
  if (!demoSemBanco()) return null;
  return (
    <div className="bg-amber-500/10 px-4 py-1 text-center text-xs text-amber-800 dark:text-amber-200">
      Modo demo: dados de exemplo locais (sem banco). Nada é gravado.
    </div>
  );
}

export function BannerDemo() {
  return (
    <Suspense fallback={null}>
      <FaixaDemo />
    </Suspense>
  );
}
