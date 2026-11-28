import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import {
  CalendarPlus,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  GraduationCap,
  Sparkles,
  Target,
  TriangleAlert,
} from "lucide-react";
import { Aviso, Carregando, Erro, Vazio } from "@/src/components/estado";
import { IconeMateria } from "@/src/components/aula-item";
import { Nav } from "@/src/components/nav";
import { sairAluno } from "@/src/lib/acoes";
import {
  buscarAluno,
  listarAulasDoAluno,
  listarDisciplinas,
} from "@/src/lib/dados";
import { demoSemBanco } from "@/src/lib/demo";
import { exigirAlunoId } from "@/src/lib/sessao";
import { FUSO, type Aula } from "@/src/lib/tipos";
import { normalizarPontos } from "@/src/components/aula/artefatos";
import {
  listarArtefatosDasAulas,
  listarCronogramaFuturo,
  listarDuvidasDasAulas,
  listarRespostasDoAluno,
} from "@/src/components/aula/dados";

// T16 · Meu progresso (spec 07): por matéria — temas estudados, o que o aluno
// domina (exercícios certos), onde trava (dúvidas da chamada + erros) e uma
// sugestão de próxima aula por heurística simples nos dados (sem IA: funciona
// mesmo com os provedores fora).

const ESTADOS_COM_AULA = new Set([
  "em_andamento",
  "interrompida",
  "concluida",
  "entregue",
]);

export default function ProgressoPage() {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const alunoId = await exigirAlunoId();
  const alunoRes = await buscarAluno(alunoId);

  if (!alunoRes.ok) {
    return (
      <>
        <Nav />
        <main
          id="conteudo"
          className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8"
        >
          <Erro titulo="Banco indisponível" detalhe={alunoRes.erro} />
        </main>
      </>
    );
  }
  if (!alunoRes.dados) {
    return (
      <>
        <Nav />
        <main
          id="conteudo"
          className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8"
        >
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

  const [aulasRes, discRes] = await Promise.all([
    listarAulasDoAluno(aluno.id),
    listarDisciplinas(),
  ]);
  const aulas = aulasRes.ok ? aulasRes.dados : [];
  const aulaIds = aulas.map((a) => a.id);

  const [respRes, duvRes, artRes, cronRes] = await Promise.all([
    listarRespostasDoAluno(aluno.id),
    listarDuvidasDasAulas(aulaIds),
    listarArtefatosDasAulas(aulaIds, ["pontos_de_atencao"]),
    aluno.turma_id
      ? listarCronogramaFuturo(aluno.turma_id)
      : Promise.resolve({ ok: true as const, dados: [] }),
  ]);

  const nomes = new Map(
    (discRes.ok ? discRes.dados : []).map((d) => [d.id, d.nome]),
  );
  const nomeDisc = (id: string | null) => (id ? nomes.get(id) : null) ?? null;

  const aulasPorId = new Map(aulas.map((a) => [a.id, a]));

  // Respostas agrupadas por aula, uma por questão: vale a tentativa mais
  // recente (a lista vem em ordem cronológica). Sem correção (IA fora) não
  // sobrescreve um resultado já corrigido.
  const ultimaPorQuestao = new Map<
    string,
    { aulaId: string; correta: boolean }
  >();
  if (respRes.ok) {
    for (const r of respRes.dados) {
      if (!r.aula_id || r.questao == null || typeof r.correta !== "boolean")
        continue;
      ultimaPorQuestao.set(`${r.aula_id}|${r.questao}`, {
        aulaId: r.aula_id,
        correta: r.correta,
      });
    }
  }
  const porAula = new Map<string, { certas: number; erradas: number }>();
  for (const { aulaId, correta } of ultimaPorQuestao.values()) {
    const acc = porAula.get(aulaId) ?? { certas: 0, erradas: 0 };
    if (correta) acc.certas += 1;
    else acc.erradas += 1;
    porAula.set(aulaId, acc);
  }

  // Dúvidas e pontos de atenção por disciplina (via aula).
  const duvidasPorDisc = new Map<
    string | null,
    { topico: string; nota: string }[]
  >();
  if (duvRes.ok) {
    for (const d of duvRes.dados) {
      const disc = aulasPorId.get(d.aula_id ?? "")?.disciplina_id ?? null;
      const lista = duvidasPorDisc.get(disc) ?? [];
      lista.push({ topico: d.topico ?? "Dúvida", nota: d.nota ?? "" });
      duvidasPorDisc.set(disc, lista);
    }
  }
  const pontosPorDisc = new Map<
    string | null,
    { ponto: string; sugestao: string }[]
  >();
  if (artRes.ok) {
    // Artefato mais recente por aula não importa muito; junta tudo por disciplina.
    for (const a of artRes.dados) {
      const disc = aulasPorId.get(a.aula_id ?? "")?.disciplina_id ?? null;
      const lista = pontosPorDisc.get(disc) ?? [];
      for (const p of normalizarPontos(a.conteudo)) {
        lista.push({ ponto: p.ponto, sugestao: p.sugestao_proxima_aula });
      }
      pontosPorDisc.set(disc, lista);
    }
  }

  // Agrupa aulas que já aconteceram por disciplina (recentes primeiro).
  const grupos = new Map<string | null, Aula[]>();
  for (const a of [...aulas].sort(
    (x, y) => new Date(y.horario).getTime() - new Date(x.horario).getTime(),
  )) {
    if (!ESTADOS_COM_AULA.has(a.estado)) continue;
    const k = a.disciplina_id;
    grupos.set(k, [...(grupos.get(k) ?? []), a]);
  }

  const cronogramaPorDisc = new Map<
    string | null,
    { data: string; topico: string }
  >();
  if (cronRes.ok) {
    for (const c of cronRes.dados) {
      if (!cronogramaPorDisc.has(c.disciplina_id)) {
        cronogramaPorDisc.set(c.disciplina_id, {
          data: c.data,
          topico: c.topico,
        });
      }
    }
  }

  const geral = { certas: 0, erradas: 0 };
  for (const a of porAula.values()) {
    geral.certas += a.certas;
    geral.erradas += a.erradas;
  }
  const feitas = [...grupos.values()].reduce((n, l) => n + l.length, 0);
  const totalDuvidas = [...duvidasPorDisc.values()].reduce(
    (n, l) => n + l.length,
    0,
  );
  const respondidas = geral.certas + geral.erradas;
  const numeros = [
    {
      rotulo: "aulas feitas",
      valor: String(feitas),
      Icone: GraduationCap,
      cor: "bg-tutor-lilas-fundo text-tutor-azul-forte",
    },
    {
      rotulo: "acerto nos exercícios",
      valor:
        respondidas > 0
          ? `${Math.round((geral.certas / respondidas) * 100)}%`
          : "—",
      Icone: Target,
      cor: "bg-tutor-teal-fundo text-tutor-teal-forte",
    },
    {
      rotulo: "dúvidas anotadas",
      valor: String(totalDuvidas),
      Icone: CircleHelp,
      cor: "bg-tutor-creme text-amber-700",
    },
  ];

  const erros = [
    !aulasRes.ok && `aulas: ${aulasRes.erro}`,
    !respRes.ok && `exercícios: ${respRes.erro}`,
    !duvRes.ok && `dúvidas: ${duvRes.erro}`,
    !artRes.ok && `pontos de atenção: ${artRes.erro}`,
    // Sem banco não há cronograma de turma: não é erro na demo.
    !cronRes.ok &&
      !demoSemBanco() &&
      `cronograma: ${(cronRes as { erro?: string }).erro}`,
  ].filter(Boolean) as string[];

  return (
    <>
      <Nav alunoNome={aluno.nome} />
      <main
        id="conteudo"
        className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8"
      >
        <header className="surgir flex flex-col gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Meu progresso
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              O que você já domina e onde ainda trava, por matéria.
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-2 sm:gap-3">
            {numeros.map(({ rotulo, valor, Icone, cor }) => (
              <div
                key={rotulo}
                className="cartao flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:gap-3 sm:p-4"
              >
                <span className={`ladrilho size-9 ${cor}`} aria-hidden>
                  <Icone className="size-4" />
                </span>
                <div className="min-w-0">
                  <dd className="text-2xl leading-none font-bold">{valor}</dd>
                  <dt className="mt-1 text-xs leading-tight text-muted-foreground">
                    {rotulo}
                  </dt>
                </div>
              </div>
            ))}
          </dl>
        </header>

        {erros.length > 0 ? (
          <Aviso
            titulo="Parte dos dados não carregou"
            detalhe={erros.join(" · ")}
          />
        ) : null}

        {aulasRes.ok && grupos.size === 0 ? (
          <Vazio titulo="Nenhuma aula feita ainda">
            <p>
              Quando você fizer a primeira aula, seu progresso aparece aqui.
            </p>
            <Button asChild className="mt-3" size="sm">
              <Link href="/marcar">Marcar aula</Link>
            </Button>
          </Vazio>
        ) : (
          [...grupos.entries()].map(([discId, lista]) => {
            const discNome = nomeDisc(discId) ?? "Sem matéria";
            const totais = { certas: 0, erradas: 0 };
            const temasComErro = new Map<string, number>();
            const temasSoCertas = new Set<string>();
            for (const a of lista) {
              const acc = porAula.get(a.id);
              if (!acc) continue;
              totais.certas += acc.certas;
              totais.erradas += acc.erradas;
              if (a.tema) {
                if (acc.erradas > 0) {
                  temasComErro.set(
                    a.tema,
                    (temasComErro.get(a.tema) ?? 0) + acc.erradas,
                  );
                } else if (acc.certas > 0) {
                  temasSoCertas.add(a.tema);
                }
              }
            }
            const duvidas = duvidasPorDisc.get(discId) ?? [];
            const pontos = pontosPorDisc.get(discId) ?? [];

            // Sugestão de próxima aula (heurística determinística):
            // 1) sugestao_proxima_aula do artefato mais recente com pontos;
            // 2) próximo tópico do cronograma da turma;
            // 3) revisar o tema com mais erros.
            let sugestao: string | null = null;
            const comSugestao = pontos.find((p) => p.sugestao);
            if (comSugestao) {
              sugestao = comSugestao.sugestao;
            } else if (cronogramaPorDisc.has(discId)) {
              const c = cronogramaPorDisc.get(discId)!;
              sugestao = `${c.topico} (a turma vai ver em ${new Date(`${c.data}T12:00:00`).toLocaleDateString("pt-BR")})`;
            } else if (temasComErro.size > 0) {
              const pior = [...temasComErro.entries()].sort(
                (a, b) => b[1] - a[1],
              )[0][0];
              sugestao = `revisar ${pior}`;
            }

            return (
              <section
                key={discId ?? "sem"}
                className="cartao surgir flex flex-col gap-4 p-5 sm:p-6"
              >
                <div className="flex items-center gap-3">
                  <IconeMateria nome={discNome} />
                  <div className="min-w-0 flex-1">
                    <h2 className="text-lg leading-tight font-bold">
                      {discNome}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      {lista.length} aula{lista.length === 1 ? "" : "s"} feita
                      {lista.length === 1 ? "" : "s"}
                    </p>
                  </div>
                  {totais.certas + totais.erradas > 0 ? (
                    <span className="selo bg-tutor-teal-fundo text-tutor-teal-forte">
                      {Math.round(
                        (totais.certas / (totais.certas + totais.erradas)) *
                          100,
                      )}
                      % de acerto
                    </span>
                  ) : null}
                </div>

                {totais.certas + totais.erradas > 0 ? (
                  <div
                    className="flex h-2 overflow-hidden rounded-full bg-tutor-rosa/60"
                    role="img"
                    aria-label={`${totais.certas} certos e ${totais.erradas} errados`}
                  >
                    <div
                      className="h-full rounded-full bg-tutor-teal-forte"
                      style={{
                        width: `${(totais.certas / (totais.certas + totais.erradas)) * 100}%`,
                      }}
                    />
                  </div>
                ) : null}

                <div>
                  <p className="titulo-secao">Temas estudados</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {lista.map((a) => (
                      <li key={a.id}>
                        <Link
                          href={`/aulas/${a.id}`}
                          className="cartao-clicavel inline-flex items-center gap-2 rounded-full border border-border bg-background px-3 py-1.5 text-sm font-semibold text-tutor-azul-forte"
                        >
                          {a.tema ?? "(sem tema)"}
                          <span className="text-xs font-normal text-muted-foreground">
                            {new Date(a.horario).toLocaleDateString("pt-BR", {
                              timeZone: FUSO,
                              day: "2-digit",
                              month: "2-digit",
                            })}
                          </span>
                          <ChevronRight className="size-3.5" aria-hidden />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-2xl border border-tutor-teal-forte/25 bg-tutor-teal-fundo p-4">
                    <p className="flex items-center gap-1.5 text-sm font-bold text-tutor-teal-forte">
                      <CircleCheck className="size-4" aria-hidden />O que você
                      já domina
                    </p>
                    <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                      {temasSoCertas.size === 0 && totais.certas === 0 ? (
                        <li className="text-muted-foreground">
                          Ainda sem exercícios certos registrados.
                        </li>
                      ) : (
                        <>
                          {totais.certas > 0 ? (
                            <li>
                              {totais.certas} exercício
                              {totais.certas === 1 ? "" : "s"} certo
                              {totais.certas === 1 ? "" : "s"}
                              {totais.erradas > 0
                                ? ` (de ${totais.certas + totais.erradas})`
                                : ""}
                            </li>
                          ) : null}
                          {[...temasSoCertas].map((t) => (
                            <li key={t}>· {t}</li>
                          ))}
                        </>
                      )}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-tutor-ambar/50 bg-tutor-creme p-4">
                    <p className="flex items-center gap-1.5 text-sm font-bold text-amber-800">
                      <TriangleAlert className="size-4" aria-hidden />
                      Onde você ainda trava
                    </p>
                    <ul className="mt-2 flex flex-col gap-1.5 text-sm">
                      {temasComErro.size === 0 &&
                      duvidas.length === 0 &&
                      pontos.length === 0 ? (
                        <li className="text-muted-foreground">
                          Nada travado por aqui.
                        </li>
                      ) : (
                        <>
                          {[...temasComErro.entries()].map(([t, n]) => (
                            <li key={t}>
                              · {t} ({n} erro{n === 1 ? "" : "s"} nos
                              exercícios)
                            </li>
                          ))}
                          {duvidas.map((d, i) => (
                            <li key={`d${i}`}>
                              · dúvida na aula: {d.topico}
                              {d.nota ? ` — ${d.nota}` : ""}
                            </li>
                          ))}
                          {pontos.map((p, i) => (
                            <li key={`p${i}`}>· {p.ponto}</li>
                          ))}
                        </>
                      )}
                    </ul>
                  </div>
                </div>

                {sugestao ? (
                  <div className="flex flex-col gap-3 rounded-2xl bg-tutor-lilas-fundo p-4 sm:flex-row sm:items-center">
                    <span
                      className="ladrilho size-10 bg-card text-tutor-azul"
                      aria-hidden
                    >
                      <Sparkles className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="font-bold text-tutor-azul-forte">
                        Sugestão de próxima aula
                      </p>
                      <p className="mt-0.5">{sugestao}</p>
                    </div>
                    <Button
                      asChild
                      size="sm"
                      className="self-start sm:self-center"
                    >
                      <Link
                        href={
                          discId ? `/marcar?disciplina=${discId}` : "/marcar"
                        }
                      >
                        <CalendarPlus aria-hidden /> Marcar
                      </Link>
                    </Button>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Quando houver dados suficientes, sugiro a próxima aula aqui.
                  </p>
                )}
              </section>
            );
          })
        )}
      </main>
    </>
  );
}
