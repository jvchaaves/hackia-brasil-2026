import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { Button } from "@/src/components/ui/button";
import { exigirResponsavel } from "@/src/responsavel/acesso";
import { painelDoFilho } from "@/src/responsavel/dados";
import { dataEscola, horarioEscola } from "@/src/whatsapp/triagem";
import { Consentimento, Confirmacao, Gerenciar } from "./consentimento";

type Props = {
  params: Promise<{ alunoId: string }>;
  searchParams: Promise<{ erro?: string; painel?: string; resultado?: string }>;
};

export default function AlunoResponsavel(props: Props) {
  return <Suspense fallback={<p>Buscando aulas e autorização…</p>}><Painel {...props} /></Suspense>;
}

function inicioDaSemana(hoje: string) {
  const data = new Date(`${hoje}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() - (data.getUTCDay() + 6) % 7);
  return dataEscola.format(data);
}

async function Painel({ params, searchParams }: Props) {
  await connection();
  const [responsavel, { alunoId }, { erro, painel, resultado }] = await Promise.all([
    exigirResponsavel(), params, searchParams,
  ]);
  if (!z.uuid().safeParse(alunoId).success) notFound();
  const dados = await painelDoFilho(responsavel, alunoId);
  if (!dados) notFound();

  const { filho, aulas, autorizacao, respostas, duvidas } = dados;
  const url = `/responsavel/${filho.id}`;
  const registro = autorizacao.registro;
  const hoje = dataEscola.format(new Date());
  const segunda = inicioDaSemana(hoje);
  const semana = aulas.filter(aula => {
    const dia = dataEscola.format(new Date(aula.horario));
    return dia >= segunda && dia <= hoje;
  });
  const estudadas = semana.filter(aula => ["concluida", "entregue"].includes(aula.estado));
  const historico = autorizacao.podeLer ? aulas : aulas.filter(aula => ["concluida", "entregue", "ausente"].includes(aula.estado));
  const ausencias = semana.filter(aula => aula.estado === "ausente").length;
  const ids = new Set(estudadas.map(aula => aula.id));
  const respostasSemana = respostas.filter(resposta => ids.has(resposta.aula_id));
  const acertos = respostasSemana.filter(resposta => resposta.correta === true).length;

  return (
    <>
      <Link className="text-sm font-semibold underline" href="/responsavel">Alunos vinculados</Link>
      {erro && <p className="cartao p-4" role="alert">Não foi possível salvar. Tente novamente.</p>}
      {resultado === "revogada" && !registro && (
        <p role="status" className="cartao p-4 font-semibold">Autorização revogada.</p>
      )}
      {registro && resultado === "aceita" ? (
        <Confirmacao nome={filho.nome} url={url} efetivo={autorizacao.efetivo} data={registro.criado_em} />
      ) : painel === "autorizacao" && registro ? (
        <Gerenciar filho={filho} url={url} data={registro.criado_em} efetivo={autorizacao.efetivo} />
      ) : !registro && painel !== "resumo" && resultado !== "revogada" ? (
        <Consentimento filho={filho} url={url} />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold">{filho.nome}</h1>
            <Link className="text-sm font-semibold text-primary underline" href={`${url}?painel=autorizacao`}>
              {registro ? "Gerenciar autorização" : "Autorizar aulas"}
            </Link>
          </div>
          {!autorizacao.podeLer && <p className="cartao p-4">Os materiais ficam disponíveis quando as autorizações exigidas estão válidas.</p>}
          <section className="cartao space-y-4 bg-linear-to-br from-secondary to-accent p-5 sm:p-8">
            <p className="titulo-secao">Resumo da semana</p>
            <h2 className="text-2xl font-bold">
              {autorizacao.podeLer && estudadas.length
                ? `Temas estudados: ${[...new Set(estudadas.map(aula => aula.tema))].join(", ")}`
                : estudadas.length ? "Presença nas aulas" : "Nenhuma aula concluída nesta semana"}
            </h2>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <div className="cartao p-3"><dt>Aulas concluídas</dt><dd className="text-2xl font-bold">{estudadas.length}</dd></div>
              <div className="cartao p-3"><dt>Faltas</dt><dd className="text-2xl font-bold">{ausencias}</dd></div>
              {respostasSemana.length > 0 && (
                <div className="cartao p-3"><dt>Acertos</dt><dd className="text-2xl font-bold">{acertos}/{respostasSemana.length}</dd></div>
              )}
            </dl>
          </section>
          {duvidas.length > 0 && (
            <section className="cartao space-y-3 p-5">
              <h2 className="text-xl font-bold">Dificuldades registradas nas aulas recentes</h2>
              <ul className="space-y-2">
                {duvidas.map((duvida, i) => (
                  <li key={i} className="rounded-xl bg-tutor-creme p-4">
                    <strong>{duvida.topico}</strong>
                    <p>{duvida.nota}</p>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section className="space-y-3">
            <h2 className="text-xl font-bold">Histórico de aulas</h2>
            {historico.length ? (
              <ul className="space-y-3">
                {historico.map(aula => (
                  <li key={aula.id} className="cartao space-y-2 p-4">
                    <p className="text-sm text-muted-foreground">{horarioEscola.format(new Date(aula.horario))} · {aula.estado.replaceAll("_", " ")}</p>
                    {autorizacao.podeLer && (
                      <>
                        <p className="font-bold">{aula.tema} · {aula.disciplinas.nome}</p>
                        <Button asChild><Link href={`${url}/${aula.id}`}>Ver aula</Link></Button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p>Nenhuma aula registrada.</p>}
          </section>
        </>
      )}
    </>
  );
}
