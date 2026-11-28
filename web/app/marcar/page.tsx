import Link from "next/link";
import {
  ArrowLeft,
  CalendarCheck,
  Check,
  ChevronRight,
  CircleCheck,
  Clock,
  Sparkles,
} from "lucide-react";
import { IconeMateria } from "@/src/components/aula-item";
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
import { formatarDataCurta } from "@/src/lib/tipos";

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
  limite: "Você já marcou muitas aulas hoje. Tente de novo amanhã.",
  muitas_aulas: "Você já tem 4 aulas marcadas. Cancele uma em Minhas aulas para marcar outra.",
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
  const disciplinaId = texto(sp.disciplina);
  const tema = texto(sp.tema);
  const codigoErro = texto(sp.erro);
  const passo = !disciplinaId ? 1 : !tema ? 2 : 3;

  return (
    <>
      <Nav alunoNome={aluno.nome} />
      <main
        id="conteudo"
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8"
      >
        <header className="surgir">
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
          <div
            className="flex items-center gap-2 rounded-2xl border border-tutor-teal-forte/30 bg-tutor-teal-fundo p-4 text-sm font-medium text-tutor-teal-forte"
            role="status"
          >
            <CircleCheck className="size-5 shrink-0" aria-hidden />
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
    <ol
      className="grid grid-cols-3 gap-2"
      aria-label={`Passo ${atual} de 3`}
    >
      {etapas.map((e, i) => {
        const n = i + 1;
        const ativo = n === atual;
        const feito = n < atual;
        return (
          <li
            key={e}
            className="flex flex-col gap-1.5"
            aria-current={ativo ? "step" : undefined}
          >
            <span
              className={`h-1.5 rounded-full transition-colors ${
                ativo ? "bg-primary" : feito ? "bg-tutor-teal" : "bg-border"
              }`}
              aria-hidden
            />
            <span
              className={`flex items-center gap-1.5 text-xs font-bold ${
                ativo
                  ? "text-tutor-azul-forte"
                  : feito
                    ? "text-tutor-teal-forte"
                    : "text-muted-foreground"
              }`}
            >
              {feito ? (
                <Check className="size-3.5" aria-hidden />
              ) : (
                <span aria-hidden>{n}.</span>
              )}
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
      <ul className="grid gap-3 sm:grid-cols-3">
        {res.dados.map((d) => (
          <li key={d.id}>
            <Link
              href={`/marcar?disciplina=${d.id}`}
              className="cartao cartao-clicavel group flex items-center gap-3 p-4 font-bold sm:flex-col sm:items-start sm:gap-4 sm:p-5"
            >
              <IconeMateria nome={d.nome} tamanho="lg" />
              <span className="flex-1 text-lg">{d.nome}</span>
              <ChevronRight
                className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5 sm:hidden"
                aria-hidden
              />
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
          Sugestões do cronograma da sua turma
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
                  className="cartao cartao-clicavel group flex items-center gap-3 px-4 py-3.5"
                >
                  <span className="selo shrink-0 bg-tutor-lilas-fundo text-tutor-azul-forte">
                    {formatarDataCurta(s.data)}
                  </span>
                  <span className="flex-1 font-semibold">{s.topico}</span>
                  <ChevronRight
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    aria-hidden
                  />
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
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="tema"
            name="tema"
            required
            placeholder="ex.: equações do 2º grau"
            className="campo h-11 flex-1"
          />
          <Button type="submit" size="lg">
            Usar este tema
          </Button>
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
        className="inline-flex items-center gap-1 self-start rounded-full text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Trocar tema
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
        <fieldset className="flex flex-col gap-1.5">
          <legend className="text-sm font-semibold text-muted-foreground">
            Escolha dia e horário
          </legend>
          <div className="flex gap-2">
            <label htmlFor="dia" className="sr-only">
              Dia (dd/mm/aaaa)
            </label>
            <input
              id="dia"
              name="dia"
              type="text"
              inputMode="numeric"
              placeholder="dd/mm/aaaa"
              pattern="\d{2}/\d{2}/\d{4}"
              title="Dia no formato dd/mm/aaaa"
              required
              className="campo h-11 w-36 text-base"
            />
            <label htmlFor="hora" className="sr-only">
              Horário (hh:mm, 24h)
            </label>
            <input
              id="hora"
              name="hora"
              type="text"
              inputMode="numeric"
              placeholder="hh:mm"
              pattern="([01]\d|2[0-3]):[0-5]\d"
              title="Horário no formato hh:mm (24h)"
              required
              className="campo h-11 w-24 text-base"
            />
          </div>
        </fieldset>
        <ul className="flex flex-col gap-1.5 text-sm text-muted-foreground">
          <li className="flex items-center gap-2">
            <Clock className="size-4 text-tutor-azul" aria-hidden /> A aula
            dura 30 minutos, por voz, no Google Meet.
          </li>
          <li className="flex items-center gap-2">
            <Sparkles className="size-4 text-tutor-teal-forte" aria-hidden /> O
            tutor prepara o plano com o material da sua escola.
          </li>
        </ul>
        <Button type="submit" size="lg" className="w-full sm:w-auto sm:self-start">
          <CalendarCheck aria-hidden /> Confirmar aula
        </Button>
      </form>
    </section>
  );
}
