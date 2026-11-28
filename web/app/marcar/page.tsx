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

  return (
    <>
      <Nav alunoNome={aluno.nome} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
        <h1 className="text-2xl font-semibold tracking-tight">Marcar aula</h1>

        {codigoErro ? (
          <Erro titulo={ERROS[codigoErro] ?? "Não foi possível agendar."} />
        ) : null}
        {texto(sp.ok) ? (
          <div className="rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-sm text-green-700 dark:text-green-300">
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
      <h2 className="mb-2 text-sm font-medium text-muted-foreground">
        1. Escolha a matéria
      </h2>
      <ul className="flex flex-col gap-2">
        {res.dados.map((d) => (
          <li key={d.id}>
            <Button asChild variant="outline" className="w-full justify-start">
              <Link href={`/marcar?disciplina=${d.id}`}>{d.nome}</Link>
            </Button>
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
    <Link href="/marcar" className="text-sm text-muted-foreground underline">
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
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          2. Escolha o tema — sugestões do que a turma viu (ou vai ver)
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
                <Button
                  asChild
                  variant="outline"
                  className="h-auto w-full justify-start px-4 py-2 text-left"
                >
                  <Link
                    href={`/marcar?disciplina=${disciplinaId}&tema=${encodeURIComponent(s.topico)}`}
                  >
                    <span className="mr-2 text-xs text-muted-foreground">
                      {s.data}
                    </span>
                    {s.topico}
                  </Link>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <form
        action="/marcar"
        method="get"
        className="flex flex-col gap-2 rounded-xl border border-border p-4"
      >
        <input type="hidden" name="disciplina" value={disciplinaId} />
        <label
          htmlFor="tema"
          className="text-sm font-medium text-muted-foreground"
        >
          Ou escreva outro tema
        </label>
        <div className="flex gap-2">
          <input
            id="tema"
            name="tema"
            required
            placeholder="ex.: equações do 2º grau"
            className="h-9 flex-1 rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        className="text-sm text-muted-foreground underline"
      >
        ← trocar tema
      </Link>
      <div className="rounded-xl border border-border p-4">
        <p className="text-sm text-muted-foreground">Tema escolhido</p>
        <p className="font-medium">{tema}</p>
      </div>
      <form
        action="/api/agendar"
        method="post"
        className="flex flex-col gap-3 rounded-xl border border-border p-4"
      >
        <input type="hidden" name="disciplina_id" value={disciplinaId} />
        <input type="hidden" name="tema" value={tema} />
        <label
          htmlFor="horario"
          className="text-sm font-medium text-muted-foreground"
        >
          3. Escolha dia e horário (30 min)
        </label>
        <input
          id="horario"
          name="horario"
          type="datetime-local"
          required
          className="h-9 rounded-lg border border-border bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        <Button type="submit" size="lg">
          Confirmar aula
        </Button>
      </form>
    </section>
  );
}
