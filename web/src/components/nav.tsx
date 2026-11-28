import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { LogOut } from "lucide-react";
import { NavLinks } from "@/src/components/nav-links";
import { sairAluno } from "@/src/lib/acoes";
import { demoSemBanco } from "@/src/lib/demo";

// Navegação do site do aluno. `alunoNome` vem da página (que já buscou o aluno).
// Desktop: barra no topo. Celular: topo enxuto + abas fixas embaixo.
// `largura` acompanha o container da página (a tela da aula é mais larga).
export function Nav({
  alunoNome,
  largura = "max-w-5xl",
}: {
  alunoNome?: string;
  largura?: string;
}) {
  const inicial = alunoNome?.trim().charAt(0).toUpperCase();
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/80 backdrop-blur-md">
        <BannerDemo />
        <div
          className={`mx-auto flex w-full ${largura} items-center gap-3 px-4 py-2.5 sm:px-6`}
        >
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 rounded-full font-bold tracking-tight"
          >
            <Image
              src="/mascote/mascote-64.png"
              alt=""
              width={32}
              height={32}
              className="size-8 rounded-full bg-tutor-creme ring-1 ring-tutor-ambar/40"
              priority
            />
            <span>Tutor digital</span>
          </Link>
          <nav aria-label="Principal" className="hidden flex-1 justify-center md:flex">
            <NavLinks variante="topo" />
          </nav>
          <div className="ml-auto flex items-center gap-2 md:ml-0">
            {alunoNome ? (
              <form action={sairAluno} className="flex items-center gap-2">
                <span className="hidden text-sm font-semibold text-muted-foreground lg:inline">
                  {alunoNome}
                </span>
                <span
                  className="grad-tutor flex size-8 items-center justify-center rounded-full text-sm font-bold text-white"
                  aria-hidden
                >
                  {inicial}
                </span>
                <button
                  type="submit"
                  className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  aria-label="Sair"
                  title="Sair"
                >
                  <LogOut className="size-4" aria-hidden />
                </button>
              </form>
            ) : (
              <Link
                className="rounded-full px-3 py-1.5 text-sm font-semibold text-tutor-azul-forte hover:bg-tutor-lilas-fundo"
                href="/entrar"
              >
                Entrar
              </Link>
            )}
          </div>
        </div>
      </header>
      <nav
        aria-label="Principal"
        data-nav-inferior
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <NavLinks variante="inferior" />
      </nav>
    </>
  );
}

// Faixa discreta do modo demo sem banco (T21). `connection()` força a leitura do
// env em tempo de requisição: sem isso o prerender gravaria o valor do build.
async function FaixaDemo() {
  await connection();
  if (!demoSemBanco()) return null;
  return (
    <div data-faixa-demo className="bg-tutor-creme px-4 py-1 text-center text-[0.7rem] font-semibold text-amber-800">
      Modo demo · dados de exemplo, nada é gravado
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
