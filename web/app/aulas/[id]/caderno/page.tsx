import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, NotebookPen } from "lucide-react";
import { Aviso, Carregando, Erro, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { BotaoBaixarResumo } from "@/src/components/aula/baixar-resumo";
import { buscarDisciplina } from "@/src/components/aula/dados";
import { MAX_PAGINAS, TAMANHO_PAGINA, type MotivoNegado } from "@/src/components/aula/caderno";
import { lerCaderno } from "@/src/components/aula/caderno-banco";
import { buscarAluno } from "@/src/lib/dados";
import { exigirAlunoId } from "@/src/lib/sessao";
import { formatarDataHora } from "@/src/lib/tipos";
import { reconstruirCaderno } from "@/src/quadro/caderno";
import type { EstadoQuadro } from "@/src/quadro/tipos";
import { FolhaCaderno } from "./folha";
import { BotaoImprimir } from "./imprimir";
import { RedacoesDoCaderno } from "./redacoes";
import "./caderno.css";

// V18 · Caderno pós-aula: as folhas do quadro reconstruídas de `quadro_eventos`.
// Privado: sessão do aluno → aula dele e entregue → só então lê o quadro (caderno-banco.ts).
// Lê cookie, então a resposta é dinâmica (`Cache-Control: private, no-store`); nada em "use cache".

export const metadata: Metadata = {
  title: "Caderno da aula",
  robots: { index: false, follow: false },
};

type Params = Promise<{ id: string }>;

export default function CadernoPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Carregando texto="Abrindo o caderno…" />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

const NEGADO: Record<MotivoNegado, string> = {
  nao_encontrada: "Aula não encontrada",
  outro_aluno: "Esse caderno não é seu",
  nao_entregue: "O caderno aparece quando o material da aula for entregue",
};

function folhas(eventos: unknown[]): { ok: true; folhas: EstadoQuadro[] } | { ok: false; erro: string } {
  try {
    const lista = reconstruirCaderno(eventos);
    return { ok: true, folhas: Array.isArray(lista) ? lista : [] };
  } catch (e) {
    return { ok: false, erro: e instanceof Error ? e.message : String(e) };
  }
}

async function Conteudo({ params }: { params: Params }) {
  const { id } = await params;
  const alunoId = await exigirAlunoId();
  const alunoRes = await buscarAluno(alunoId);
  const nome = alunoRes.ok ? alunoRes.dados?.nome : undefined;

  const pagina = (children: React.ReactNode) => (
    <>
      <Nav alunoNome={nome} largura="max-w-6xl" />
      <main id="conteudo" className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-5 sm:px-6 sm:py-8">
        {children}
      </main>
    </>
  );
  const voltar = (href: string, rotulo: string) => (
    <Link href={href} className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted-foreground hover:text-foreground print:hidden">
      <ArrowLeft className="size-4" aria-hidden /> {rotulo}
    </Link>
  );

  if (!alunoRes.ok) return pagina(<Erro titulo="Banco indisponível" detalhe={alunoRes.erro} />);
  if (!alunoRes.dados) return pagina(<Vazio titulo="Aluno não encontrado">{voltar("/entrar", "Entrar")}</Vazio>);

  const caderno = await lerCaderno(alunoRes.dados.id, id);

  if (caderno.tipo === "erro") {
    return pagina(
      <>
        {voltar(`/aulas/${id}`, "Voltar para a aula")}
        <Erro
          titulo={caderno.etapa === "aula" ? "Não foi possível carregar a aula" : "Não foi possível carregar o quadro da aula"}
          detalhe={caderno.erro}
        />
      </>,
    );
  }
  if (caderno.tipo === "negado") {
    const destino = caderno.motivo === "nao_entregue" ? `/aulas/${id}` : "/minhas-aulas";
    return pagina(
      <Vazio titulo={NEGADO[caderno.motivo]}>
        {voltar(destino, caderno.motivo === "nao_entregue" ? "Voltar para a aula" : "Ver minhas aulas")}
      </Vazio>,
    );
  }
  if (caderno.tipo === "demo") {
    return pagina(
      <>
        {voltar(`/aulas/${id}`, "Voltar para a aula")}
        <Vazio titulo="Modo demonstração sem banco: o quadro desta aula não foi gravado">
          <p>O caderno é montado com o que o tutor desenhou de verdade na chamada.</p>
        </Vazio>
        <div className="flex flex-wrap items-center gap-3">
          <BotaoBaixarResumo aulaId={id} nomeArquivo="resumo-da-aula.jpg" />
          <Link href={`/aulas/${id}/resumo-imagem`} className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
            Ver o cartão de resumo
          </Link>
        </div>
      </>,
    );
  }

  const { aula } = caderno;
  const disciplinaRes = await buscarDisciplina(aula.disciplina_id);
  const disciplina = disciplinaRes.ok ? disciplinaRes.dados : null;
  const titulo = aula.tema ?? disciplina ?? "Aula";
  const montagem = folhas(caderno.eventos);

  return pagina(
    <div data-caderno className="flex flex-col gap-6">
      {voltar(`/aulas/${aula.id}`, "Voltar para a aula")}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <span className="ladrilho size-12 bg-tutor-creme text-amber-700 print:hidden" aria-hidden>
            <NotebookPen className="size-6" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-muted-foreground">
              Caderno da aula{disciplina ? ` · ${disciplina}` : ""} · {formatarDataHora(aula.horario)}
            </p>
            <h1 className="text-2xl leading-tight font-bold tracking-tight sm:text-3xl">{titulo}</h1>
          </div>
        </div>
        <div className="flex flex-wrap items-start gap-2 print:hidden">
          <BotaoBaixarResumo aulaId={aula.id} nomeArquivo="resumo-da-aula.jpg" />
          <BotaoImprimir />
        </div>
      </div>

      {caderno.truncado ? (
        <Aviso titulo={`Caderno incompleto: mostrando só os primeiros ${MAX_PAGINAS * TAMANHO_PAGINA} registros do quadro.`} />
      ) : null}

      {!montagem.ok ? (
        <Erro titulo="Não foi possível montar o caderno com o que foi gravado" detalhe={montagem.erro} />
      ) : montagem.folhas.length === 0 ? (
        <Vazio titulo="Nada foi desenhado no quadro nesta aula" />
      ) : (
        <div className="caderno-folhas flex flex-col gap-8">
          {montagem.folhas.map((estado, i) => (
            <FolhaCaderno key={i} estado={estado} numero={i + 1} total={montagem.folhas.length} />
          ))}
        </div>
      )}
      <RedacoesDoCaderno aulaId={aula.id} alunoId={alunoRes.dados.id} eventosQuadro={caderno.eventos} />
    </div>,
  );
}
