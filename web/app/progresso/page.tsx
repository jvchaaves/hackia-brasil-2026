import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import {
  CalendarDays,
  CalendarPlus,
  ChartBar,
  ChartLine,
  ChevronRight,
  CircleCheck,
  CircleHelp,
  GraduationCap,
  ListChecks,
  Sparkles,
  Target,
  TriangleAlert,
} from "lucide-react";
import { Aviso, Carregando, Erro, Vazio } from "@/src/components/estado";
import {
  IconeMateria,
  estiloMateria,
  hora,
  quandoRelativo,
} from "@/src/components/aula-item";
import {
  AcertoPorMateria,
  GraficoEvolucao,
  Metrica,
  Painel,
  Ritmo,
  TravasPorTema,
  type Dia,
  type LinhaMateria,
  type LinhaTema,
  type PontoEvolucao,
} from "./graficos";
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

export const metadata: Metadata = { title: "Meu progresso" };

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

type Params = Promise<Record<string, string | string[] | undefined>>;

const DIA = 24 * 60 * 60 * 1000;
// Fora do componente: a página é dinâmica (lê cookie), "agora" é o da requisição.
const agoraMs = () => Date.now();
const PERIODOS = [
  { valor: "7", rotulo: "7 dias" },
  { valor: "30", rotulo: "30 dias" },
  { valor: "tudo", rotulo: "Tudo" },
];

export default function ProgressoPage({
  searchParams,
}: {
  searchParams: Params;
}) {
  return (
    <Suspense fallback={<Carregando texto="Carregando seu progresso…" />}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ searchParams }: { searchParams: Params }) {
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

  // ---- Filtros (na URL: ?materia=<id>&periodo=7|30|tudo) ----
  const sp = await searchParams;
  const um = (v: string | string[] | undefined) =>
    Array.isArray(v) ? v[0] : v;
  const periodo = PERIODOS.some((p) => p.valor === um(sp.periodo))
    ? (um(sp.periodo) as string)
    : "tudo";
  const materiasComAula = [...grupos.keys()];
  const materia =
    um(sp.materia) && materiasComAula.includes(um(sp.materia) as string)
      ? (um(sp.materia) as string)
      : null;
  const agora = agoraMs();
  const limite = periodo === "tudo" ? -Infinity : agora - Number(periodo) * DIA;
  const noFiltro = (a: Aula) =>
    (!materia || a.disciplina_id === materia) &&
    new Date(a.horario).getTime() >= limite;

  const feitas = [...grupos.values()]
    .flat()
    .filter(noFiltro)
    .sort(
      (x, y) => new Date(x.horario).getTime() - new Date(y.horario).getTime(),
    );
  const proxima = aulas
    .filter(
      (a) =>
        (!materia || a.disciplina_id === materia) &&
        new Date(a.horario).getTime() > agora &&
        !ESTADOS_COM_AULA.has(a.estado) &&
        a.estado !== "cancelada",
    )
    .sort(
      (x, y) => new Date(x.horario).getTime() - new Date(y.horario).getTime(),
    )[0];

  // ---- Métricas ----
  const geral = { certas: 0, erradas: 0 };
  for (const a of feitas) {
    const acc = porAula.get(a.id);
    if (acc) {
      geral.certas += acc.certas;
      geral.erradas += acc.erradas;
    }
  }
  const respondidas = geral.certas + geral.erradas;
  const idsFeitas = new Set(feitas.map((a) => a.id));
  const duvidasFiltro = duvRes.ok
    ? duvRes.dados.filter((d) => idsFeitas.has(d.aula_id ?? ""))
    : [];
  const fmtDia = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "2-digit",
    month: "2-digit",
  });
  const fmtSemana = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    weekday: "short",
  });
  const fmtNumDia = new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO,
    day: "numeric",
  });
  const chaveDia = (t: number) =>
    new Date(t).toLocaleDateString("en-CA", { timeZone: FUSO });

  const pontosEvolucao: PontoEvolucao[] = feitas.flatMap((a) => {
    const acc = porAula.get(a.id);
    if (!acc || acc.certas + acc.erradas === 0) return [];
    return [
      {
        id: a.id,
        rotulo: fmtDia.format(new Date(a.horario)),
        tema: a.tema ?? "Aula",
        certas: acc.certas,
        total: acc.certas + acc.erradas,
      },
    ];
  });

  const linhasMateria: LinhaMateria[] = [...grupos.entries()]
    .map(([discId, lista]) => {
      const visiveis = lista.filter(noFiltro);
      const nome = nomeDisc(discId) ?? "Sem matéria";
      const acc = { certas: 0, erradas: 0 };
      for (const a of visiveis) {
        const r = porAula.get(a.id);
        if (r) {
          acc.certas += r.certas;
          acc.erradas += r.erradas;
        }
      }
      return {
        id: discId ?? "sem",
        nome,
        aulas: visiveis.length,
        ...acc,
        ...estiloMateria(nome),
      };
    })
    .filter((l) => l.aulas > 0);

  const travas = new Map<string, LinhaTema>();
  const somaTrava = (
    tema: string,
    materiaNome: string,
    campo: "duvidas" | "erros",
    n = 1,
  ) => {
    const k = `${materiaNome}|${tema.toLowerCase()}`;
    const t = travas.get(k) ?? {
      tema,
      materia: materiaNome,
      duvidas: 0,
      erros: 0,
    };
    t[campo] += n;
    travas.set(k, t);
  };
  for (const d of duvidasFiltro) {
    const disc = aulasPorId.get(d.aula_id ?? "")?.disciplina_id ?? null;
    somaTrava(d.topico ?? "Dúvida", nomeDisc(disc) ?? "—", "duvidas");
  }
  for (const a of feitas) {
    const acc = porAula.get(a.id);
    if (acc && acc.erradas > 0) {
      somaTrava(
        a.tema ?? "Aula",
        nomeDisc(a.disciplina_id) ?? "—",
        "erros",
        acc.erradas,
      );
    }
  }
  const linhasTravas = [...travas.values()]
    .sort((x, y) => y.duvidas + y.erros - (x.duvidas + x.erros))
    .slice(0, 6);

  const dias: Dia[] = Array.from({ length: 14 }, (_, i) => {
    const t = agora + (i - 10) * DIA;
    const chave = chaveDia(t);
    const doDia = aulas.filter(
      (a) =>
        chaveDia(new Date(a.horario).getTime()) === chave &&
        (!materia || a.disciplina_id === materia) &&
        a.estado !== "cancelada",
    );
    const resumo = (a: Aula) => ({
      tema: a.tema ?? "Aula",
      materia: nomeDisc(a.disciplina_id) ?? "—",
    });
    return {
      chave,
      semana: fmtSemana.format(new Date(t)).replace(".", "").slice(0, 3),
      dia: fmtNumDia.format(new Date(t)),
      hoje: i === 10,
      feitas: doDia.filter((a) => ESTADOS_COM_AULA.has(a.estado)).map(resumo),
      marcadas: doDia
        .filter((a) => !ESTADOS_COM_AULA.has(a.estado))
        .map(resumo),
    };
  });

  const href = (mudar: { materia?: string | null; periodo?: string }) => {
    const q = new URLSearchParams();
    const m = mudar.materia !== undefined ? mudar.materia : materia;
    const p = mudar.periodo ?? periodo;
    if (m) q.set("materia", m);
    if (p !== "tudo") q.set("periodo", p);
    const qs = q.toString();
    return qs ? `/progresso?${qs}` : "/progresso";
  };
  const abas = [
    { id: null as string | null, nome: "Todas" },
    ...materiasComAula.map((id) => ({
      id,
      nome: nomeDisc(id) ?? "Sem matéria",
    })),
  ];
  const nomeMateria = materia ? nomeDisc(materia) : null;

  return (
    <>
      <Nav alunoNome={aluno.nome} largura="max-w-6xl" />
      <main
        id="conteudo"
        className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 sm:py-8"
      >
        <header className="surgir flex flex-col gap-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-muted-foreground">
                {aluno.nome} · painel
              </p>
              <h1 className="text-2xl font-bold tracking-tight text-balance text-tinta sm:text-3xl">
                Meu <span className="risco-urucum">progresso</span>
              </h1>
            </div>
            <nav
              aria-label="Período"
              className="flex rounded-full border border-border bg-card p-1"
            >
              {PERIODOS.map((p) => (
                <Link
                  key={p.valor}
                  href={href({ periodo: p.valor })}
                  scroll={false}
                  aria-current={periodo === p.valor ? "true" : undefined}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    periodo === p.valor
                      ? "bg-foreground text-background"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {p.rotulo}
                </Link>
              ))}
            </nav>
          </div>
          {abas.length > 2 ? (
            <nav
              aria-label="Matéria"
              className="-mx-4 overflow-x-auto border-b border-border px-4 [scrollbar-width:none] sm:mx-0 sm:px-0"
            >
              <ul className="flex gap-1">
                {abas.map((a) => {
                  const ativa = materia === a.id;
                  return (
                    <li key={a.id ?? "todas"} className="shrink-0">
                      <Link
                        href={href({ materia: a.id })}
                        scroll={false}
                        aria-current={ativa ? "page" : undefined}
                        className={`-mb-px flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                          ativa
                            ? "border-primary text-tutor-azul-forte"
                            : "border-transparent text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        {a.nome}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>
          ) : null}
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
          <>
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Metrica
                rotulo="Aulas feitas"
                valor={String(feitas.length)}
                detalhe={
                  proxima
                    ? `Próxima: ${quandoRelativo(proxima.horario) ?? fmtDia.format(new Date(proxima.horario))}, ${hora(proxima.horario)}`
                    : "Nenhuma marcada"
                }
                Icone={GraduationCap}
                cor="bg-tutor-lilas-fundo text-tutor-azul-forte"
              />
              <Metrica
                rotulo="Acerto"
                valor={
                  respondidas > 0
                    ? `${Math.round((geral.certas / respondidas) * 100)}%`
                    : "—"
                }
                barra={
                  respondidas > 0
                    ? (geral.certas / respondidas) * 100
                    : undefined
                }
                detalhe={
                  respondidas > 0
                    ? `${geral.certas} de ${respondidas} certas`
                    : "Sem exercícios"
                }
                Icone={Target}
                cor="bg-tutor-teal-fundo text-tutor-teal-forte"
              />
              <Metrica
                rotulo="Exercícios"
                valor={String(respondidas)}
                detalhe={`${geral.erradas} para revisar`}
                Icone={ListChecks}
                cor="bg-tutor-creme text-amber-700"
              />
              <Metrica
                rotulo="Dúvidas"
                valor={String(duvidasFiltro.length)}
                detalhe="anotadas pelo Sapio"
                Icone={CircleHelp}
                cor="bg-tutor-rosa/40 text-red-700"
              />
            </dl>

            <div className="grid gap-4 lg:grid-cols-3">
              <Painel
                titulo="Evolução do acerto"
                descricao="% de exercícios certos em cada aula"
                Icone={ChartLine}
                className="lg:col-span-2"
              >
                <GraficoEvolucao pontos={pontosEvolucao} />
              </Painel>
              <Painel
                titulo="Acerto por matéria"
                descricao="Certas × erradas"
                Icone={ChartBar}
              >
                <AcertoPorMateria linhas={linhasMateria} />
              </Painel>
              <Painel
                titulo="Onde você trava"
                descricao="Dúvidas na aula e erros, por tema"
                Icone={TriangleAlert}
              >
                <TravasPorTema linhas={linhasTravas} />
              </Painel>
              <Painel
                titulo="Ritmo de estudo"
                descricao="Últimos 10 dias e os próximos"
                Icone={CalendarDays}
                className="lg:col-span-2"
                acao={
                  <Button asChild size="sm" variant="outline">
                    <Link
                      href={
                        materia ? `/marcar?disciplina=${materia}` : "/marcar"
                      }
                    >
                      <CalendarPlus aria-hidden /> Marcar
                    </Link>
                  </Button>
                }
              >
                <Ritmo dias={dias} />
              </Painel>
            </div>

            <section
              aria-labelledby="por-materia"
              className="flex flex-col gap-3"
            >
              <h2 id="por-materia" className="text-lg font-bold">
                {nomeMateria
                  ? `Resumo de ${nomeMateria}`
                  : "Resumo por matéria"}
              </h2>
              <div className="grid gap-4 lg:grid-cols-2">
                {[...grupos.entries()]
                  .filter(([discId]) => !materia || discId === materia)
                  .map(([discId, todas]) => {
                    const lista = todas.filter(noFiltro);
                    if (lista.length === 0) return null;
                    const discNome = nomeDisc(discId) ?? "Sem matéria";
                    const temasComErro = new Map<string, number>();
                    const temasSoCertas = new Set<string>();
                    for (const a of lista) {
                      const acc = porAula.get(a.id);
                      if (!acc || !a.tema) continue;
                      if (acc.erradas > 0) {
                        temasComErro.set(
                          a.tema,
                          (temasComErro.get(a.tema) ?? 0) + acc.erradas,
                        );
                      } else if (acc.certas > 0) {
                        temasSoCertas.add(a.tema);
                      }
                    }
                    const pontos = pontosPorDisc.get(discId) ?? [];
                    // Sugestão (heurística determinística): sugestão do artefato
                    // mais recente com pontos → próximo tópico do cronograma da
                    // turma → revisar o tema com mais erros.
                    let sugestao: string | null = null;
                    const comSugestao = pontos.find((p) => p.sugestao);
                    if (comSugestao) {
                      sugestao = comSugestao.sugestao;
                    } else if (cronogramaPorDisc.has(discId)) {
                      const c = cronogramaPorDisc.get(discId)!;
                      sugestao = `${c.topico} (a turma vai ver em ${new Date(`${c.data}T12:00:00`).toLocaleDateString("pt-BR")})`;
                    } else if (temasComErro.size > 0) {
                      const pior = [...temasComErro.entries()].sort(
                        (x, y) => y[1] - x[1],
                      )[0][0];
                      sugestao = `revisar ${pior}`;
                    }
                    return (
                      <article
                        key={discId ?? "sem"}
                        className="cartao flex flex-col gap-4 p-4 sm:p-5"
                      >
                        <div className="flex items-center gap-3">
                          <IconeMateria nome={discNome} tamanho="sm" />
                          <h3 className="min-w-0 flex-1 truncate font-bold">
                            {discNome}
                          </h3>
                          <ul className="flex flex-wrap justify-end gap-1.5">
                            {lista.map((a) => (
                              <li key={a.id}>
                                <Link
                                  href={`/aulas/${a.id}`}
                                  className="cartao-clicavel inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-xs font-semibold text-tutor-azul-forte"
                                >
                                  {a.tema ?? "(sem tema)"}
                                  <ChevronRight
                                    className="size-3"
                                    aria-hidden
                                  />
                                </Link>
                              </li>
                            ))}
                          </ul>
                        </div>
                        <dl className="grid gap-3 text-sm sm:grid-cols-2">
                          <div className="rounded-xl bg-tutor-teal-fundo p-3">
                            <dt className="flex items-center gap-1.5 text-xs font-bold text-tutor-teal-forte">
                              <CircleCheck className="size-3.5" aria-hidden />{" "}
                              Já domina
                            </dt>
                            <dd className="mt-1">
                              {temasSoCertas.size > 0
                                ? [...temasSoCertas].join(", ")
                                : temasComErro.size > 0
                                  ? "Acertou parte dos exercícios; ainda não fechou um tema."
                                  : "Ainda sem exercícios certos."}
                            </dd>
                          </div>
                          <div className="rounded-xl bg-tutor-creme p-3">
                            <dt className="flex items-center gap-1.5 text-xs font-bold text-amber-800">
                              <TriangleAlert className="size-3.5" aria-hidden />{" "}
                              Ponto de atenção
                            </dt>
                            <dd className="mt-1">
                              {pontos[0]?.ponto ??
                                ([...temasComErro.keys()][0]
                                  ? `Erros em ${[...temasComErro.keys()][0]}`
                                  : "Nada travado por aqui.")}
                            </dd>
                          </div>
                        </dl>
                        {sugestao ? (
                          <div className="flex flex-col gap-3 rounded-xl border border-tutor-lilas bg-tutor-lilas-fundo p-3 sm:flex-row sm:items-center">
                            <Sparkles
                              className="size-4 shrink-0 text-tutor-azul"
                              aria-hidden
                            />
                            <p className="min-w-0 flex-1 text-sm">
                              <span className="font-bold text-tutor-azul-forte">
                                Próxima aula:{" "}
                              </span>
                              {sugestao}
                            </p>
                            <Button
                              asChild
                              size="sm"
                              className="self-start sm:self-center"
                            >
                              <Link
                                href={
                                  discId
                                    ? `/marcar?disciplina=${discId}`
                                    : "/marcar"
                                }
                              >
                                <CalendarPlus aria-hidden /> Marcar
                              </Link>
                            </Button>
                          </div>
                        ) : null}
                      </article>
                    );
                  })}
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
