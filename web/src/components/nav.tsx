import Link from "next/link";
import { Button } from "@/src/components/ui/button";
import { sairAluno } from "@/src/lib/acoes";

// Navegação do site do aluno. `alunoNome` vem da página (que já buscou o aluno).
export function Nav({ alunoNome }: { alunoNome?: string }) {
  const link = "text-sm text-muted-foreground hover:text-foreground";
  return (
    <header className="border-b border-border">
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
