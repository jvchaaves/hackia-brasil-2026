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
  formatarDataHora,
  formatarDia,
  rotuloEstado,
  type Aula,
} from "@/src/lib/tipos";

// Minhas aulas (spec 07): lista por data com estado, matéria e tema.
// Nota: ficou em /minhas-aulas porque web/app/aulas/** está reservado
// para a T16 (tela da aula). Cada linha linka para /aulas/<id> (da T16).

type Params = Promise<Record<string, string | string[] | undefined>>;

export default function MinhasAulasPage({
  searchParams,
}: {
  searchParams: Params;
}) {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const alunoId = await exigirAlunoId();
  const alunoRes = await buscarAluno(alunoId);

  if (!alunoRes.ok) {
    return (
      <>
        <Nav />
        <main className="mx-auto w-full max-w-3xl flex-1 p-6">
          <Erro titulo="Banco indisponível" detalhe={alunoRes.erro} />
        </main>
      </>
    );
  }
  if (!alunoRes.dados) {
    return (
      <>
        <Nav />
        <main className="mx-auto w-full max-w-3xl flex-1 p-6">
          <Vazio titulo="Aluno não encontrado">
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
  const nomes = new Map(
    (disciplinasRes.ok ? disciplinasRes.dados : []).map((d) => [d.id, d.nome]),
  );

  // Agrupa por dia, do mais recente para o mais antigo.
  const grupos: { dia: string; itens: Aula[] }[] = [];
  if (aulasRes.ok) {
    const ordenadas = [...aulasRes.dados].sort(
      (x, y) => new Date(y.horario).getTime() - new Date(x.horario).getTime(),
    );
    for (const a of ordenadas) {
      const dia = formatarDia(a.horario);
      const ultimo = grupos[grupos.length - 1];
      if (ultimo && ultimo.dia === dia) ultimo.itens.push(a);
      else grupos.push({ dia, itens: [a] });
    }
  }

  const agendada = typeof sp.agendada === "string";

  return (
    <>
      <Nav alunoNome={aluno.nome} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-3xl font-bold tracking-tight">Minhas aulas</h1>
          <Button asChild variant="outline" size="sm">
            <Link href="/marcar">Marcar aula</Link>
          </Button>
        </div>

        {agendada ? (
          <div className="rounded-2xl border border-tutor-teal-forte/30 bg-tutor-teal-fundo p-4 text-sm font-medium text-tutor-teal-forte">
            Aula agendada! O tutor vai preparar o material e o link do Meet
            chega pelo e-mail.
          </div>
        ) : null}

        {!aulasRes.ok ? (
          <Erro
            titulo="Não foi possível carregar suas aulas"
            detalhe={aulasRes.erro}
          />
        ) : grupos.length === 0 ? (
          <Vazio titulo="Nenhuma aula ainda">
            <p>Quando você marcar, ela aparece aqui.</p>
            <Button asChild className="mt-3" size="sm">
              <Link href="/marcar">Marcar aula</Link>
            </Button>
          </Vazio>
        ) : (
          grupos.map((g) => (
            <section key={g.dia}>
              <h2 className="titulo-secao mb-3">{g.dia}</h2>
              <ul className="flex flex-col gap-2">
                {g.itens.map((a) => (
                  <li key={a.id}>
                    <Link
                      href={`/aulas/${a.id}`}
                      className="cartao flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:border-tutor-azul/50 hover:bg-tutor-lilas-fundo/40"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">
                          {(a.disciplina_id && nomes.get(a.disciplina_id)) ||
                            "—"}
                          {a.tema ? ` — ${a.tema}` : ""}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {formatarDataHora(a.horario)}
                          {a.link ? (
                            <>
                              {" "}
                              ·{" "}
                              <span className="font-semibold text-tutor-azul-forte">
                                link do Meet
                              </span>
                            </>
                          ) : null}
                        </p>
                      </div>
                      <span className={`selo ${corEstado(a.estado)}`}>
                        {rotuloEstado(a.estado)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </main>
    </>
  );
}
