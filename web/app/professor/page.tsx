import Link from "next/link";
import { ArrowLeft, BookOpenCheck, ChartColumnBig, Check, ChevronRight, CircleCheck, LogOut, School } from "lucide-react";
import { Suspense } from "react";
import { IconeMateria } from "@/src/components/aula-item";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { BannerDemo } from "@/src/components/nav";
import { Button } from "@/src/components/ui/button";
import { exigirProfessorId } from "@/src/lib/sessao-professor";
import { formatarDataCurta } from "@/src/lib/tipos";
import { MARCA_PORTAL, SEPARADOR_RESUMO, buscarProfessor, dataBr, listarRegistros, listarTurmas, type Professor } from "./dados";
import { sairProfessor } from "./entrar/acoes";

// Portal do professor. T41: o professor entra com a própria conta (/professor/entrar,
// cookie assinado) e só vê as turmas da escola dele. Fluxo: turma → (registrar | painel);
// o registro vai direto para a disciplina do professor, que aparece fixa. Cada passo é
// uma navegação com ?param= (sem JS no navegador). O envio é um POST de formulário para
// /api/professor/cronograma, que confere a sessão e grava em `cronograma_itens`.

const ERROS: Record<string, string> = {
  turma: "Essa turma não é da sua escola. Escolha de novo.",
  topico: "Escreva o assunto da aula (de 2 a 120 caracteres).",
  resumo: "O resumo passou de 500 caracteres.",
  data: "Data inválida: use dd/mm/aaaa, dos últimos 60 dias ou dos próximos 30.",
  banco: "Não foi possível falar com o banco. Tente de novo.",
  dados: "Faltaram dados. Refaça o passo a passo.",
  sessao: "Sua sessão expirou. Entre de novo.",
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
  const professorId = await exigirProfessorId();
  const profRes = await buscarProfessor(professorId);

  if (!profRes.ok || !profRes.dados) {
    return (
      <main id="conteudo" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-6 sm:px-6">
        {!profRes.ok ? (
          <Erro titulo="Banco indisponível" detalhe={profRes.erro} />
        ) : (
          <Vazio titulo="Professor não encontrado">
            <form action={sairProfessor} className="mt-3">
              <Button type="submit" variant="outline" size="sm">
                Entrar com outro professor
              </Button>
            </form>
          </Vazio>
        )}
      </main>
    );
  }
  const professor = profRes.dados;

  const turmaId = texto(sp.turma);
  const codigoErro = texto(sp.erro);
  const okParam = texto(sp.ok);
  // Com a turma escolhida e sem `registrar`, a página oferece as duas ações (T38).
  const registrando = Boolean(texto(sp.registrar) || codigoErro || okParam);

  const turmasRes = await listarTurmas(professor.escola_id);
  const turma = turmasRes.ok ? turmasRes.dados.find((t) => t.id === turmaId) : undefined;

  return (
    <main id="conteudo" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8">
      <Cabecalho professor={professor} />

      {!turma || registrando ? <Passos atual={!turma ? 1 : 2} /> : null}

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
      ) : !turma ? (
        <PassoTurma turmas={turmasRes.dados} />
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
          {!registrando ? <Acoes turmaId={turma.id} /> : <PassoAssunto turmaId={turma.id} professor={professor} />}
          <UltimosRegistros turmaId={turma.id} disciplinaId={professor.disciplina_id} />
        </>
      )}
    </main>
  );
}

function Cabecalho({ professor }: { professor: Professor }) {
  return (
    <header className="surgir flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <Link
          href="/professor"
          className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden /> Início
        </Link>
        <form action={sairProfessor}>
          <Button type="submit" variant="ghost" size="sm" className="text-muted-foreground">
            <LogOut aria-hidden /> Sair
          </Button>
        </form>
      </div>
      <div>
        <p className="selo mb-2 inline-flex bg-tutor-lilas-fundo text-tutor-azul-forte">Portal do professor</p>
        <h1 className="text-3xl font-bold tracking-tight">Olá, {professor.nome}</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <IconeMateria nome={professor.disciplina} />
          <span className="font-bold">{professor.disciplina}</span>
          <span className="text-muted-foreground">· {professor.escola}</span>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          O que você registra aqui o tutor usa para revisar com seus alunos na próxima aula de reforço.
        </p>
      </div>
    </header>
  );
}

// Depois da turma, duas ações lado a lado (T38).
function Acoes({ turmaId }: { turmaId: string }) {
  const acoes = [
    {
      href: `/professor?turma=${turmaId}&registrar=1`,
      icone: <BookOpenCheck className="size-7 text-tutor-teal-forte" aria-hidden />,
      titulo: "Registrar assunto de hoje",
      texto: "Conte o que ensinou: o tutor revisa isso na próxima aula dos alunos.",
    },
    {
      href: `/professor/painel?turma=${turmaId}`,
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
  const etapas = ["Turma", "Assunto"];
  return (
    <ol className="grid grid-cols-2 gap-2" aria-label={`Passo ${atual} de 2`}>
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
  if (turmas.length === 0) return <Vazio titulo="Nenhuma turma na sua escola">A escola ainda não cadastrou turmas.</Vazio>;
  return (
    <section>
      <h2 className="titulo-secao mb-3">Escolha a turma</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {turmas.map((t) => (
          <li key={t.id}>
            {/* A seleção abre a turma em uma nova requisição de página, sem depender do stream da navegação cliente. */}
            <a href={`/professor?turma=${t.id}`} className="cartao cartao-clicavel group flex items-center gap-3 p-4">
              <School className="size-6 shrink-0 text-tutor-azul" aria-hidden />
              <span className="flex flex-1 flex-col">
                <span className="text-lg font-bold">{t.serie}</span>
                <span className="text-sm text-muted-foreground">
                  {t.escola} · {t.turno}
                </span>
              </span>
              <ChevronRight className="size-5 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// A disciplina é a do professor: aparece fixa, e o servidor ignora qualquer outra enviada.
function PassoAssunto({ turmaId, professor }: { turmaId: string; professor: Professor }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="selo inline-flex items-center gap-1.5 bg-tutor-lilas-fundo text-tutor-azul-forte">
          <IconeMateria nome={professor.disciplina} /> {professor.disciplina}
        </span>
        <span className="text-muted-foreground">sua disciplina</span>
      </div>
      <form action="/api/professor/cronograma" method="post" className="cartao flex flex-col gap-4 p-4 sm:p-5">
        <input type="hidden" name="turma_id" value={turmaId} />
        <div className="flex flex-col gap-1.5">
          <label htmlFor="topico" className="text-sm font-semibold text-muted-foreground">
            Assunto da aula
          </label>
          <input id="topico" name="topico" required minLength={2} maxLength={120} placeholder="ex.: Meiose I" className="campo h-11" />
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
        <div className="flex flex-col gap-1.5 sm:max-w-xs">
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
        <Button type="submit" size="lg" className="w-full sm:w-auto sm:self-start">
          <BookOpenCheck aria-hidden /> Registrar assunto
        </Button>
      </form>
    </section>
  );
}

async function UltimosRegistros({ turmaId, disciplinaId }: { turmaId: string; disciplinaId: string }) {
  const res = await listarRegistros(turmaId, disciplinaId);
  return (
    <section>
      <h2 className="titulo-secao mb-3">Últimos registros da turma na sua disciplina</h2>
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
                    {r.professor?.replace(` ${MARCA_PORTAL}`, "")}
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
