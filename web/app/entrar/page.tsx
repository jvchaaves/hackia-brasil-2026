import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarCheck, HeartHandshake, ListChecks, Presentation, Video } from "lucide-react";
import { Erro, Vazio } from "@/src/components/estado";
import {
  CartaoEntrada,
  Inicial,
  ListaCarregando,
  PessoaEntrada,
  TelaEntrada,
  type Passo,
  type Porta,
} from "@/src/components/entrada/entrada";
import { detalhesDosAlunos } from "@/src/components/entrada/dados";
import { entrarAluno } from "@/src/lib/acoes";
import { listarAlunos } from "@/src/lib/dados";

// Login da demo (spec 07): sem senha — a lista vem de `alunos`, escolheu, entrou.
// T48: é também a porta de entrada do site: diz o que o Sapio é e leva às áreas
// do professor e do responsável.

export const metadata: Metadata = { title: "Entrar" };

const ERROS: Record<string, string> = {
  escolha: "Escolha um aluno para entrar.",
  aluno: "Esse aluno não existe mais. Escolha outro.",
  banco: "Não foi possível falar com o banco. Tente de novo.",
};

const PASSOS: Passo[] = [
  {
    rotulo: "Antes",
    texto: "Você marca a aula. Ele estuda o cronograma da turma, o livro da escola e o que o professor registrou.",
    Icone: CalendarCheck,
    cor: "bg-tutor-lilas-fundo text-tutor-azul-forte",
  },
  {
    rotulo: "Durante",
    texto: "Ele entra no Google Meet e ensina por voz, desenhando num quadro.",
    Icone: Video,
    cor: "bg-tutor-teal-fundo text-tutor-teal-forte",
  },
  {
    rotulo: "Depois",
    texto: "A aula vira tópicos com o minuto da fala, resumo, slides, exercícios e uma conversa que cita o trecho.",
    Icone: ListChecks,
    cor: "bg-tutor-creme text-amber-700",
  },
];

const PORTAS: Porta[] = [
  { href: "/professor/entrar", rotulo: "Sou professor", Icone: Presentation },
  { href: "/responsavel", rotulo: "Sou responsável", Icone: HeartHandshake },
];

export default function EntrarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <TelaEntrada
      descricao="Tutor digital de reforço escolar"
      titulo={
        <>
          O tutor que não espera você <span className="risco-urucum">perguntar</span>.
        </>
      }
      texto="Não é um chatbot. O Sapio é um tutor com IA que trabalha antes, durante e depois da aula, do 6º ano ao 3º do médio."
      rotuloPassos="Como o Sapio trabalha"
      passos={PASSOS}
    >
      <CartaoEntrada
        titulo="Entrar como aluno"
        texto="Aqui não tem senha: escolha um aluno. Os alunos, os professores e a escola são fictícios."
        perguntaPortas="Não é aluno?"
        portas={PORTAS}
      >
        <Suspense fallback={<ListaCarregando texto="Buscando alunos…" />}>
          <ListaAlunos searchParams={searchParams} />
        </Suspense>
      </CartaoEntrada>
    </TelaEntrada>
  );
}

async function ListaAlunos({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const codigoErro = typeof sp.erro === "string" ? sp.erro : undefined;

  const [res, detalhes] = await Promise.all([listarAlunos(), detalhesDosAlunos()]);

  return (
    <div className="flex flex-col gap-3">
      {codigoErro ? (
        <Erro titulo={ERROS[codigoErro] ?? "Não foi possível entrar."} />
      ) : null}
      {!res.ok ? (
        <Erro
          titulo="Não conseguimos carregar os alunos agora. Tente de novo em instantes."
          detalhe={`Não foi possível listar os alunos (a tabela ainda pode não existir). ${res.erro}`}
        />
      ) : res.dados.length === 0 ? (
        <Vazio titulo="Nenhum aluno de teste cadastrado">
          Os alunos da demonstração ainda não foram carregados.
        </Vazio>
      ) : (
        res.dados.map((aluno) => (
          // Só o nome e a série (pentest #6): e-mail de menor não aparece na lista pública.
          <PessoaEntrada
            key={aluno.id}
            acao={entrarAluno}
            campo="aluno_id"
            valor={aluno.id}
            nome={aluno.nome}
            detalhe={(aluno.turma_id && detalhes.series.get(aluno.turma_id)) || "Estudante"}
            selo={detalhes.comAulaEntregue.has(aluno.id) ? "Tem aula para rever" : null}
            icone={<Inicial nome={aluno.nome} />}
          />
        ))
      )}
    </div>
  );
}
