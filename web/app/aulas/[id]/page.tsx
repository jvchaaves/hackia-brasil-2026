import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/src/components/ui/button";
import { Aviso, Carregando, Erro, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { sairAluno } from "@/src/lib/acoes";
import { buscarAluno } from "@/src/lib/dados";
import { exigirAlunoId } from "@/src/lib/sessao";
import { formatarDataHora, rotuloEstado } from "@/src/lib/tipos";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ChartLine,
  CircleHelp,
  FileText,
  Lightbulb,
  ListOrdered,
  MessagesSquare,
  NotebookPen,
  Presentation,
  ScrollText,
  Target,
  Video,
  type LucideIcon,
} from "lucide-react";
import { estiloMateria } from "@/src/components/aula-item";
import { IndiceAula, type ItemIndice } from "@/src/components/aula/indice";
import {
  normalizarExercicios,
  normalizarPontos,
  normalizarResumo,
  normalizarSlides,
  normalizarTopicos,
} from "@/src/components/aula/artefatos";
import { ESTADOS_COM_CADERNO } from "@/src/components/aula/caderno";
import { cadernoTemConteudo } from "@/src/components/aula/caderno-banco";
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

export const metadata: Metadata = { title: "Aula" };

// T16 · Tela da aula (spec 07): cabeçalho, tópicos com instante, resumo,
// slides, exercícios interativos, transcrição pesquisável e o chat
// "conversar com a aula" (ConversaAula, da T17).

type Params = Promise<{ id: string }>;

// O banco guarda o modo sem acento (D08); aqui vai o texto para o aluno.
const ROTULOS_MODO: Record<string, string> = {
  socratico: "Modo socrático",
  explicativo: "Modo explicativo",
  guiado: "Modo guiado",
};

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

  const quadro = (children: React.ReactNode, nome?: string, largo = false) => (
    <>
      <Nav alunoNome={nome} largura={largo ? "max-w-6xl" : undefined} />
      <main
        id="conteudo"
        className={`mx-auto flex w-full ${largo ? "max-w-6xl" : "max-w-3xl"} flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8`}
      >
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
  if (!aulaRes.dados) notFound();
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

  // Caderno (V18): só para o dono e com a aula entregue; a página do caderno confere de novo.
  const podeCaderno = aula.aluno_id === aluno.id && ESTADOS_COM_CADERNO.has(aula.estado);
  const [discRes, artRes, transRes, respRes, duvRes, conteudoCaderno] = await Promise.all([
    buscarDisciplina(aula.disciplina_id),
    listarArtefatos(aula.id),
    listarTranscricao(aula.id),
    listarRespostas(aula.id, aluno.id),
    listarDuvidas(aula.id),
    podeCaderno ? cadernoTemConteudo(aula.id) : Promise.resolve(false),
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

  const titulo = aula.tema ?? disciplina ?? "Aula";
  // Caderno sem nada gravado não aparece; se não deu para conferir, aparece sem destaque.
  const temCaderno = podeCaderno && conteudoCaderno !== false;
  const destacarCaderno = conteudoCaderno === true;
  const indice: ItemIndice[] = [
    { id: "topicos", rotulo: "Tópicos" },
    { id: "resumo", rotulo: "Resumo" },
    { id: "slides", rotulo: "Slides" },
    { id: "exercicios", rotulo: "Exercícios" },
    { id: "transcricao", rotulo: "Transcrição" },
    { id: "duvidas", rotulo: "Dúvidas" },
    { id: "conversa", rotulo: "Conversar" },
  ];
  const numeros = [
    topicos.length > 0 && `${topicos.length} tópicos`,
    questoes.length > 0 && `${questoes.length} exercícios`,
    falas.length > 0 && `${falas.length} falas`,
  ].filter(Boolean) as string[];

  return quadro(
    <>
      <header className="grad-tutor surgir relative overflow-hidden rounded-3xl p-5 text-white shadow-[0_12px_32px_rgb(71_110_228/0.25)] sm:p-7">
        <span
          className="pointer-events-none absolute -top-20 -right-16 size-64 rounded-full bg-white/10"
          aria-hidden
        />
        <span
          className="pointer-events-none absolute -bottom-24 right-40 size-44 rounded-full bg-tutor-amarelo/15"
          aria-hidden
        />
        <div className="relative flex flex-col gap-4">
          <Link
            href="/minhas-aulas"
            className="inline-flex items-center gap-1 self-start rounded-full text-sm font-semibold text-white/85 transition-colors hover:text-white"
          >
            <ArrowLeft className="size-4" aria-hidden /> Minhas aulas
          </Link>
          <div className="flex items-start gap-3 sm:gap-4">
            <span className="ladrilho size-12 bg-white/20 text-white sm:size-14">
              <IconeDaMateria nome={disciplina} />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white/85">
                {disciplina ?? "Aula"}
              </p>
              <h1 className="text-2xl leading-tight font-bold tracking-tight sm:text-4xl">
                {titulo}
              </h1>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            <span className="selo bg-white text-tutor-azul-forte">
              {rotuloEstado(aula.estado)}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-xs">
              <CalendarClock className="size-3.5" aria-hidden />
              {formatarDataHora(aula.horario)}
            </span>
            {aula.modo ? (
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-xs">
                {ROTULOS_MODO[aula.modo] ?? `Modo ${aula.modo}`}
              </span>
            ) : null}
            {aula.sala ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-2.5 py-0.5 text-xs">
                <Video className="size-3.5" aria-hidden />
                {aula.sala === "meet" ? "Google Meet" : "sala própria"}
              </span>
            ) : null}
          </div>
          {numeros.length > 0 ? (
            <p className="text-sm text-white/85">{numeros.join(" · ")}</p>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {aula.link ? (
              <Button
                asChild
                size="lg"
                className="bg-white font-bold text-tutor-azul-forte hover:bg-white/90"
              >
                <a href={aula.link} target="_blank" rel="noopener noreferrer">
                  <Video aria-hidden /> Entrar no Meet
                </a>
              </Button>
            ) : null}
            {temCaderno ? (
              <Button
                asChild
                size="lg"
                variant={destacarCaderno ? "default" : "outline"}
                className={
                  destacarCaderno
                    ? "bg-white font-bold text-tutor-azul-forte hover:bg-white/90"
                    : "border-white/50 bg-white/10 font-bold text-white hover:bg-white/20 hover:text-white"
                }
              >
                <Link href={`/aulas/${aula.id}/caderno`}>
                  <NotebookPen aria-hidden /> Caderno da aula
                </Link>
              </Button>
            ) : null}
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/50 bg-white/10 font-bold text-white hover:bg-white/20 hover:text-white lg:hidden"
            >
              <a href="#conversa">
                <MessagesSquare aria-hidden /> Perguntar à aula
              </a>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/50 bg-white/10 font-bold text-white hover:bg-white/20 hover:text-white"
            >
              <Link href="/progresso">
                <ChartLine aria-hidden /> Meu progresso
              </Link>
            </Button>
            {aula.estado !== "entregue" ? (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/50 bg-white/10 font-bold text-white hover:bg-white/20 hover:text-white"
              >
                <Link href={`/aulas/${encodeURIComponent(id)}/material`}>
                  <FileText aria-hidden /> Mandar prova ou lista
                </Link>
              </Button>
            ) : null}
            {aula.estado !== "entregue" ? (
              <Button
                asChild
                size="lg"
                variant="outline"
                className="border-white/50 bg-white/10 font-bold text-white hover:bg-white/20 hover:text-white"
              >
                <Link href={`/aulas/${encodeURIComponent(id)}/redacao`}>
                  <NotebookPen aria-hidden /> Corrigir redação comigo
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      {!discRes.ok ? (
        <Aviso titulo="Matéria indisponível" detalhe={discRes.erro} />
      ) : null}
      {!artRes.ok ? (
        <Erro titulo="Material da aula indisponível" detalhe={artRes.erro} />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start">
        <div className="flex min-w-0 flex-col gap-6">
          <IndiceAula itens={indice} atalhoConversa="conversa" />

          <Secao id="topicos" titulo="Tópicos" Icone={ListOrdered} cor="bg-tutor-lilas-fundo text-tutor-azul-forte" contagem={topicos.length}>
            {!artRes.ok || topicos.length === 0 ? (
              <Vazio titulo={artRes.ok ? emPreparo : "Indisponível"} />
            ) : (
              <Topicos topicos={topicos} />
            )}
          </Secao>

          <Secao id="resumo" titulo="Resumo" Icone={FileText} cor="bg-tutor-teal-fundo text-tutor-teal-forte">
            {!artRes.ok || !resumo ? (
              <Vazio titulo={artRes.ok ? emPreparo : "Indisponível"} />
            ) : (
              <div>
                {resumo.titulo ? (
                  <p className="mb-2 text-lg font-bold">{resumo.titulo}</p>
                ) : null}
                <MarkdownLite texto={resumo.texto} />
                {resumo.capitulo && resumo.capitulo !== "não encontrado" ? (
                  <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-tutor-creme px-3 py-1 text-xs font-semibold text-amber-800">
                    <BookOpen className="size-3.5" aria-hidden />
                    Ligado ao livro: {resumo.capitulo}
                  </p>
                ) : null}
              </div>
            )}
          </Secao>

          <Secao id="slides" titulo="Slides de revisão" Icone={Presentation} cor="bg-tutor-creme text-amber-700" contagem={slides.slides.length}>
            {!artRes.ok || slides.slides.length === 0 ? (
              <Vazio titulo={artRes.ok ? emPreparo : "Indisponível"} />
            ) : (
              <Slides dados={slides} />
            )}
          </Secao>

          <Secao id="exercicios" titulo="Exercícios" Icone={Target} cor="bg-tutor-lilas-fundo text-tutor-azul-forte" contagem={questoes.length}>
            {!artRes.ok || questoes.length === 0 ? (
              <Vazio titulo={artRes.ok ? emPreparo : "Indisponível"} />
            ) : (
              <Exercicios
                aulaId={aula.id}
                questoes={questoes}
                respostas={respostas}
              />
            )}
          </Secao>

          <Secao id="transcricao" titulo="Transcrição" Icone={ScrollText} cor="bg-muted text-muted-foreground" contagem={falas.length}>
            {!transRes.ok ? (
              <Erro
                titulo="Não foi possível carregar a transcrição"
                detalhe={transRes.erro}
              />
            ) : (
              <Transcricao falas={falas} />
            )}
          </Secao>

          <Secao id="duvidas" titulo="Dúvidas que ficaram na aula" Icone={CircleHelp} cor="bg-tutor-creme text-amber-700" contagem={duvidas.length + pontos.length}>
            {!duvRes.ok ? (
              <Erro titulo="Dúvidas indisponíveis" detalhe={duvRes.erro} />
            ) : duvidas.length === 0 && pontos.length === 0 ? (
              <Vazio titulo="Nenhuma dúvida registrada" />
            ) : (
              <ul className="flex flex-col gap-2">
                {duvidas.map((d, i) => (
                  <li
                    key={`d${i}`}
                    className="flex gap-3 rounded-xl border border-border bg-background px-4 py-3 text-sm"
                  >
                    <CircleHelp className="mt-0.5 size-4 shrink-0 text-tutor-azul" aria-hidden />
                    <p>
                      <span className="font-bold">{d.topico ?? "Dúvida"}</span>
                      {d.nota ? `: ${d.nota}` : ""}
                    </p>
                  </li>
                ))}
                {pontos.map((p, i) => (
                  <li
                    key={`p${i}`}
                    className="flex gap-3 rounded-xl border border-tutor-ambar/50 bg-tutor-creme px-4 py-3 text-sm"
                  >
                    <Lightbulb className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />
                    <div>
                      <p>
                        <span className="font-bold">{p.ponto}</span>
                        {p.motivo ? ` — ${p.motivo}` : ""}
                      </p>
                      {p.sugestao_proxima_aula ? (
                        <p className="mt-1 text-xs font-semibold text-amber-800">
                          Próxima aula: {p.sugestao_proxima_aula}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Secao>
        </div>

        <aside
          id="conversa"
          className="scroll-mt-[calc(var(--topo)+4rem)] lg:sticky lg:top-20"
        >
          <ConversaAula aulaId={aula.id} />
        </aside>
      </div>

    </>,
    aluno.nome,
    true,
  );
}

function IconeDaMateria({ nome }: { nome: string | null }) {
  const { Icone } = estiloMateria(nome);
  return <Icone className="size-6 sm:size-7" aria-hidden />;
}

function Secao({
  id,
  titulo,
  Icone,
  cor,
  contagem,
  children,
}: {
  id: string;
  titulo: string;
  Icone: LucideIcon;
  cor: string;
  contagem?: number;
  children: React.ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-titulo`}
      className="cartao scroll-mt-[calc(var(--topo)+4rem)] p-5 sm:p-6"
    >
      <h2
        id={`${id}-titulo`}
        className="mb-4 flex items-center gap-2.5 text-lg font-bold"
      >
        <span className={`ladrilho size-8 ${cor}`} aria-hidden>
          <Icone className="size-4" />
        </span>
        {titulo}
        {contagem ? (
          <span className="selo bg-muted text-muted-foreground">{contagem}</span>
        ) : null}
      </h2>
      {children}
    </section>
  );
}
