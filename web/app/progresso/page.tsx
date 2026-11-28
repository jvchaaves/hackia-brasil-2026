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
import { formatarDataHora, type Aula } from "@/src/lib/tipos";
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
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
          <Erro titulo="Banco indisponível" detalhe={alunoRes.erro} />
        </main>
      </>
    );
  }
  if (!alunoRes.dados) {
    return (
      <>
        <Nav />
        <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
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
  const ultimaPorQuestao = new Map<string, { aulaId: string; correta: boolean }>();
  if (respRes.ok) {
    for (const r of respRes.dados) {
      if (!r.aula_id || r.questao == null || typeof r.correta !== "boolean") continue;
      ultimaPorQuestao.set(`${r.aula_id}|${r.questao}`, { aulaId: r.aula_id, correta: r.correta });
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
  const duvidasPorDisc = new Map<string | null, { topico: string; nota: string }[]>();
  if (duvRes.ok) {
    for (const d of duvRes.dados) {
      const disc = aulasPorId.get(d.aula_id ?? "")?.disciplina_id ?? null;
      const lista = duvidasPorDisc.get(disc) ?? [];
      lista.push({ topico: d.topico ?? "Dúvida", nota: d.nota ?? "" });
      duvidasPorDisc.set(disc, lista);
    }
  }
  const pontosPorDisc = new Map<string | null, { ponto: string; sugestao: string }[]>();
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

  const cronogramaPorDisc = new Map<string | null, { data: string; topico: string }>();
  if (cronRes.ok) {
    for (const c of cronRes.dados) {
      if (!cronogramaPorDisc.has(c.disciplina_id)) {
        cronogramaPorDisc.set(c.disciplina_id, { data: c.data, topico: c.topico });
      }
    }
  }

  const erros = [
    !aulasRes.ok && `aulas: ${aulasRes.erro}`,
    !respRes.ok && `exercícios: ${respRes.erro}`,
    !duvRes.ok && `dúvidas: ${duvRes.erro}`,
    !artRes.ok && `pontos de atenção: ${artRes.erro}`,
    !cronRes.ok && `cronograma: ${(cronRes as { erro?: string }).erro}`,
  ].filter(Boolean) as string[];

  return (
    <>
      <Nav alunoNome={aluno.nome} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
        <header>
          <h1 className="text-3xl font-bold tracking-tight">Meu progresso</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            O que você já domina e onde ainda trava, por matéria.
          </p>
        </header>

        {erros.length > 0 ? (
          <Erro
            titulo="Parte dos dados não carregou"
            detalhe={erros.join(" · ")}
          />
        ) : null}

        {aulasRes.ok && grupos.size === 0 ? (
          <Vazio titulo="Nenhuma aula feita ainda">
            <p>Quando você fizer a primeira aula, seu progresso aparece aqui.</p>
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
                  temasComErro.set(a.tema, (temasComErro.get(a.tema) ?? 0) + acc.erradas);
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
              const pior = [...temasComErro.entries()].sort((a, b) => b[1] - a[1])[0][0];
              sugestao = `revisar ${pior}`;
            }

            return (
              <section
                key={discId ?? "sem"}
                className="cartao flex flex-col gap-3 p-5"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="text-lg font-bold">{discNome}</h2>
                  <span className="selo bg-tutor-lilas-fundo text-tutor-azul-forte">
                    {lista.length} aula{lista.length === 1 ? "" : "s"}
                  </span>
                </div>

                <div>
                  <p className="titulo-secao">Temas estudados</p>
                  <ul className="mt-2 flex flex-col gap-1">
                    {lista.map((a) => (
                      <li key={a.id} className="text-sm">
                        <Link
                          href={`/aulas/${a.id}`}
                          className="font-medium text-tutor-azul-forte hover:underline"
                        >
                          {a.tema ?? "(sem tema)"}
                        </Link>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {formatarDataHora(a.horario)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-tutor-teal-forte/25 bg-tutor-teal-fundo p-3">
                    <p className="text-sm font-bold text-tutor-teal-forte">
                      O que você já domina
                    </p>
                    <ul className="mt-1 flex flex-col gap-1 text-sm">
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

                  <div className="rounded-xl border border-tutor-ambar/50 bg-tutor-creme p-3">
                    <p className="text-sm font-bold text-amber-800">
                      Onde você ainda trava
                    </p>
                    <ul className="mt-1 flex flex-col gap-1 text-sm">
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
                              · {t} ({n} erro{n === 1 ? "" : "s"} nos exercícios)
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
                  <p className="rounded-xl bg-tutor-lilas-fundo px-4 py-3 text-sm">
                    <span className="font-bold">Sugestão de próxima aula:</span>{" "}
                    {sugestao}{" "}
                    <Link
                      href="/marcar"
                      className="font-bold text-tutor-azul-forte underline"
                    >
                      marcar
                    </Link>
                  </p>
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
