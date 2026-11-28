import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { z } from "zod";
import { normalizarResumo, normalizarTopicos } from "@/src/components/aula/artefatos";
import { MarkdownLite } from "@/src/components/aula/resumo";
import { exigirResponsavel } from "@/src/responsavel/acesso";
import { aulaDoFilho } from "@/src/responsavel/dados";
import { horarioEscola } from "@/src/whatsapp/triagem";

type Props = { params: Promise<{ alunoId: string; aulaId: string }> };

export default function AulaResponsavel({ params }: Props) {
  return <Suspense fallback={<p>Buscando aula…</p>}><Materiais params={params} /></Suspense>;
}

async function Materiais({ params }: Props) {
  await connection();
  const [responsavel, { alunoId, aulaId }] = await Promise.all([exigirResponsavel(), params]);
  if (![alunoId, aulaId].every(id => z.uuid().safeParse(id).success)) notFound();
  const dados = await aulaDoFilho(responsavel, alunoId, aulaId);
  if (!dados) notFound();
  const { aula, filho, autorizacao, artefatos, transcricao } = dados;
  const topicos = normalizarTopicos(artefatos.find(a => a.tipo === "topicos")?.conteudo);
  const resumo = normalizarResumo(artefatos.find(a => a.tipo === "resumo")?.conteudo);
  return (
    <>
      <Link className="underline" href={`/responsavel/${filho.id}`}>{filho.nome}</Link>
      <h1 className="text-3xl font-semibold">{autorizacao.podeLer ? aula.tema : "Registro de presença"}</h1>
      <p>{autorizacao.podeLer && `${aula.disciplinas.nome} · `}{horarioEscola.format(new Date(aula.horario))} · {aula.estado.replaceAll("_", " ")}</p>
      {!autorizacao.podeLer ? <p>Os materiais ficam disponíveis enquanto houver consentimento válido.</p> : (
        <>
          <section className="cartao space-y-3 p-5">
            <h2 className="text-xl font-semibold">Tópicos</h2>
            {topicos.length ? <ul className="list-disc pl-5">{topicos.map((t, i) => <li key={i}>{t.titulo} {t.descricao}</li>)}</ul> : <p>Sem tópicos registrados.</p>}
          </section>
          <section className="cartao space-y-3 p-5">
            <h2 className="text-xl font-semibold">Resumo</h2>
            {resumo ? <MarkdownLite texto={resumo.texto} /> : <p>Sem resumo disponível.</p>}
          </section>
          <section className="cartao space-y-3 p-5">
            <h2 className="text-xl font-semibold">Transcrição</h2>
            {transcricao.length ? <ul className="space-y-2">
              {transcricao.map((fala, i) => <li key={i}><strong>{fala.quem === "tutor" ? "Tutor" : filho.nome}</strong> · {fala.texto}</li>)}
            </ul> : <p>Sem transcrição disponível.</p>}
          </section>
        </>
      )}
    </>
  );
}
