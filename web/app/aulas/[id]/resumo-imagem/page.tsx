import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { Suspense } from "react";
import { ArrowLeft } from "lucide-react";
import { Carregando, Erro, Vazio } from "@/src/components/estado";
import { BotaoBaixarResumo } from "@/src/components/aula/baixar-resumo";
import { normalizarExercicios, normalizarPontos, normalizarResumo, normalizarTopicos } from "@/src/components/aula/artefatos";
import { buscarDisciplina } from "@/src/components/aula/dados";
import {
  dataPorExtenso,
  folhasMaisDensas,
  proximaTarefa,
  topicosDoCartao,
  type Credencial,
  type MotivoResumoNegado,
} from "@/src/components/aula/resumo-imagem";
import { lerResumo } from "@/src/components/aula/resumo-imagem-banco";
import { exigirAlunoId } from "@/src/lib/sessao";
import { reconstruirCaderno } from "@/src/quadro/caderno";
import type { EstadoQuadro } from "@/src/quadro/tipos";
import { CartaoEstado, CartaoResumo, type DadosCartao } from "./cartao";
import { PreviaCartao } from "./previa";
import "./resumo.css";

// D25 · Cartão de resumo da aula, 1080×1350, para baixar ou o worker do WhatsApp fotografar.
// Acesso: sessão do aluno (dono + aula entregue, como o caderno) OU `?t=` assinado com o papel `resumo`
// (worker sem cookie). Com `t` ou `?embutido=1` sai só o cartão, sem nada em volta, no canto 0,0.
// Lê cookie/searchParams: resposta dinâmica, nada em "use cache".

export const metadata: Metadata = {
  title: "Resumo da aula",
  robots: { index: false, follow: false },
};

type Params = Promise<{ id: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

export default function ResumoImagemPage({ params, searchParams }: { params: Params; searchParams: Busca }) {
  return (
    <Suspense fallback={<Carregando texto="Montando o resumo…" />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}

const NEGADO: Record<MotivoResumoNegado, string> = {
  nao_encontrada: "Aula não encontrada",
  outro_aluno: "Esse resumo não é seu",
  nao_entregue: "O resumo aparece quando o material da aula for entregue",
  nao_configurado: "Link de resumo desativado neste servidor",
  assinatura_invalida: "Link de resumo inválido",
  assinatura_expirada: "Link de resumo expirado",
};

function folhas(eventos: unknown[]): EstadoQuadro[] {
  try {
    const lista = reconstruirCaderno(eventos);
    return Array.isArray(lista) ? lista : [];
  } catch {
    return []; // o cartão sai sem miniaturas; o caderno mostra o erro com detalhe
  }
}

/** Link do caderno no rodapé: URL_PUBLICA do servidor; sem ela, o host desta requisição. Sem protocolo. */
async function linkDoCaderno(aulaId: string): Promise<string> {
  let origem = "";
  try {
    if (process.env.URL_PUBLICA) origem = new URL(process.env.URL_PUBLICA).host;
  } catch {
    origem = "";
  }
  if (!origem) origem = (await headers()).get("host") ?? "";
  return `${origem}/aulas/${aulaId}/caderno`;
}

const slug = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "aula";

async function Conteudo({ params, searchParams }: { params: Params; searchParams: Busca }) {
  const { id } = await params;
  const sp = await searchParams;
  const t = typeof sp.t === "string" ? sp.t : undefined;
  const soCartao = t !== undefined || sp.embutido === "1";

  // Com `t` na URL só a assinatura vale (não cai para o cookie): o worker não tem sessão.
  const credencial: Credencial = t !== undefined ? { tipo: "assinatura", t } : { tipo: "sessao", alunoId: await exigirAlunoId() };
  const res = await lerResumo(id, credencial);

  const moldura = (cartao: React.ReactNode, ferramentas?: React.ReactNode) =>
    soCartao ? (
      cartao
    ) : (
      <main id="conteudo" className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-5 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3 print:hidden" data-resumo-ferramentas>
          <Link href={`/aulas/${id}/caderno`} className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-4" aria-hidden /> Voltar para o caderno
          </Link>
          {ferramentas}
        </div>
        {cartao}
      </main>
    );

  if (res.tipo === "erro") {
    const titulo = res.etapa === "aula" ? "Não foi possível carregar a aula" : "Não foi possível carregar o material da aula";
    return soCartao ? <CartaoEstado estado="erro" titulo={titulo} /> : moldura(<Erro titulo={titulo} detalhe={res.erro} />);
  }
  if (res.tipo === "negado") {
    const titulo = NEGADO[res.motivo];
    return soCartao ? <CartaoEstado estado="negado" titulo={titulo} /> : moldura(<Vazio titulo={titulo} />);
  }

  const { aula, artefatos, eventos } = res;
  const disciplinaRes = await buscarDisciplina(aula.disciplina_id);
  const materia = disciplinaRes.ok ? disciplinaRes.dados : null;
  const resumo = normalizarResumo(artefatos.get("resumo"));
  const dados: DadosCartao = {
    titulo: aula.tema ?? resumo?.titulo ?? materia ?? "Aula",
    materia,
    data: dataPorExtenso(aula.horario),
    topicos: topicosDoCartao(normalizarTopicos(artefatos.get("topicos")), resumo),
    folhas: folhasMaisDensas(folhas(eventos)),
    tarefa: proximaTarefa(normalizarExercicios(artefatos.get("exercicios")), normalizarPontos(artefatos.get("pontos_de_atencao"))),
    link: await linkDoCaderno(aula.id),
  };
  const cartao = <CartaoResumo dados={dados} />;

  return moldura(
    soCartao ? cartao : <PreviaCartao>{cartao}</PreviaCartao>,
    <BotaoBaixarResumo aulaId={aula.id} nomeArquivo={`resumo-${slug(dados.titulo)}.jpg`} />,
  );
}
