import Link from "next/link";
import { Suspense } from "react";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { buscarAula } from "@/src/components/aula/dados";
import { exigirAlunoId } from "@/src/lib/sessao";
import { EnvioMaterial } from "./envio-material";

// V17 · O aluno manda a prova ou a lista (PDF ou foto) antes ou durante a chamada;
// o tutor de voz recebe as questões e resolve junto, uma por vez, no quadro.

type Params = Promise<{ id: string }>;

export default function MaterialPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Carregando texto="Abrindo…" />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: Params }) {
  const { id } = await params;
  const alunoId = await exigirAlunoId();
  const voltar = `/aulas/${encodeURIComponent(id)}`;

  const pagina = (children: React.ReactNode) => (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">{children}</main>
    </>
  );

  const r = await buscarAula(id);
  if (!r.ok) return pagina(<Erro titulo="Não foi possível carregar a aula" detalhe={r.erro} />);
  if (!r.dados) {
    return pagina(
      <Vazio titulo="Aula não encontrada">
        <Link href="/minhas-aulas" className="underline">Ver minhas aulas</Link>
      </Vazio>,
    );
  }
  if (r.dados.aluno_id !== alunoId) {
    return pagina(
      <Vazio titulo="Essa aula é de outro aluno">
        <Link href="/minhas-aulas" className="underline">Ver minhas aulas</Link>
      </Vazio>,
    );
  }

  return pagina(
    <>
      <header className="cartao flex flex-col gap-2 p-5">
        <Link href={voltar} className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
          ← Voltar para a aula
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">Mandar prova ou lista</h1>
        <p className="text-sm text-muted-foreground">
          {r.dados.tema ? <>Aula: <strong>{r.dados.tema}</strong>. </> : null}
          Mande o PDF ou uma foto das questões, antes ou durante a chamada. O tutor lê, avisa que recebeu e resolve
          com você uma questão por vez, no quadro. Ele não entrega a resposta pronta: você tenta primeiro.
        </p>
      </header>
      <EnvioMaterial aulaId={id} />
    </>,
  );
}
