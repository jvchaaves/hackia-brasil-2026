import Link from "next/link";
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
  corEstado,
  escolherProximaAula,
  formatarDataHora,
  rotuloEstado,
} from "@/src/lib/tipos";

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
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6">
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
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 p-6">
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

  return (
    <>
      <Nav alunoNome={aluno.nome} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
        <header>
          <h1 className="text-3xl font-bold tracking-tight">
            Olá, {aluno.nome.split(" ")[0]}!
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Seu tutor está por aqui. Bora aprender?
          </p>
        </header>

        {!aulasRes.ok ? (
          <Erro
            titulo="Não foi possível carregar suas aulas"
            detalhe={aulasRes.erro}
          />
        ) : (
          <>
            <section className="grad-tutor rounded-3xl p-6 text-white shadow-[0_8px_24px_rgb(71_110_228/0.25)]">
              <p className="text-xs font-bold tracking-wider uppercase opacity-80">
                Próxima aula
              </p>
              {proxima ? (
                <div className="mt-3 flex flex-col gap-4">
                  <div>
                    <p className="text-2xl leading-snug font-bold">
                      {nomeDisciplina(proxima.disciplina_id)}
                      {proxima.tema ? ` — ${proxima.tema}` : ""}
                    </p>
                    <p className="mt-1 text-sm opacity-90">
                      {formatarDataHora(proxima.horario)} ·{" "}
                      {rotuloEstado(proxima.estado)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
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
                          Entrar no Meet
                        </a>
                      </Button>
                    ) : (
                      <Button
                        size="lg"
                        disabled
                        className="bg-white/90 text-tutor-azul-forte"
                      >
                        Link do Meet ainda não disponível
                      </Button>
                    )}
                    <Button
                      asChild
                      size="lg"
                      variant="outline"
                      className="border-white/50 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                    >
                      <Link href={`/aulas/${proxima.id}`}>Ver aula</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mt-3 flex flex-col gap-4">
                  <p className="text-2xl leading-snug font-bold">
                    Nenhuma aula marcada
                  </p>
                  <p className="text-sm opacity-90">
                    Que tal marcar a próxima? O tutor prepara o material pra
                    você.
                  </p>
                  <div>
                    <Button
                      asChild
                      size="lg"
                      className="bg-white font-bold text-tutor-azul-forte hover:bg-white/90"
                    >
                      <Link href="/marcar">Marcar aula</Link>
                    </Button>
                  </div>
                </div>
              )}
            </section>

            <section className="flex flex-wrap gap-3">
              <Button asChild size="lg">
                <Link href="/marcar">Marcar aula</Link>
              </Button>
              <Button asChild variant="secondary" size="lg">
                <Link href="/redacao">Treinar redação</Link>
              </Button>
            </section>

            <section>
              <h2 className="titulo-secao mb-3">Aulas recentes</h2>
              {recentes.length === 0 ? (
                <Vazio titulo="Nenhuma aula ainda" />
              ) : (
                <ul className="flex flex-col gap-2">
                  {recentes.map((a) => (
                    <li key={a.id}>
                      <Link
                        href={`/aulas/${a.id}`}
                        className="cartao flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:border-tutor-azul/50 hover:bg-tutor-lilas-fundo/40"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-semibold">
                            {nomeDisciplina(a.disciplina_id)}
                            {a.tema ? ` — ${a.tema}` : ""}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {formatarDataHora(a.horario)}
                          </p>
                        </div>
                        <span className={`selo ${corEstado(a.estado)}`}>
                          {rotuloEstado(a.estado)}
                        </span>
                      </Link>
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
