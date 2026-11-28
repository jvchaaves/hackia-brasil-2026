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
        <h1 className="text-2xl font-semibold tracking-tight">
          Olá, {aluno.nome.split(" ")[0]}
        </h1>

        {!aulasRes.ok ? (
          <Erro
            titulo="Não foi possível carregar suas aulas"
            detalhe={aulasRes.erro}
          />
        ) : (
          <>
            <section className="rounded-xl border border-border p-5">
              <p className="text-sm font-medium text-muted-foreground">
                Próxima aula
              </p>
              {proxima ? (
                <div className="mt-2 flex flex-col gap-3">
                  <div>
                    <p className="text-lg font-medium">
                      {nomeDisciplina(proxima.disciplina_id)}
                      {proxima.tema ? ` — ${proxima.tema}` : ""}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {formatarDataHora(proxima.horario)} ·{" "}
                      {rotuloEstado(proxima.estado)}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {proxima.link ? (
                      <Button asChild size="lg">
                        <a
                          href={proxima.link}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Entrar no Meet
                        </a>
                      </Button>
                    ) : (
                      <Button size="lg" disabled>
                        Link do Meet ainda não disponível
                      </Button>
                    )}
                    <Button asChild variant="outline" size="lg">
                      <Link href={`/aulas/${proxima.id}`}>Ver aula</Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <Vazio titulo="Nenhuma aula marcada">
                  Que tal marcar a próxima?
                </Vazio>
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
              <h2 className="mb-2 text-sm font-medium text-muted-foreground">
                Aulas recentes
              </h2>
              {recentes.length === 0 ? (
                <Vazio titulo="Nenhuma aula ainda" />
              ) : (
                <ul className="flex flex-col gap-2">
                  {recentes.map((a) => (
                    <li
                      key={a.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border px-4 py-3"
                    >
                      <Link
                        href={`/aulas/${a.id}`}
                        className="min-w-0 flex-1 hover:underline"
                      >
                        <p className="truncate font-medium">
                          {nomeDisciplina(a.disciplina_id)}
                          {a.tema ? ` — ${a.tema}` : ""}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {formatarDataHora(a.horario)}
                        </p>
                      </Link>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${corEstado(a.estado)}`}
                      >
                        {rotuloEstado(a.estado)}
                      </span>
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
