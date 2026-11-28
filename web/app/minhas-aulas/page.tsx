import type { Metadata } from "next";
import Link from "next/link";
import { CalendarPlus, CircleCheck } from "lucide-react";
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
import { demoSemBanco } from "@/src/lib/demo";
import { exigirAlunoId } from "@/src/lib/sessao";
import { supabaseServer } from "@/src/lib/supabase";
import { formatarDia, type Aula } from "@/src/lib/tipos";
import { CartaoAula } from "@/src/components/aula-item";

export const metadata: Metadata = { title: "Minhas aulas" };

// Minhas aulas (spec 07): lista por data com estado, matéria e tema.
// Nota: ficou em /minhas-aulas porque web/app/aulas/** está reservado
// para a T16 (tela da aula). Cada linha linka para /aulas/<id> (da T16).

type Params = Promise<Record<string, string | string[] | undefined>>;

/**
 * `?agendada=1` só vira aviso se o aluno marcou uma aula nos últimos minutos:
 * abrir ou recarregar o endereço depois não repete "Aula agendada!".
 */
async function marcouAgora(alunoId: string): Promise<boolean> {
  if (demoSemBanco()) return false;
  try {
    const { data, error } = await supabaseServer()
      .from("aulas")
      .select("id")
      .eq("aluno_id", alunoId)
      .gte("criado_em", new Date(Date.now() - 10 * 60 * 1000).toISOString())
      .limit(1);
    return !error && (data?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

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
        <main id="conteudo" className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6">
          <Erro titulo="Banco indisponível" detalhe={alunoRes.erro} />
        </main>
      </>
    );
  }
  if (!alunoRes.dados) {
    return (
      <>
        <Nav />
        <main id="conteudo" className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6">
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

  const agendada = typeof sp.agendada === "string" && (await marcouAgora(aluno.id));

  return (
    <>
      <Nav alunoNome={aluno.nome} />
      <main
        id="conteudo"
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8"
      >
        <div className="surgir flex items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-tinta">
              Minhas <span className="risco-urucum">aulas</span>
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {aulasRes.ok && aulasRes.dados.length > 0
                ? `${aulasRes.dados.length} aula${aulasRes.dados.length === 1 ? "" : "s"} · toque numa aula para ver o material`
                : "Suas aulas com o Sapio, da mais recente à mais antiga."}
            </p>
          </div>
          <Button asChild size="sm" className="shrink-0">
            <Link href="/marcar">
              <CalendarPlus aria-hidden /> Marcar
            </Link>
          </Button>
        </div>

        {agendada ? (
          <div
            className="surgir flex items-start gap-3 rounded-2xl border border-tutor-teal-forte/30 bg-tutor-teal-fundo p-4 text-sm font-medium text-tutor-teal-forte"
            role="status"
          >
            <CircleCheck className="size-5 shrink-0" aria-hidden />
            <p>
              <span className="font-bold">Aula agendada!</span> O Sapio vai
              preparar o material e o link do Meet chega pelo e-mail.
            </p>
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
                    <CartaoAula
                      aula={a}
                      materia={(a.disciplina_id && nomes.get(a.disciplina_id)) || null}
                      extra={
                        a.link ? (
                          <span className="font-semibold text-tutor-azul-forte">
                            {" "}
                            · link do Meet
                          </span>
                        ) : null
                      }
                    />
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
