import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { sairAluno } from "@/src/lib/acoes";
import {
  buscarAluno,
  listarDisciplinas,
  listarTemasCronograma,
} from "@/src/lib/dados";
import { exigirAlunoId } from "@/src/lib/sessao";

// Marcar aula (spec 07): matéria → tema sugerido pelo cronograma da turma →
// horário. Cada passo é uma navegação com ?param= (sem JS no navegador).
// O envio final é um POST de formulário para /api/agendar.

const ERROS: Record<string, string> = {
  dados: "Faltou matéria, tema ou horário. Refaça o passo a passo.",
  horario: "Escolha um horário no futuro.",
  consentimento:
    "Sem consentimento válido registrado — a aula não pode ser marcada.",
  conflito: "Você já tem uma aula nesse horário. Escolha outro.",
  banco: "Não foi possível falar com o banco. Tente de novo.",
  inserir: "O banco recusou o agendamento (a tabela `aulas` existe?).",
};

type Params = Promise<Record<string, string | string[] | undefined>>;

function texto(p: string | string[] | undefined): string | undefined {
  return typeof p === "string" && p.length > 0 ? p : undefined;
}

export default function MarcarPage({ searchParams }: { searchParams: Params }) {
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
  const disciplinaId = texto(sp.disciplina);
  const tema = texto(sp.tema);
  const codigoErro = texto(sp.erro);
  const passo = !disciplinaId ? 1 : !tema ? 2 : 3;

  return (
    <>
      <Nav alunoNome={aluno.nome} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
        <header>
          <h1 className="text-3xl font-bold tracking-tight">Marcar aula</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Três passos e o tutor prepara tudo pra você.
          </p>
        </header>

        <Passos atual={passo} />

        {codigoErro ? (
          <Erro titulo={ERROS[codigoErro] ?? "Não foi possível agendar."} />
        ) : null}
        {texto(sp.ok) ? (
          <div className="rounded-2xl border border-tutor-teal-forte/30 bg-tutor-teal-fundo p-4 text-sm font-medium text-tutor-teal-forte">
            Aula agendada!{" "}
            <Link href="/minhas-aulas" className="underline">
              Ver minhas aulas
            </Link>
          </div>
        ) : null}

        {!disciplinaId ? (
          <PassoDisciplina />
        ) : !tema ? (
          <PassoTema
            turmaId={aluno.turma_id}
            disciplinaId={disciplinaId}
          />
        ) : (
          <PassoHorario disciplinaId={disciplinaId} tema={tema} />
        )}
      </main>
    </>
  );
}

// Indicador de passos do wizard (1 matéria → 2 tema → 3 horário).
function Passos({ atual }: { atual: number }) {
  const etapas = ["Matéria", "Tema", "Horário"];
  return (
    <ol className="flex items-center gap-2" aria-label={`Passo ${atual} de 3`}>
      {etapas.map((e, i) => {
        const n = i + 1;
        const ativo = n === atual;
        const feito = n < atual;
        return (
          <li key={e} className="flex items-center gap-2">
            {i > 0 ? (
              <span className="h-px w-4 bg-border sm:w-8" aria-hidden />
            ) : null}
            <span
              className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
                ativo
                  ? "bg-primary text-primary-foreground"
                  : feito
                    ? "bg-tutor-teal-fundo text-tutor-teal-forte"
                    : "bg-muted text-muted-foreground"
              }`}
              aria-current={ativo ? "step" : undefined}
            >
              <span
                className={`flex size-4 items-center justify-center rounded-full text-[0.65rem] ${
                  ativo ? "bg-white/25" : feito ? "bg-tutor-teal/30" : "bg-border"
                }`}
              >
                {n}
              </span>
              {e}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// Passo 1: matéria.
async function PassoDisciplina() {
  const res = await listarDisciplinas();
  if (!res.ok) {
    return (
      <Erro titulo="Não foi possível listar as matérias" detalhe={res.erro} />
    );
  }
  if (res.dados.length === 0) {
    return (
      <Vazio titulo="Nenhuma matéria cadastrada">
        O seed da demo ainda não rodou.
      </Vazio>
    );
  }
  return (
    <section>
      <h2 className="titulo-secao mb-3">Escolha a matéria</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {res.dados.map((d) => (
          <li key={d.id}>
            <Link
              href={`/marcar?disciplina=${d.id}`}
              className="cartao flex items-center gap-3 px-4 py-3.5 font-semibold transition-colors hover:border-tutor-azul/50 hover:bg-tutor-lilas-fundo/40"
            >
              <span
                className="size-2.5 shrink-0 rounded-full bg-tutor-azul"
                aria-hidden
              />
              {d.nome}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

// Passo 2: tema sugerido pelo cronograma da turma (ou tema livre).
async function PassoTema({
  turmaId,
  disciplinaId,
}: {
  turmaId: string | null;
  disciplinaId: string;
}) {
  const voltar = (
    <Link
      href="/marcar"
      className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      ← trocar matéria
    </Link>
  );

  let sugestoes: { id: string; data: string; topico: string }[] = [];
  let erroCronograma: string | null = null;
  if (turmaId) {
    const res = await listarTemasCronograma(turmaId, disciplinaId);
    if (res.ok) sugestoes = res.dados;
    else erroCronograma = res.erro;
  }

  return (
    <section className="flex flex-col gap-4">
      {voltar}
      <div>
        <h2 className="titulo-secao mb-3">
          Escolha o tema — sugestões do que a turma viu (ou vai ver)
        </h2>
        {!turmaId ? (
          <Vazio titulo="Aluno sem turma">
            Sem turma não há cronograma; escreva o tema abaixo.
          </Vazio>
        ) : erroCronograma ? (
          <Erro
            titulo="Cronograma indisponível"
            detalhe={erroCronograma}
          />
        ) : sugestoes.length === 0 ? (
          <Vazio titulo="Nada no cronograma recente">
            Escreva o tema abaixo.
          </Vazio>
        ) : (
          <ul className="flex flex-col gap-2">
            {sugestoes.map((s) => (
              <li key={s.id}>
                <Link
                  href={`/marcar?disciplina=${disciplinaId}&tema=${encodeURIComponent(s.topico)}`}
                  className="cartao flex items-baseline gap-3 px-4 py-3 transition-colors hover:border-tutor-azul/50 hover:bg-tutor-lilas-fundo/40"
                >
                  <span className="selo shrink-0 bg-tutor-lilas-fundo text-tutor-azul-forte">
                    {s.data}
                  </span>
                  <span className="font-medium">{s.topico}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form
        action="/marcar"
        method="get"
        className="cartao flex flex-col gap-2 p-4"
      >
        <input type="hidden" name="disciplina" value={disciplinaId} />
        <label
          htmlFor="tema"
          className="text-sm font-semibold text-muted-foreground"
        >
          Ou escreva outro tema
        </label>
        <div className="flex gap-2">
          <input
            id="tema"
            name="tema"
            required
            placeholder="ex.: equações do 2º grau"
            className="campo flex-1"
          />
          <Button type="submit">Usar este tema</Button>
        </div>
      </form>
    </section>
  );
}

// Passo 3: horário. O POST vai direto para a rota /api/agendar.
function PassoHorario({
  disciplinaId,
  tema,
}: {
  disciplinaId: string;
  tema: string;
}) {
  return (
    <section className="flex flex-col gap-4">
      <Link
        href={`/marcar?disciplina=${disciplinaId}`}
        className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        ← trocar tema
      </Link>
      <div className="rounded-2xl border border-tutor-teal-forte/30 bg-tutor-teal-fundo p-4">
        <p className="text-xs font-bold tracking-wider text-tutor-teal-forte uppercase">
          Tema escolhido
        </p>
        <p className="mt-0.5 font-semibold">{tema}</p>
      </div>
      <form
        action="/api/agendar"
        method="post"
        className="cartao flex flex-col gap-3 p-4"
      >
        <input type="hidden" name="disciplina_id" value={disciplinaId} />
        <input type="hidden" name="tema" value={tema} />
        <label
          htmlFor="horario"
          className="text-sm font-semibold text-muted-foreground"
        >
          Escolha dia e horário (30 min)
        </label>
        <input
          id="horario"
          name="horario"
          type="datetime-local"
          required
          className="campo"
        />
        <Button type="submit" size="lg" className="self-start">
          Confirmar aula
        </Button>
      </form>
    </section>
  );
}
