import Link from "next/link";
import { Suspense } from "react";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { Nav } from "@/src/components/nav";
import { buscarAula } from "@/src/components/aula/dados";
import { demoSemBanco } from "@/src/lib/demo";
import { exigirAlunoId } from "@/src/lib/sessao";
import { configLiveKit } from "@/src/sala/regras";
import { SalaAluno, SalaIndisponivel } from "./sala-aluno";

// T19 · Sala própria (spec 07): a chamada direto no navegador quando o Meet falha.
// Mesma sala `aula_<id>` do LiveKit, mesma voz do agente e o mesmo quadro (tópico `quadro`).

type Params = Promise<{ id: string }>;

/** Id da sala no modo demo: todas as aulas fictícias caem em `aula_demo`. */
const SALA_DEMO = "demo";

export default function SalaPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Carregando texto="Abrindo a sala…" />}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: Params }) {
  const { id } = await params;
  const alunoId = await exigirAlunoId();
  const demo = demoSemBanco();
  const voltar = `/aulas/${encodeURIComponent(id)}`;

  const bloqueio = (children: React.ReactNode) => (
    <>
      <Nav />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 p-6">{children}</main>
    </>
  );

  let tema = "Aula";
  if (demo) {
    // Modo demo: entra mesmo sem a aula no dataset; só usa o tema se achar.
    const r = await buscarAula(id);
    if (r.ok && r.dados?.tema) tema = r.dados.tema;
  } else {
    const r = await buscarAula(id);
    if (!r.ok) return bloqueio(<Erro titulo="Não foi possível carregar a aula" detalhe={r.erro} />);
    if (!r.dados) {
      return bloqueio(
        <Vazio titulo="Aula não encontrada">
          <Link href="/minhas-aulas" className="underline">Ver minhas aulas</Link>
        </Vazio>,
      );
    }
    if (r.dados.aluno_id !== alunoId) {
      return bloqueio(
        <Vazio titulo="Essa sala é de outro aluno">
          <Link href="/minhas-aulas" className="underline">Ver minhas aulas</Link>
        </Vazio>,
      );
    }
    tema = r.dados.tema ?? tema;
  }

  // Sem LiveKit no servidor a rota do token devolveria 503: já mostramos o estado aqui.
  if (!configLiveKit(process.env).ok) return <SalaIndisponivel tema={tema} voltar={voltar} />;

  return <SalaAluno sala={demo ? SALA_DEMO : id} tema={tema} voltar={voltar} demo={demo} />;
}
