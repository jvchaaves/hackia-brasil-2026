import Link from "next/link";
import { ArrowLeft, BookOpenCheck, ChartColumnBig, Check, ChevronRight, CircleCheck, KeyRound, School } from "lucide-react";
import { Suspense } from "react";
import { IconeMateria } from "@/src/components/aula-item";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { BannerDemo } from "@/src/components/nav";
import { Button } from "@/src/components/ui/button";
import { listarDisciplinas } from "@/src/lib/dados";
import { demoSemBanco } from "@/src/lib/demo";
import { formatarDataCurta } from "@/src/lib/tipos";
import { codigoTurma, codigoValido, queryTurma } from "./codigo";
import { MARCA_PORTAL, SEPARADOR_RESUMO, dataBr, listarRegistros, listarTurmas } from "./dados";

// Portal do professor (T36): turma → disciplina → assunto de hoje. Cada passo é uma
// navegação com ?param= (sem JS no navegador), como em /marcar. O envio é um POST de
// formulário para /api/professor/cronograma, que grava em `cronograma_itens`.
// T39: depois da turma, tudo exige o código da turma (`&c=`, ver ./codigo.ts), que a
// coordenação manda ao professor junto com o link.

const ERROS: Record<string, string> = {
  turma: "Turma inválida. Escolha de novo.",
  disciplina: "Disciplina inválida. Escolha de novo.",
  topico: "Escreva o assunto da aula (de 2 a 120 caracteres).",
  resumo: "O resumo passou de 500 caracteres.",
  professor: "O nome passou de 80 caracteres.",
  data: "Data inválida: use uma data dos últimos 60 dias ou dos próximos 30.",
  banco: "Não foi possível falar com o banco. Tente de novo.",
  dados: "Faltaram dados. Refaça o passo a passo.",
  codigo: "Link sem o código da turma. Peça o link de novo à coordenação.",
  limite: "Limite de registros de hoje atingido. Tente amanhã.",
};

type Params = Promise<Record<string, string | string[] | undefined>>;

const texto = (p: string | string[] | undefined) => (typeof p === "string" && p.length > 0 ? p : undefined);

export default function ProfessorPage({ searchParams }: { searchParams: Params }) {
  return (
    <>
      <BannerDemo />
      <Suspense fallback={<Carregando />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const turmaId = texto(sp.turma);
  const disciplinaId = texto(sp.disciplina);
  const codigoErro = texto(sp.erro);
  const okParam = texto(sp.ok);
  // T38: com a turma escolhida e sem `registrar`, a página oferece as duas ações.
  const registrando = Boolean(texto(sp.registrar) || disciplinaId || codigoErro);
  const passo = !turmaId ? 1 : !disciplinaId ? 2 : 3;

  const turmasRes = await listarTurmas();
  const turma = turmasRes.ok ? turmasRes.dados.find((t) => t.id === turmaId) : undefined;
  const codigo = texto(sp.c) ?? "";
  const liberado = turma ? codigoValido(turma.id, codigo) : false;

  return (
    <main id="conteudo" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href="/entrar"
        className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Voltar
      </Link>
      <header className="surgir">
        <p className="selo mb-2 inline-flex bg-tutor-lilas-fundo text-tutor-azul-forte">Portal do professor</p>
        <h1 className="text-3xl font-bold tracking-tight">O que você ensinou hoje?</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          O tutor usa isso para revisar com seus alunos na próxima aula de reforço.
        </p>
      </header>

      {!turmaId || registrando ? <Passos atual={passo} /> : null}

      {codigoErro ? <Erro titulo={ERROS[codigoErro] ?? "Não foi possível registrar."} /> : null}
      {okParam ? (
        <div
          className="flex items-start gap-2 rounded-2xl border border-tutor-teal-forte/30 bg-tutor-teal-fundo p-4 text-sm font-medium text-tutor-teal-forte"
          role="status"
        >
          <CircleCheck className="size-5 shrink-0" aria-hidden />
          <span>
            Assunto registrado: o tutor vai usar na próxima aula da turma.
            {okParam === "demo" ? " (Modo demo: fica só na memória do servidor.)" : null}
          </span>
        </div>
      ) : null}

      {!turmasRes.ok ? (
        <Erro titulo="Não foi possível listar as turmas" detalhe={turmasRes.erro} />
      ) : !turmaId || !turma ? (
        <PassoTurma turmas={turmasRes.dados} />
      ) : !liberado ? (
        <SemCodigo turmaId={turma.id} />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="selo bg-tutor-teal-fundo text-tutor-teal-forte">
              <School className="mr-1 inline size-3.5" aria-hidden />
              {turma.escola} · {turma.serie} · {turma.turno}
            </span>
            <Link href="/professor" className="font-medium text-muted-foreground hover:text-foreground">
              trocar turma
            </Link>
          </div>
          {!registrando ? (
            <Acoes turmaId={turma.id} codigo={codigo} />
          ) : !disciplinaId ? (
            <PassoDisciplina turmaId={turma.id} codigo={codigo} />
          ) : (
            <PassoAssunto turmaId={turma.id} codigo={codigo} disciplinaId={disciplinaId} />
          )}
          <UltimosRegistros turmaId={turma.id} disciplinaId={disciplinaId} />
        </>
      )}
    </main>
  );
}

// T39: turma escolhida sem código válido. Na demo mostra o link pronto para não travar.
function SemCodigo({ turmaId }: { turmaId: string }) {
  const codigo = demoSemBanco() ? codigoTurma(turmaId) : null;
  return (
    <section className="cartao flex flex-col gap-3 p-5">
      <KeyRound className="size-7 text-tutor-azul" aria-hidden />
      <h2 className="text-lg font-bold">Peça o link da turma à coordenação</h2>
      <p className="text-sm text-muted-foreground">
        Para registrar assuntos e ver o painel, use o link com o código da turma que a coordenação da escola envia
        para cada professor.
      </p>
      {codigo ? (
        <p className="rounded-xl bg-tutor-creme/60 p-3 text-sm">
          Modo demo:{" "}
          <Link href={`/professor?${queryTurma(turmaId, codigo)}`} className="font-semibold underline">
            entrar com o código da turma ({codigo})
          </Link>
        </p>
      ) : null}
      <Link href="/professor" className="self-start text-sm font-medium text-muted-foreground hover:text-foreground">
        ← escolher outra turma
      </Link>
    </section>
  );
}

// T38: depois da turma, duas ações lado a lado.
function Acoes({ turmaId, codigo }: { turmaId: string; codigo: string }) {
  const acoes = [
    {
      href: `/professor?${queryTurma(turmaId, codigo)}&registrar=1`,
      icone: <BookOpenCheck className="size-7 text-tutor-teal-forte" aria-hidden />,
      titulo: "Registrar assunto de hoje",
      texto: "Conte o que ensinou: o tutor revisa isso na próxima aula dos alunos.",
    },
    {
      href: `/professor/painel?${queryTurma(turmaId, codigo)}`,
      icone: <ChartColumnBig className="size-7 text-tutor-azul" aria-hidden />,
      titulo: "Painel da turma",
      texto: "Veja o que os alunos estão perguntando ao tutor e onde travaram.",
    },
  ];
  return (
    <section>
      <h2 className="titulo-secao mb-3">O que você quer fazer?</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {acoes.map((a) => (
          <li key={a.href}>
            <Link href={a.href} className="cartao cartao-clicavel group flex h-full flex-col gap-3 p-5">
              {a.icone}
              <span className="flex items-center gap-1 text-lg font-bold">
                {a.titulo}
                <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
              </span>
              <span className="text-sm text-muted-foreground">{a.texto}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Passos({ atual }: { atual: number }) {
  const etapas = ["Turma", "Disciplina", "Assunto"];
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label={`Passo ${atual} de 3`}>
      {etapas.map((e, i) => {
        const n = i + 1;
        const ativo = n === atual;
        const feito = n < atual;
        return (
          <li key={e} className="flex flex-col gap-1.5" aria-current={ativo ? "step" : undefined}>
            <span
              className={`h-1.5 rounded-full transition-colors ${ativo ? "bg-primary" : feito ? "bg-tutor-teal" : "bg-border"}`}
              aria-hidden
            />
            <span
              className={`flex items-center gap-1.5 text-xs font-bold ${
                ativo ? "text-tutor-azul-forte" : feito ? "text-tutor-teal-forte" : "text-muted-foreground"
              }`}
            >
              {feito ? <Check className="size-3.5" aria-hidden /> : <span aria-hidden>{n}.</span>}
              {e}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function PassoTurma({ turmas }: { turmas: { id: string; serie: string; turno: string; escola: string }[] }) {
  if (turmas.length === 0) return <Vazio titulo="Nenhuma turma cadastrada">O seed da demo ainda não rodou.</Vazio>;
  return (
    <section>
      <h2 className="titulo-secao mb-3">Escolha a turma</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {turmas.map((t) => (
          <li key={t.id}>
            <Link
              href={`/professor?turma=${t.id}`}
              className="cartao cartao-clicavel group flex items-center gap-3 p-4"
            >
              <School className="size-6 shrink-0 text-tutor-azul" aria-hidden />
              <span className="flex flex-1 flex-col">
                <span className="text-lg font-bold">{t.serie}</span>
                <span className="text-sm text-muted-foreground">
                  {t.escola} · {t.turno}
                </span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function PassoDisciplina({ turmaId, codigo }: { turmaId: string; codigo: string }) {
  const res = await listarDisciplinas();
  if (!res.ok) return <Erro titulo="Não foi possível listar as disciplinas" detalhe={res.erro} />;
  if (res.dados.length === 0) return <Vazio titulo="Nenhuma disciplina cadastrada">O seed da demo ainda não rodou.</Vazio>;
  return (
    <section>
      <h2 className="titulo-secao mb-3">Escolha a disciplina</h2>
      <ul className="grid gap-3 sm:grid-cols-3">
        {res.dados.map((d) => (
          <li key={d.id}>
            <Link
              href={`/professor?${queryTurma(turmaId, codigo)}&disciplina=${d.id}`}
              className="cartao cartao-clicavel group flex items-center gap-3 p-4 font-bold sm:flex-col sm:items-start sm:gap-4 sm:p-5"
            >
              <IconeMateria nome={d.nome} tamanho="lg" />
              <span className="flex-1 text-lg">{d.nome}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function PassoAssunto({ turmaId, codigo, disciplinaId }: { turmaId: string; codigo: string; disciplinaId: string }) {
  const res = await listarDisciplinas();
  const disciplina = res.ok ? res.dados.find((d) => d.id === disciplinaId) : undefined;
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {disciplina ? <IconeMateria nome={disciplina.nome} /> : null}
        <span className="font-bold">{disciplina?.nome ?? "Disciplina"}</span>
        <Link href={`/professor?${queryTurma(turmaId, codigo)}&registrar=1`} className="font-medium text-muted-foreground hover:text-foreground">
          trocar disciplina
        </Link>
      </div>
      <form action="/api/professor/cronograma" method="post" className="cartao flex flex-col gap-4 p-4 sm:p-5">
        <input type="hidden" name="turma_id" value={turmaId} />
        <input type="hidden" name="codigo" value={codigo} />
        <input type="hidden" name="disciplina_id" value={disciplinaId} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="topico" className="text-sm font-semibold text-muted-foreground">
            Assunto da aula
          </label>
          <input
            id="topico"
            name="topico"
            required
            minLength={2}
            maxLength={120}
            placeholder="ex.: Meiose I"
            className="campo h-11"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="resumo" className="text-sm font-semibold text-muted-foreground">
            O que você mostrou (opcional)
          </label>
          <textarea
            id="resumo"
            name="resumo"
            rows={3}
            maxLength={500}
            placeholder="ex.: mostrei o desenho da célula na meiose I e o crossing-over no quadro"
            className="campo min-h-24 py-2"
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <label htmlFor="data" className="text-sm font-semibold text-muted-foreground">
              Data da aula
            </label>
            <input
              id="data"
              name="data"
              inputMode="numeric"
              pattern="\d{2}/\d{2}/\d{4}"
              title="Use dd/mm/aaaa, por exemplo 28/11/2026"
              placeholder="dd/mm/aaaa"
              defaultValue={dataBr()}
              required
              className="campo h-11"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="professor" className="text-sm font-semibold text-muted-foreground">
              Seu nome (opcional)
            </label>
            <input id="professor" name="professor" maxLength={80} placeholder="ex.: Prof. Rita" className="campo h-11" />
          </div>
        </div>
        <Button type="submit" size="lg" className="w-full sm:w-auto sm:self-start">
          <BookOpenCheck aria-hidden /> Registrar assunto
        </Button>
      </form>
    </section>
  );
}

async function UltimosRegistros({ turmaId, disciplinaId }: { turmaId: string; disciplinaId?: string }) {
  const res = await listarRegistros(turmaId, disciplinaId);
  return (
    <section>
      <h2 className="titulo-secao mb-3">Últimos registros da turma</h2>
      {!res.ok ? (
        <Erro titulo="Cronograma indisponível" detalhe={res.erro} />
      ) : res.dados.length === 0 ? (
        <Vazio titulo="Nada registrado ainda">O primeiro assunto que você registrar aparece aqui.</Vazio>
      ) : (
        <ul className="flex flex-col gap-2">
          {res.dados.map((r) => {
            const [titulo, ...resto] = r.topico.split(SEPARADOR_RESUMO);
            const doPortal = (r.professor ?? "").includes(MARCA_PORTAL);
            return (
              <li key={r.id} className="cartao flex items-start gap-3 px-4 py-3">
                <span className="selo shrink-0 bg-tutor-lilas-fundo text-tutor-azul-forte">{formatarDataCurta(r.data)}</span>
                <span className="flex flex-1 flex-col">
                  <span className="font-semibold">{titulo}</span>
                  {resto.length ? <span className="text-sm text-muted-foreground">{resto.join(SEPARADOR_RESUMO)}</span> : null}
                  <span className="text-xs text-muted-foreground">
                    {[!disciplinaId ? r.disciplina : null, r.professor?.replace(` ${MARCA_PORTAL}`, "")].filter(Boolean).join(" · ")}
                    {doPortal ? " · pelo portal" : null}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
