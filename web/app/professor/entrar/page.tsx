import type { Metadata } from "next";
import { Suspense } from "react";
import { BookOpenCheck, ChartColumn, GraduationCap, HeartHandshake, NotebookPen } from "lucide-react";
import { IconeMateria } from "@/src/components/aula-item";
import { Erro, Vazio } from "@/src/components/estado";
import {
  CartaoEntrada,
  ListaCarregando,
  PessoaEntrada,
  TelaEntrada,
  type Passo,
  type Porta,
} from "@/src/components/entrada/entrada";
import { listarProfessores } from "../dados";
import { entrarProfessor } from "./acoes";

// T41 · Login do professor (espelho de /entrar): sem senha na demo, a lista vem de
// `professores`, escolheu, entrou. O cookie é assinado (src/lib/sessao-professor.ts).
// T48: mesma casca e mesma marca de /entrar (src/components/entrada).

export const metadata: Metadata = { title: "Entrar como professor" };

const ERROS: Record<string, string> = {
  escolha: "Escolha um professor para entrar.",
  professor: "Esse professor não existe mais. Escolha outro.",
  banco: "Não foi possível falar com o banco. Tente de novo.",
};

const PASSOS: Passo[] = [
  {
    rotulo: "Você registra",
    texto: "Em uma tela: o assunto de hoje e o que você mostrou no quadro.",
    Icone: NotebookPen,
    cor: "bg-tutor-lilas-fundo text-tutor-azul-forte",
  },
  {
    rotulo: "O Sapio prepara",
    texto: "O tutor usa esse registro para preparar a aula de reforço do aluno.",
    Icone: BookOpenCheck,
    cor: "bg-tutor-teal-fundo text-tutor-teal-forte",
  },
  {
    rotulo: "Você acompanha",
    texto: "O painel mostra o que a turma perguntou ao tutor e onde travou.",
    Icone: ChartColumn,
    cor: "bg-tutor-creme text-amber-700",
  },
];

const PORTAS: Porta[] = [
  { href: "/entrar", rotulo: "Sou aluno", Icone: GraduationCap },
  { href: "/responsavel", rotulo: "Sou responsável", Icone: HeartHandshake },
];

type Params = Promise<Record<string, string | string[] | undefined>>;

export default function EntrarProfessorPage({ searchParams }: { searchParams: Params }) {
  return (
    <TelaEntrada
      descricao="Portal do professor"
      titulo={
        <>
          Veja o que a turma <span className="risco-urucum">perguntou</span> ao tutor.
        </>
      }
      texto="Registre o que ensinou em sala. O Sapio, o tutor de reforço dos seus alunos, prepara a aula com esse registro."
      rotuloPassos="Como funciona para o professor"
      passos={PASSOS}
    >
      <CartaoEntrada
        titulo="Entrar como professor"
        texto="Aqui não tem senha: escolha um professor. Os professores, os alunos e a escola são fictícios."
        perguntaPortas="Não é professor?"
        portas={PORTAS}
      >
        <Suspense fallback={<ListaCarregando texto="Buscando professores…" linhas={3} />}>
          <Lista searchParams={searchParams} />
        </Suspense>
      </CartaoEntrada>
    </TelaEntrada>
  );
}

async function Lista({ searchParams }: { searchParams: Params }) {
  const sp = await searchParams;
  const codigoErro = typeof sp.erro === "string" ? sp.erro : undefined;
  const res = await listarProfessores();

  return (
    <div className="flex flex-col gap-3">
      {codigoErro ? <Erro titulo={ERROS[codigoErro] ?? "Não foi possível entrar."} /> : null}
      {!res.ok ? (
        <Erro
          titulo="Não conseguimos carregar os professores agora. Tente de novo em instantes."
          detalhe={`Não foi possível listar os professores (a migração de professores foi aplicada?). ${res.erro}`}
        />
      ) : res.dados.length === 0 ? (
        <Vazio titulo="Nenhum professor cadastrado">
          Os professores da demonstração ainda não foram carregados.
        </Vazio>
      ) : (
        res.dados.map((p) => (
          // Sem e-mail na lista pública, como na de alunos.
          <PessoaEntrada
            key={p.id}
            acao={entrarProfessor}
            campo="professor_id"
            valor={p.id}
            nome={p.nome}
            detalhe={`${p.disciplina} · ${p.escola}`}
            icone={<IconeMateria nome={p.disciplina} />}
          />
        ))
      )}
    </div>
  );
}
