import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowLeft, PenLine } from "lucide-react";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { buscarAula } from "@/src/components/aula/dados";
import { buscarAluno } from "@/src/lib/dados";
import { alunoIdAtual, exigirAlunoId } from "@/src/lib/sessao";
import { verificarPosse, type MotivoSemPosse } from "@/src/redacao/extrair-aula";
import { EnviarRedacao } from "./enviar-redacao";

// V19 · Envio privado da redação durante a aula: o tutor manda este link no chat
// do Meet. Texto, foto ou PDF → o aluno confere o texto lido → tema → POST
// /api/aulas/<id>/redacao {tema, texto}. Privado: cookie do aluno e aula dele.

export const metadata: Metadata = {
  title: "Enviar redação para a aula",
  robots: { index: false, follow: false },
};

type Params = Promise<{ id: string }>;

export default function RedacaoDaAulaPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Carregando texto="Abrindo o envio da redação…" />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

const SEM_POSSE: Record<MotivoSemPosse, string> = {
  sem_aula: "Aula não encontrada",
  outro_aluno: "Esse envio é de outra aula ou de outro aluno",
  aula_cancelada: "Essa aula foi cancelada",
};

async function Conteudo({ params }: { params: Params }) {
  const { id } = await params;
  const alunoId = await exigirAlunoId(); // sem banco: aluna padrão; com banco: sem cookie → /entrar
  const doCookie = await alunoIdAtual();
  const alunoRes = await buscarAluno(alunoId);
  const nome = alunoRes.ok ? alunoRes.dados?.nome : undefined;

  const pagina = (children: React.ReactNode) => (
    <>
      <Nav alunoNome={doCookie ? nome : undefined} largura="max-w-3xl" />
      <main id="conteudo" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-4 py-5 pb-24 sm:px-6 sm:py-8 md:pb-8">
        {children}
      </main>
    </>
  );
  const link = (href: string, rotulo: string) => (
    <Link href={href} className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden /> {rotulo}
    </Link>
  );

  // A rota de leitura exige o cookie (o arquivo não sai do servidor sem ele):
  // no modo demo sem cookie, pede para entrar em vez de mostrar um envio que daria 401.
  if (!doCookie || doCookie !== alunoId) {
    return pagina(
      <Vazio titulo="Entre com seu aluno para enviar a redação">
        <Link href="/entrar" className="font-semibold underline">Entrar</Link>
      </Vazio>,
    );
  }

  const aulaRes = await buscarAula(id);
  if (!aulaRes.ok) {
    return pagina(
      <>
        {link("/minhas-aulas", "Minhas aulas")}
        <Erro titulo="Não foi possível conferir a aula agora" detalhe={aulaRes.erro} />
      </>,
    );
  }
  const posse = verificarPosse(aulaRes.dados, alunoId);
  if (!posse.ok) {
    return pagina(<Vazio titulo={SEM_POSSE[posse.motivo]}>{link("/minhas-aulas", "Ver minhas aulas")}</Vazio>);
  }

  const aula = aulaRes.dados!;
  return pagina(
    <>
      {link(`/aulas/${encodeURIComponent(aula.id)}`, "Voltar para a aula")}
      <div className="flex items-start gap-3">
        <span className="ladrilho size-12 bg-tutor-creme text-amber-700" aria-hidden>
          <PenLine className="size-6" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-muted-foreground">Redação para a aula{aula.tema ? ` · ${aula.tema}` : ""}</p>
          <h1 className="text-2xl leading-tight font-bold tracking-tight sm:text-3xl">Mande sua redação para o tutor</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Só você e o tutor desta aula veem o texto. Depois de enviar, volte para a chamada: ele mostra trechos da sua redação no quadro.
          </p>
        </div>
      </div>
      <EnviarRedacao aulaId={aula.id} />
    </>,
  );
}
