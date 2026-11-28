import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CalendarPlus,
  ChartLine,
  ChevronRight,
  Clock,
  PenLine,
  Sparkles,
  Video,
} from "lucide-react";
import { Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { sairAluno } from "@/src/lib/acoes";
import {
  buscarAluno,
  listarAulasDoAluno,
  listarDisciplinas,
} from "@/src/lib/dados";
import { exigirAlunoId } from "@/src/lib/sessao";
import {
  escolherProximaAula,
  formatarDataHora,
  rotuloEstado,
} from "@/src/lib/tipos";
import { CartaoAula, hora, quandoRelativo } from "@/src/components/aula-item";

const ATALHOS = [
  {
    href: "/marcar",
    titulo: "Marcar aula",
    texto: "Escolha matéria, tema e horário.",
    Icone: CalendarPlus,
    cor: "bg-tutor-lilas-fundo text-tutor-azul-forte",
  },
  {
    href: "/redacao",
    titulo: "Treinar redação",
    texto: "Correção nas 5 competências do ENEM.",
    Icone: PenLine,
    cor: "bg-tutor-creme text-amber-700",
  },
  {
    href: "/progresso",
    titulo: "Meu progresso",
    texto: "O que você domina e onde trava.",
    Icone: ChartLine,
    cor: "bg-tutor-teal-fundo text-tutor-teal-forte",
  },
];

// Início (spec 07): próxima aula com "entrar no Meet", aulas recentes e
// atalhos para marcar aula e treinar redação.

export default function Home() {
  return (
    <>
      <Suspense fallback={<Carregando />}>
        <Conteudo />
      </Suspense>
    </>
  );
}

async function Conteudo() {
  const alunoId = await exigirAlunoId();
  const alunoRes = await buscarAluno(alunoId);

  if (!alunoRes.ok) {
    return (
      <>
        <Nav />
        <main id="conteudo" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6">
          <Erro
            titulo="Banco indisponível"
            detalhe={`Não foi possível carregar seus dados. ${alunoRes.erro}`}
          />
        </main>
      </>
    );
  }
  if (!alunoRes.dados) {
    return (
      <>
        <Nav />
        <main id="conteudo" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6">
          <Vazio titulo="Aluno não encontrado">
            <p>Este login não existe mais.</p>
            <form action={sairAluno} className="mt-3">
              <Button type="submit" variant="outline" size="sm">
                Entrar com outro aluno
              </Button>
            </form>
          </Vazio>
        </main>
      </>
    );
  }

  const aluno = alunoRes.dados;
  const [aulasRes, disciplinasRes] = await Promise.all([
    listarAulasDoAluno(aluno.id),
    listarDisciplinas(),
  ]);
  const nomesDisciplinas = new Map(
    (disciplinasRes.ok ? disciplinasRes.dados : []).map((d) => [d.id, d.nome]),
  );
  const nomeDisciplina = (id: string | null) =>
    (id && nomesDisciplinas.get(id)) || "—";

  const aulas = aulasRes.ok ? aulasRes.dados : [];
  const proxima = escolherProximaAula(aulas);
  const recentes = aulas
    .filter((a) => a !== proxima)
    .sort(
      (x, y) => new Date(y.horario).getTime() - new Date(x.horario).getTime(),
    )
    .slice(0, 5);

  const ultimaEntregue = aulas
    .filter((a) => a.estado === "entregue")
    .sort(
      (x, y) => new Date(y.horario).getTime() - new Date(x.horario).getTime(),
    )[0];
  const primeiroNome = aluno.nome.split(" ")[0];

  return (
    <>
      <Nav alunoNome={aluno.nome} />
      <main
        id="conteudo"
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8"
      >
        <header className="surgir">
          <h1 className="text-3xl font-bold tracking-tight text-tinta sm:text-4xl">
            Olá, <span className="risco-urucum">{primeiroNome}</span>!
          </h1>
          <p className="mt-1 text-muted-foreground">
            O Sápio está por aqui. Bora aprender?
          </p>
        </header>

        {!aulasRes.ok ? (
          <Erro
            titulo="Não foi possível carregar suas aulas"
            detalhe={aulasRes.erro}
          />
        ) : (
          <>
            <section
              aria-label="Próxima aula"
              className="grad-tutor surgir relative overflow-hidden rounded-3xl p-6 text-white shadow-[0_12px_32px_rgb(71_110_228/0.28)] sm:p-7"
            >
              <span
                className="pointer-events-none absolute -top-16 -right-10 size-56 rounded-full bg-white/10"
                aria-hidden
              />
              <span
                className="pointer-events-none absolute -bottom-20 right-24 size-40 rounded-full bg-tutor-amarelo/20"
                aria-hidden
              />
              <span
                className="pointer-events-none absolute -right-4 -bottom-5 flex size-32 items-center justify-center rounded-full bg-creme shadow-[0_10px_28px_rgb(28_39_53/0.28)] ring-4 ring-white/25 sm:right-6 sm:bottom-auto sm:top-1/2 sm:size-40 sm:-translate-y-1/2"
                aria-hidden
              >
                <Image
                  src="/mascote/mascote-256.png"
                  alt=""
                  width={256}
                  height={256}
                  priority
                  className="size-[88%] translate-y-[6%] object-contain"
                />
              </span>
              <div className="relative flex flex-col gap-4 pr-20 sm:pr-44">
                <p className="flex items-center gap-2 text-xs font-bold tracking-wider uppercase">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-tutor-amarelo opacity-75 motion-reduce:hidden" />
                    <span className="relative inline-flex size-2 rounded-full bg-tutor-amarelo" />
                  </span>
                  Próxima aula
                </p>
                {proxima ? (
                  <>
                    <div>
                      <p className="text-sm font-semibold opacity-90">
                        {nomeDisciplina(proxima.disciplina_id)}
                      </p>
                      <p className="text-2xl leading-tight font-bold sm:text-3xl">
                        {proxima.tema ?? "Aula de reforço"}
                      </p>
                      <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-sm font-semibold">
                        <CalendarClock className="size-4" aria-hidden />
                        {(() => {
                          const rel = quandoRelativo(proxima.horario);
                          return rel
                            ? `${rel.charAt(0).toUpperCase()}${rel.slice(1)}, ${hora(proxima.horario)}`
                            : formatarDataHora(proxima.horario);
                        })()}
                        <span className="opacity-70">·</span>
                        {rotuloEstado(proxima.estado)}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {proxima.link ? (
                        <Button
                          asChild
                          size="lg"
                          className="bg-white font-bold text-tutor-azul-forte hover:bg-white/90"
                        >
                          <a
                            href={proxima.link}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            <Video aria-hidden /> Entrar no Meet
                          </a>
                        </Button>
                      ) : null}
                      <Button
                        asChild
                        size="lg"
                        variant="outline"
                        className="border-white/50 bg-white/10 font-bold text-white hover:bg-white/20 hover:text-white"
                      >
                        <Link href={`/aulas/${proxima.id}`}>
                          Ver aula <ArrowRight aria-hidden />
                        </Link>
                      </Button>
                    </div>
                    {!proxima.link ? (
                      <p className="flex items-center gap-1.5 text-xs font-medium opacity-90">
                        <Clock className="size-3.5" aria-hidden />O link do
                        Meet aparece aqui e chega no seu e-mail antes da aula.
                      </p>
                    ) : null}
                  </>
                ) : (
                  <>
                    <div>
                      <p className="text-2xl leading-tight font-bold sm:text-3xl">
                        Nenhuma aula marcada
                      </p>
                      <p className="mt-1 text-sm opacity-90">
                        Que tal marcar a próxima? O Sápio prepara o material pra
                        você.
                      </p>
                    </div>
                    <div>
                      <Button
                        asChild
                        size="lg"
                        className="bg-white font-bold text-tutor-azul-forte hover:bg-white/90"
                      >
                        <Link href="/marcar">
                          <CalendarPlus aria-hidden /> Marcar aula
                        </Link>
                      </Button>
                    </div>
                  </>
                )}
              </div>
            </section>

            {ultimaEntregue ? (
              <Link
                href={`/aulas/${ultimaEntregue.id}`}
                className="cartao cartao-clicavel surgir group flex items-center gap-4 border-tutor-teal/50 bg-gradient-to-r from-tutor-teal-fundo to-card p-4"
              >
                <span className="ladrilho size-11 bg-tutor-teal text-white">
                  <Sparkles className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold tracking-wider text-tutor-teal-forte uppercase">
                    Material pronto
                  </p>
                  <p className="truncate font-bold">
                    Revise {ultimaEntregue.tema ?? "a última aula"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Resumo, slides, exercícios e um chat com a aula.
                  </p>
                </div>
                <ChevronRight
                  className="size-5 shrink-0 text-tutor-teal-forte transition-transform group-hover:translate-x-0.5"
                  aria-hidden
                />
              </Link>
            ) : null}

            <section aria-label="Atalhos" className="grid grid-cols-3 gap-3">
              {ATALHOS.map(({ href, titulo, texto, Icone, cor }) => (
                <Link
                  key={href}
                  href={href}
                  className="cartao cartao-clicavel flex flex-col gap-2 p-3 sm:p-4"
                >
                  <span className={`ladrilho size-10 ${cor}`} aria-hidden>
                    <Icone className="size-5" />
                  </span>
                  <span className="text-sm leading-tight font-bold sm:text-base">
                    {titulo}
                  </span>
                  <span className="hidden text-xs text-muted-foreground sm:block">
                    {texto}
                  </span>
                </Link>
              ))}
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="titulo-secao">Aulas recentes</h2>
                {recentes.length > 0 ? (
                  <Link
                    href="/minhas-aulas"
                    className="text-sm font-semibold text-tutor-azul-forte hover:underline"
                  >
                    Ver todas
                  </Link>
                ) : null}
              </div>
              {recentes.length === 0 ? (
                <Vazio titulo="Nenhuma aula ainda">
                  Sua primeira aula aparece aqui depois que você marcar.
                </Vazio>
              ) : (
                <ul className="flex flex-col gap-2">
                  {recentes.map((a) => (
                    <li key={a.id}>
                      <CartaoAula
                        aula={a}
                        materia={nomesDisciplinas.get(a.disciplina_id ?? "") ?? null}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
