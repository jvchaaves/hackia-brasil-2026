import Link from "next/link";
import { Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { sairAluno } from "@/src/lib/acoes";
import { buscarAluno } from "@/src/lib/dados";
import { exigirAlunoId } from "@/src/lib/sessao";
import {
  corEstado,
  formatarDataHora,
  rotuloEstado,
} from "@/src/lib/tipos";
import {
  normalizarExercicios,
  normalizarPontos,
  normalizarResumo,
  normalizarSlides,
  normalizarTopicos,
} from "@/src/components/aula/artefatos";
import { ConversaAula } from "@/src/components/conversa/conversa";
import { Exercicios, type RespostaGravada } from "@/src/components/aula/exercicios";
import { MarkdownLite } from "@/src/components/aula/resumo";
import { Slides } from "@/src/components/aula/slides";
import { Topicos } from "@/src/components/aula/topicos";
import { Transcricao } from "@/src/components/aula/transcricao";
import {
  buscarAula,
  buscarDisciplina,
  listarArtefatos,
  listarDuvidas,
  listarRespostas,
  listarTranscricao,
} from "@/src/components/aula/dados";

// T16 · Tela da aula (spec 07): cabeçalho, tópicos com instante, resumo,
// slides, exercícios interativos, transcrição pesquisável e o chat
// "conversar com a aula" (ConversaAula, da T17).

type Params = Promise<{ id: string }>;

export default function AulaPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Carregando />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: Params }) {
  const { id } = await params;
  const alunoId = await exigirAlunoId();
  const alunoRes = await buscarAluno(alunoId);

  const quadro = (children: React.ReactNode, nome?: string) => (
    <>
      <Nav alunoNome={nome} />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">
        {children}
      </main>
    </>
  );

  if (!alunoRes.ok) {
    return quadro(
      <Erro titulo="Banco indisponível" detalhe={alunoRes.erro} />,
    );
  }
  if (!alunoRes.dados) {
    return quadro(
      <Vazio titulo="Aluno não encontrado">
        <form action={sairAluno} className="mt-3">
          <Button type="submit" variant="outline" size="sm">
            Entrar com outro aluno
          </Button>
        </form>
      </Vazio>,
    );
  }
  const aluno = alunoRes.dados;

  const aulaRes = await buscarAula(id);
  if (!aulaRes.ok) {
    return quadro(
      <Erro titulo="Não foi possível carregar a aula" detalhe={aulaRes.erro} />,
      aluno.nome,
    );
  }
  if (!aulaRes.dados) {
    return quadro(
      <Vazio titulo="Aula não encontrada">
        <p>
          <Link href="/minhas-aulas" className="underline">
            Ver minhas aulas
          </Link>
        </p>
      </Vazio>,
      aluno.nome,
    );
  }
  const aula = aulaRes.dados;
  if (aula.aluno_id && aula.aluno_id !== aluno.id) {
    return quadro(
      <Vazio titulo="Essa aula é de outro aluno">
        <p>
          <Link href="/minhas-aulas" className="underline">
            Ver minhas aulas
          </Link>
        </p>
      </Vazio>,
      aluno.nome,
    );
  }

  const [discRes, artRes, transRes, respRes, duvRes] = await Promise.all([
    buscarDisciplina(aula.disciplina_id),
    listarArtefatos(aula.id),
    listarTranscricao(aula.id),
    listarRespostas(aula.id, aluno.id),
    listarDuvidas(aula.id),
  ]);

  const disciplina = discRes.ok ? discRes.dados : null;
  const artefatos = artRes.ok ? artRes.dados : new Map();
  const falas = transRes.ok ? transRes.dados : [];
  const emPreparo =
    "Material em preparo — ele aparece aqui alguns minutos depois da aula.";

  const topicos = normalizarTopicos(artefatos.get("topicos"));
  const resumo = normalizarResumo(artefatos.get("resumo"));
  const questoes = normalizarExercicios(artefatos.get("exercicios"));
  const slides = normalizarSlides(artefatos.get("slides"));
  const pontos = normalizarPontos(artefatos.get("pontos_de_atencao"));
  const duvidas = duvRes.ok ? duvRes.dados : [];

  const respostas: RespostaGravada[] = (respRes.ok ? respRes.dados : [])
    .map((r) => ({
      numero: Number(r.questao),
      resposta: r.resposta ?? "",
      correta: r.correta,
      feedback: r.feedback,
    }))
    .filter((r) => Number.isFinite(r.numero));

  return quadro(
    <>
      <header className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/minhas-aulas"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← Minhas aulas
          </Link>
          <Link
            href="/progresso"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            Meu progresso →
          </Link>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight">
            {disciplina ?? "Aula"}
            {aula.tema ? ` — ${aula.tema}` : ""}
          </h1>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${corEstado(aula.estado)}`}
          >
            {rotuloEstado(aula.estado)}
          </span>
        </div>
        <p className="text-sm text-muted-foreground">
          {formatarDataHora(aula.horario)}
          {aula.modo ? ` · modo ${aula.modo}` : ""}
          {aula.sala ? ` · ${aula.sala === "meet" ? "Google Meet" : "sala própria"}` : ""}
        </p>
        {aula.link ? (
          <div>
            <Button asChild size="lg">
              <a href={aula.link} target="_blank" rel="noopener noreferrer">
                Entrar no Meet
              </a>
            </Button>
          </div>
        ) : null}
        {!discRes.ok ? (
          <Erro titulo="Matéria indisponível" detalhe={discRes.erro} />
        ) : null}
        {!artRes.ok ? (
          <Erro
            titulo="Material da aula indisponível"
            detalhe={artRes.erro}
          />
        ) : null}
      </header>

      <section aria-label="Tópicos da aula">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          Tópicos
        </h2>
        {!artRes.ok || topicos.length === 0 ? (
          <Vazio titulo={artRes.ok ? emPreparo : "Indisponível"} />
        ) : (
          <Topicos topicos={topicos} />
        )}
      </section>

      <section aria-label="Resumo da aula">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          Resumo
        </h2>
        {!artRes.ok || !resumo ? (
          <Vazio titulo={artRes.ok ? emPreparo : "Indisponível"} />
        ) : (
          <div className="rounded-xl border border-border p-5">
            {resumo.titulo ? (
              <p className="mb-2 font-medium">{resumo.titulo}</p>
            ) : null}
            <MarkdownLite texto={resumo.texto} />
            {resumo.capitulo && resumo.capitulo !== "não encontrado" ? (
              <p className="mt-3 text-xs text-muted-foreground">
                Ligado ao livro: {resumo.capitulo}
              </p>
            ) : null}
          </div>
        )}
      </section>

      <section aria-label="Slides de revisão">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          Slides de revisão
        </h2>
        {!artRes.ok || slides.slides.length === 0 ? (
          <Vazio titulo={artRes.ok ? emPreparo : "Indisponível"} />
        ) : (
          <Slides dados={slides} />
        )}
      </section>

      <section aria-label="Exercícios">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          Exercícios
        </h2>
        {!artRes.ok || questoes.length === 0 ? (
          <Vazio titulo={artRes.ok ? emPreparo : "Indisponível"} />
        ) : (
          <Exercicios
            aulaId={aula.id}
            questoes={questoes}
            respostas={respostas}
          />
        )}
      </section>

      <section aria-label="Transcrição da aula">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          Transcrição
        </h2>
        {!transRes.ok ? (
          <Erro
            titulo="Não foi possível carregar a transcrição"
            detalhe={transRes.erro}
          />
        ) : (
          <Transcricao falas={falas} />
        )}
      </section>

      <section aria-label="Dúvidas registradas na aula">
        <h2 className="mb-2 text-sm font-medium text-muted-foreground">
          Dúvidas que ficaram na aula
        </h2>
        {!duvRes.ok ? (
          <Erro titulo="Dúvidas indisponíveis" detalhe={duvRes.erro} />
        ) : duvidas.length === 0 && pontos.length === 0 ? (
          <Vazio titulo="Nenhuma dúvida registrada" />
        ) : (
          <ul className="flex flex-col gap-2">
            {duvidas.map((d, i) => (
              <li
                key={`d${i}`}
                className="rounded-lg border border-border px-4 py-3 text-sm"
              >
                <span className="font-medium">{d.topico ?? "Dúvida"}</span>
                {d.nota ? `: ${d.nota}` : ""}
              </li>
            ))}
            {pontos.map((p, i) => (
              <li
                key={`p${i}`}
                className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-sm"
              >
                <p>
                  <span className="font-medium">{p.ponto}</span>
                  {p.motivo ? ` — ${p.motivo}` : ""}
                </p>
                {p.sugestao_proxima_aula ? (
                  <p className="mt-1 text-xs text-muted-foreground">
                    Próxima aula: {p.sugestao_proxima_aula}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      <div id="conversa">
        <ConversaAula aulaId={aula.id} />
      </div>
    </>,
    aluno.nome,
  );
}
