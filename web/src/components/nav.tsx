import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CascaTopo } from "@/src/components/nav-casca";
import { NavLinks } from "@/src/components/nav-links";
import { MenuUsuario } from "@/src/components/menu-usuario";
import { demoSemBanco } from "@/src/lib/demo";
import { ALUNOS, TURMAS } from "@/src/lib/demo/dados";
import { alunoIdAtual } from "@/src/lib/sessao";
import { ALUNO_PADRAO_DEMO } from "@/src/lib/demo";
import { supabaseServer } from "@/src/lib/supabase";

// Navegação do site do aluno. `alunoNome` vem da página (que já buscou o aluno).
// Desktop: barra flutuante de vidro no topo. Celular: topo enxuto + doca de
// abas embaixo. `largura` acompanha o container da página.
export function Nav({
  alunoNome,
  largura = "max-w-5xl",
}: {
  alunoNome?: string;
  largura?: string;
}) {
  return (
    <>
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-full focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Pular para o conteúdo
      </a>
      <BannerDemo />
      <CascaTopo>
        <div
          className={`vidro-topo pointer-events-auto mx-auto flex w-full ${largura} items-center gap-3 rounded-full py-1.5 pr-1.5 pl-2`}
        >
          <Link
            href="/"
            aria-label="Tutor digital, início"
            className="group/logo flex shrink-0 items-center gap-2.5 rounded-full pr-2 focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="grad-tutor relative flex size-9 items-center justify-center rounded-full p-[2px] shadow-[0_2px_10px_rgb(71_110_228/0.3)]">
              <span className="flex size-full items-center justify-center overflow-hidden rounded-full bg-tutor-creme">
                <Image
                  src="/mascote/mascote-256.png"
                  alt=""
                  width={36}
                  height={36}
                  className="size-8 translate-y-0.5 transition-transform duration-500 ease-[cubic-bezier(.34,1.56,.64,1)] group-hover/logo:-rotate-8 group-hover/logo:scale-110"
                  priority
                />
              </span>
            </span>
            <span className="text-[0.95rem] leading-none font-bold tracking-tight">
              Tutor <span className="texto-grad">digital</span>
            </span>
          </Link>
          <nav
            aria-label="Principal"
            className="hidden flex-1 justify-center md:flex"
          >
            <NavLinks variante="topo" />
          </nav>
          <div className="ml-auto flex items-center md:ml-0">
            {alunoNome ? (
              <MenuUsuario
                nome={alunoNome}
                serie={
                  <Suspense fallback="Estudante">
                    <SerieAluno />
                  </Suspense>
                }
              />
            ) : (
              <Link
                className="rounded-full px-4 py-2 text-sm font-semibold text-tutor-azul-forte transition-colors hover:bg-tutor-lilas-fundo"
                href="/entrar"
              >
                Entrar
              </Link>
            )}
          </div>
        </div>
      </CascaTopo>
      <nav aria-label="Principal" data-nav-inferior className="doca md:hidden">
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
    <div
      data-faixa-demo
      className="bg-tutor-creme px-4 py-1 text-center text-[0.7rem] font-semibold text-amber-800"
    >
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

// Série e turno da turma do aluno logado, para o menu da conta.
async function SerieAluno() {
  const texto = await buscarSerie().catch(() => null);
  return texto ?? "Estudante";
}

async function buscarSerie(): Promise<string | null> {
  const id = await alunoIdAtual();
  if (demoSemBanco()) {
    const aluno =
      ALUNOS.find((a) => a.id === (id ?? ALUNO_PADRAO_DEMO)) ?? ALUNOS[0];
    const turma = TURMAS.find((t) => t.id === aluno.turma_id);
    return turma ? `${turma.serie} · ${turma.turno}` : null;
  }
  if (!id) return null;
  const { data } = await supabaseServer()
    .from("alunos")
    .select("turmas(serie, turno)")
    .eq("id", id)
    .maybeSingle();
  const turma = (
    data as { turmas: { serie: string; turno: string | null } | null } | null
  )?.turmas;
  return turma ? [turma.serie, turma.turno].filter(Boolean).join(" · ") : null;
}
