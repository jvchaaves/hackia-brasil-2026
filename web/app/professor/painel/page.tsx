import Link from "next/link";
import { ArrowLeft, Flame, GraduationCap, Link2, School, Target, UserRound } from "lucide-react";
import { Suspense } from "react";
import { IconeMateria, quandoRelativo } from "@/src/components/aula-item";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { BannerDemo } from "@/src/components/nav";
import { listarDisciplinas } from "@/src/lib/dados";
import { corEstado, formatarDataHora, rotuloEstado } from "@/src/lib/tipos";
import { exigirProfessorId } from "@/src/lib/sessao-professor";
import { buscarProfessor, listarTurmas } from "../dados";
import { carregarPainel, type CartaoAluno, type Cruzamento, type TopicoQuente } from "./dados";

// Painel da turma (T38): o que os alunos estão fazendo com o tutor, visto pelo professor.
// Server component, navegação por ?turma= (sem JS no navegador). T41: exige a sessão do
// professor (o painel mostra nomes, dúvidas e acertos de menores), só abre turmas da escola
// dele e, por padrão, mostra só a disciplina dele (`&todas=1` mostra todas).

type Params = Promise<Record<string, string | string[] | undefined>>;

// Os rótulos de src/lib/tipos.ts falam com o aluno ("Você faltou"); aqui quem lê é o professor.
const ROTULO_PROFESSOR: Record<string, string> = {
  ausente: "Faltou",
  aguardando_aluno: "Aguardando o aluno",
};
const estadoProfessor = (e: string) => ROTULO_PROFESSOR[e] ?? rotuloEstado(e);

const dataCurta = (iso: string) => {
  const [a, m, d] = iso.slice(0, 10).split("-");
  return a && m && d ? `${d}/${m}` : iso;
};

export default function PainelPage({ searchParams }: { searchParams: Params }) {
  return (
    <>
      <BannerDemo />
      <Suspense fallback={<Carregando texto="Montando o painel da turma…" />}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const turmaId = typeof sp.turma === "string" ? sp.turma : "";

  const profRes = await buscarProfessor(await exigirProfessorId());
  if (!profRes.ok || !profRes.dados) {
    return (
      <Moldura voltar="/professor">
        {!profRes.ok ? (
          <Erro titulo="Banco indisponível" detalhe={profRes.erro} />
        ) : (
          <Vazio titulo="Professor não encontrado">
            <Link href="/professor/entrar" className="underline">
              Entrar de novo
            </Link>
          </Vazio>
        )}
      </Moldura>
    );
  }
  const professor = profRes.dados;

  const turmasRes = await listarTurmas(professor.escola_id);
  if (!turmasRes.ok) {
    return (
      <Moldura voltar="/professor">
        <Erro titulo="Não foi possível listar as turmas" detalhe={turmasRes.erro} />
      </Moldura>
    );
  }
  const turma = turmasRes.dados.find((t) => t.id === turmaId);
  if (!turma) {
    return (
      <Moldura voltar="/professor">
        <Vazio titulo="Escolha uma turma da sua escola">
          <Link href="/professor" className="underline">
            Voltar e escolher a turma
          </Link>
        </Vazio>
      </Moldura>
    );
  }

  const todas = sp.todas === "1";
  const q = `turma=${turma.id}`;

  const [painelRes, discRes] = await Promise.all([
    carregarPainel(turma.id, todas ? undefined : professor.disciplina_id),
    listarDisciplinas(),
  ]);
  const nomeDisciplina = new Map((discRes.ok ? discRes.dados : []).map((d) => [d.id, d.nome]));

  return (
    <Moldura voltar={`/professor?${q}`}>
      <header className="surgir">
        <p className="selo mb-2 inline-flex bg-tutor-lilas-fundo text-tutor-azul-forte">Painel da turma</p>
        <h1 className="text-3xl font-bold tracking-tight">O que seus alunos estão perguntando ao tutor</h1>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="selo bg-tutor-teal-fundo text-tutor-teal-forte">
            <School className="mr-1 inline size-3.5" aria-hidden />
            {turma.escola} · {turma.serie} · {turma.turno}
          </span>
          <Link href={`/professor?${q}&registrar=1`} className="font-medium text-muted-foreground hover:text-foreground">
            registrar assunto de hoje
          </Link>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Filtro por disciplina">
          <Link
            href={`/professor/painel?${q}`}
            aria-current={!todas ? "page" : undefined}
            className={`selo inline-flex items-center gap-1.5 ${!todas ? "bg-tutor-lilas-fundo text-tutor-azul-forte" : "bg-muted text-muted-foreground"}`}
          >
            <IconeMateria nome={professor.disciplina} /> Só {professor.disciplina}
          </Link>
          <Link
            href={`/professor/painel?${q}&todas=1`}
            aria-current={todas ? "page" : undefined}
            className={`selo ${todas ? "bg-tutor-lilas-fundo text-tutor-azul-forte" : "bg-muted text-muted-foreground"}`}
          >
            Todas as disciplinas
          </Link>
        </div>
      </header>

      {!painelRes.ok ? (
        <Erro titulo="Não foi possível montar o painel" detalhe={painelRes.erro} />
      ) : (
        <>
          <Cruzamentos itens={painelRes.dados.cruzamentos} nomeDisciplina={nomeDisciplina} q={q} professor={professor} todas={todas} />
          <TopicosQuentes itens={painelRes.dados.topicosQuentes} />
          <Alunos alunos={painelRes.dados.alunos} nomeDisciplina={nomeDisciplina} />
        </>
      )}
    </Moldura>
  );
}

function Moldura({ voltar, children }: { voltar: string; children: React.ReactNode }) {
  return (
    <main id="conteudo" className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-4 py-6 sm:px-6 sm:py-8">
      <Link
        href={voltar}
        className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden /> Voltar
      </Link>
      {children}
    </main>
  );
}

// O insight principal: o que o professor ensinou × quem travou nisso com o tutor.
function Cruzamentos({
  itens,
  nomeDisciplina,
  q,
  professor,
  todas,
}: {
  itens: Cruzamento[];
  nomeDisciplina: Map<string, string>;
  q: string;
  professor: { nome: string; disciplina_id: string };
  todas: boolean;
}) {
  // "Você" só para o que o professor logado registrou; assunto de colega leva o nome de quem registrou.
  const quemEnsinou = (c: Cruzamento) => {
    if (c.professor ? c.professor === professor.nome : c.disciplina_id === professor.disciplina_id) return "Você ensinou";
    return c.professor && c.professor !== "Professor" ? `${c.professor} ensinou` : "Outro professor ensinou";
  };
  return (
    <section>
      <h2 className="titulo-secao mb-3 flex items-center gap-2">
        <Link2 className="size-5 text-tutor-azul" aria-hidden /> {todas ? "O que a escola ensinou" : "O que você ensinou"} × o que travou
      </h2>
      {itens.length === 0 ? (
        <Vazio titulo="Nenhum assunto registrado pelo portal">
          <Link href={`/professor?${q}&registrar=1`} className="underline">
            Registre o assunto de hoje
          </Link>{" "}
          para ver quem teve dúvida sobre ele.
        </Vazio>
      ) : (
        <ul className="flex flex-col gap-3">
          {itens.map((c) => {
            const disc = c.disciplina_id ? nomeDisciplina.get(c.disciplina_id) : undefined;
            return (
              <li key={c.id} className="cartao flex flex-col gap-3 p-4 sm:p-5">
                <div className="flex items-start gap-3">
                  {disc ? <IconeMateria nome={disc} /> : null}
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-muted-foreground">
                      {quemEnsinou(c)} em <span className="font-semibold text-foreground">{dataCurta(c.data)}</span>
                      {disc ? ` · ${disc}` : null}
                    </p>
                    <p className="text-lg font-bold break-words">{c.titulo}</p>
                    {c.resumo ? <p className="text-sm break-words text-muted-foreground">{c.resumo}</p> : null}
                  </div>
                </div>
                {c.alunos.length === 0 ? (
                  <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
                    Nenhuma dúvida registrada sobre este assunto.
                  </p>
                ) : (
                  <ul className="flex flex-col gap-1.5">
                    {c.alunos.map((a) => (
                      <li key={a.nome} className="flex flex-wrap items-center gap-2 rounded-xl bg-tutor-creme/60 px-3 py-2 text-sm">
                        <UserRound className="size-4 shrink-0 text-amber-700" aria-hidden />
                        <span className="font-semibold">{a.nome}</span>
                        {a.motivos.map((m) => (
                          <span key={m} className="selo max-w-full bg-white/70 break-words whitespace-normal text-amber-800 dark:bg-black/20">
                            {m}
                          </span>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TopicosQuentes({ itens }: { itens: TopicoQuente[] }) {
  const max = Math.max(1, ...itens.map((t) => t.vezes));
  return (
    <section>
      <h2 className="titulo-secao mb-3 flex items-center gap-2">
        <Flame className="size-5 text-amber-600" aria-hidden /> Tópicos quentes
      </h2>
      {itens.length === 0 ? (
        <Vazio titulo="Ainda sem dúvidas registradas">As dúvidas aparecem aqui depois das aulas com o tutor.</Vazio>
      ) : (
        <ol className="cartao flex flex-col divide-y divide-border p-1">
          {itens.map((t, i) => (
            <li key={t.topico} className="flex items-center gap-3 px-3 py-2.5">
              <span className="w-5 text-right text-sm font-bold text-muted-foreground">{i + 1}</span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-semibold break-words">{t.topico}</span>
                <span className="h-1.5 rounded-full bg-tutor-creme" aria-hidden>
                  <span className="block h-full rounded-full bg-amber-500" style={{ width: `${(t.vezes / max) * 100}%` }} />
                </span>
              </span>
              <span className="shrink-0 text-right text-sm">
                <span className="font-bold">
                  {t.vezes} {t.vezes === 1 ? "vez" : "vezes"}
                </span>
                <span className="block text-xs text-muted-foreground">{t.alunos.join(", ")}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function Alunos({ alunos, nomeDisciplina }: { alunos: CartaoAluno[]; nomeDisciplina: Map<string, string> }) {
  return (
    <section>
      <h2 className="titulo-secao mb-3 flex items-center gap-2">
        <GraduationCap className="size-5 text-tutor-teal-forte" aria-hidden /> Por aluno
      </h2>
      {alunos.length === 0 ? (
        <Vazio titulo="Nenhum aluno nesta turma">Os alunos aparecem aqui quando a escola os cadastra.</Vazio>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {alunos.map((a) => (
            <li key={a.id} className="cartao flex min-w-0 flex-col gap-4 p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-tutor-lilas-fundo font-bold text-tutor-azul-forte" aria-hidden>
                  {a.nome.slice(0, 1)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-bold break-words">{a.nome}</p>
                  <p className="text-xs text-muted-foreground">
                    {a.totalAulas === 0
                      ? "Ainda não teve aula com o tutor"
                      : `${a.totalAulas} ${a.totalAulas === 1 ? "aula" : "aulas"} com o tutor${
                          a.ultimaAtividade ? ` · última ${quandoRelativo(a.ultimaAtividade) ?? ""}` : ""
                        }`}
                    {a.marcadas > 0 ? ` · ${a.marcadas} ${a.marcadas === 1 ? "marcada" : "marcadas"}` : null}
                  </p>
                </div>
                {a.acertos.total > 0 ? (
                  <span
                    className="selo shrink-0 bg-tutor-teal-fundo text-tutor-teal-forte"
                    title="Exercícios certos entre os respondidos (vale a última resposta de cada questão)"
                  >
                    <Target className="mr-1 inline size-3.5" aria-hidden />
                    {a.acertos.corretas} de {a.acertos.total} {a.acertos.total === 1 ? "certa" : "certas"}
                  </span>
                ) : null}
              </div>

              {a.aulas.length === 0 ? (
                <p className="rounded-xl bg-muted/60 px-3 py-3 text-center text-sm text-muted-foreground">
                  Quando {a.nome.split(" ")[0]} marcar uma aula, o histórico aparece aqui.
                </p>
              ) : (
                <>
                  <div className="min-w-0">
                    <p className="mb-1.5 text-xs font-bold tracking-wider text-muted-foreground uppercase">Aulas</p>
                    <ul className="flex flex-col gap-1.5">
                      {a.aulas.map((aula) => {
                        const disc = aula.disciplina_id ? nomeDisciplina.get(aula.disciplina_id) : undefined;
                        return (
                          <li key={aula.id} className="flex min-w-0 items-center gap-2 text-sm">
                            {disc ? <IconeMateria nome={disc} /> : null}
                            <span className="flex min-w-0 flex-1 flex-col">
                              <span className="truncate font-medium">{aula.tema}</span>
                              <span className="text-xs text-muted-foreground">{formatarDataHora(aula.horario)}</span>
                            </span>
                            <span className={`selo shrink-0 ${aula.naoRealizada ? "bg-muted text-muted-foreground" : corEstado(aula.estado)}`}>
                              {aula.naoRealizada ? "Não realizada" : estadoProfessor(aula.estado)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  {a.duvidas.length ? (
                    <div>
                      <p className="mb-1.5 text-xs font-bold tracking-wider text-muted-foreground uppercase">Dúvidas</p>
                      <ul className="flex flex-col gap-1.5 text-sm break-words">
                        {a.duvidas.map((d, i) => (
                          <li key={`${d.topico}-${i}`}>
                            <span className="font-semibold">{d.topico}:</span> <span className="text-muted-foreground">{d.nota}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}

                  {a.pontos.length ? (
                    <div className="rounded-xl bg-tutor-creme/60 p-3">
                      <p className="mb-1.5 text-xs font-bold tracking-wider text-amber-800 uppercase">Pontos de atenção</p>
                      <ul className="flex flex-col gap-1.5 text-sm break-words">
                        {a.pontos.map((p, i) => (
                          <li key={`${p.ponto}-${i}`}>
                            <span className="font-semibold">{p.ponto}</span>
                            {p.motivo ? <span className="text-muted-foreground">: {p.motivo}</span> : null}
                            {p.sugestao ? <span className="block text-xs text-amber-800">Sugestão: {p.sugestao}</span> : null}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
