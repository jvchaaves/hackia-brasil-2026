import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { Button } from "@/src/components/ui/button";
import { exigirResponsavel } from "@/src/responsavel/acesso";
import { painelDoFilho } from "@/src/responsavel/dados";
import { horarioEscola } from "@/src/whatsapp/triagem";
import { salvarConsentimento } from "../acoes";

type Props = { params: Promise<{ alunoId: string }>; searchParams: Promise<{ erro?: string }> };

export default function AlunoResponsavel(props: Props) {
  return <Suspense fallback={<p>Buscando aulas e consentimento…</p>}><Painel {...props} /></Suspense>;
}

async function Painel({ params, searchParams }: Props) {
  const [responsavel, { alunoId }, { erro }] = await Promise.all([exigirResponsavel(), params, searchParams]);
  if (!z.uuid().safeParse(alunoId).success) notFound();
  const dados = await painelDoFilho(responsavel, alunoId);
  if (!dados) notFound();
  const { filho, aulas, autorizacao, respostas, duvidas } = dados;
  const estudadas = aulas.filter(aula => ["concluida", "entregue"].includes(aula.estado)).length;
  const ausencias = aulas.filter(aula => aula.estado === "ausente").length;
  return (
    <>
      <Link className="underline" href="/responsavel">Alunos vinculados</Link>
      <h1 className="text-3xl font-semibold">{filho.nome}</h1>
      <section className="cartao space-y-3 p-5">
        <h2 className="text-xl font-semibold">Consentimento</h2>
        {erro && <p role="alert">Não foi possível salvar. Atualize a página e tente novamente.</p>}
        {autorizacao.registro ? (
          <>
            <p>Autorizado em {horarioEscola.format(new Date(autorizacao.registro.criado_em))}.</p>
            {!autorizacao.efetivo && <p>O agendamento aguarda a autorização da escola.</p>}
            <details>
              <summary className="cursor-pointer underline">Revogar consentimento</summary>
              <p className="my-3">Sem consentimento válido, as aulas futuras serão canceladas e apenas o histórico de presença será mantido.</p>
              <form action={salvarConsentimento}>
                <input type="hidden" name="aluno_id" value={filho.id} />
                <Button type="submit" variant="destructive" name="acao" value="revogar">Confirmar revogação</Button>
              </form>
            </details>
          </>
        ) : (
          <>
            <p>Autorizo o uso do tutor digital, a gravação e a transcrição da aula de {filho.nome} para fins de estudo. O aluno e seus responsáveis autorizados podem ver os materiais enquanto houver consentimento. A escola recebe avisos de segurança.</p>
            <p>OpenAI e Anthropic tratam voz ou texto para responder e preparar materiais. ElevenLabs gera a voz. Recall e LiveKit operam a chamada. TutorIA é usado na correção de redações. Você pode revogar a autorização nesta página.</p>
            <form action={salvarConsentimento}>
              <input type="hidden" name="aluno_id" value={filho.id} />
              <Button type="submit" name="acao" value="aceitar">Autorizar uso, gravação e transcrição</Button>
            </form>
          </>
        )}
      </section>
      <section className="cartao space-y-3 p-5">
        <h2 className="text-xl font-semibold">Progresso</h2>
        <p>{estudadas} {estudadas === 1 ? "aula concluída" : "aulas concluídas"} · {ausencias} {ausencias === 1 ? "falta" : "faltas"}</p>
        {autorizacao.podeLer && respostas.length > 0 && (
          <p>{respostas.filter(r => r.correta).length} acertos em {respostas.length} respostas</p>
        )}
        {duvidas.length > 0 && (
          <ul className="list-disc space-y-1 pl-5">
            {duvidas.map((d, i) => <li key={i}><strong>{d.topico}.</strong> {d.nota}</li>)}
          </ul>
        )}
      </section>
      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Aulas</h2>
        {aulas.length ? (
          <ul className="space-y-2">
            {aulas.map(aula => (
              <li key={aula.id}>
                <Link className="cartao block p-4" href={`/responsavel/${filho.id}/${aula.id}`}>
                  <strong>{aula.tema}</strong> · {aula.disciplinas.nome}
                  <span className="block text-sm">{horarioEscola.format(new Date(aula.horario))} · {aula.estado.replaceAll("_", " ")}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : <p>Nenhuma aula registrada.</p>}
      </section>
    </>
  );
}
