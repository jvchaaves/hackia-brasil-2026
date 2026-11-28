// T38 · Painel da turma: o que os alunos fazem com o tutor, visto pelo professor.
// Leitura enxuta (banco real ou dataset demo) → formato bruto comum → agregação pura.
// Cruzamento sem IA: palavras em comum (casefold, sem acento, sem stopwords).
import { connection } from "next/server";
import { supabaseServer } from "@/src/lib/supabase";
import { demoSemBanco } from "@/src/lib/demo";
import { ALUNOS, dataset } from "@/src/lib/demo/dados";
import { falha, ok, type Resultado } from "@/src/lib/tipos";
import { MARCA_PORTAL, SEPARADOR_RESUMO, cronogramaDemo } from "../dados";

const LIMITE_AULAS = 20;
const LIMITE_DUVIDAS = 30;
const LIMITE_PORTAL = 8;
const LIMITE_RESPOSTAS = 500;

interface Bruto {
  alunos: { id: string; nome: string }[];
  aulas: { id: string; aluno_id: string; disciplina_id: string | null; tema: string; estado: string; horario: string }[];
  duvidas: { aula_id: string; topico: string; nota: string }[];
  /** Em ordem cronológica (a última tentativa de cada questão é a que vale). */
  respostas: { aula_id: string; questao: string | number | null; correta: boolean | null }[];
  pontos: { aula_id: string; conteudo: unknown }[];
  portal: { id: string; data: string; topico: string; disciplina_id: string | null; professor: string | null }[];
}

/** Aula que aconteceu de fato (a mesma regra do /progresso). Marcada ou preparada ainda não conta como aula dada. */
const ESTADOS_COM_AULA = new Set(["em_andamento", "interrompida", "concluida", "entregue"]);
const ESTADOS_MARCADA = new Set(["solicitada", "agendada", "preparada", "aguardando_aluno"]);
/** Depois disso, aula que segue só marcada é tratada como não realizada. */
const TOLERANCIA_MARCADA_MS = 60 * 60 * 1000;

export interface AulaResumo {
  id: string;
  tema: string;
  estado: string;
  horario: string;
  disciplina_id: string | null;
  /** O horário passou e a aula não saiu do estado de espera. */
  naoRealizada: boolean;
}

export interface CartaoAluno {
  id: string;
  nome: string;
  aulas: AulaResumo[];
  /** Aulas que aconteceram. */
  totalAulas: number;
  /** Aulas marcadas que ainda não aconteceram. */
  marcadas: number;
  duvidas: { topico: string; nota: string }[];
  acertos: { corretas: number; total: number };
  pontos: { ponto: string; motivo: string; sugestao: string }[];
  ultimaAtividade: string | null;
}

export interface TopicoQuente {
  topico: string;
  vezes: number;
  alunos: string[];
}

export interface Cruzamento {
  id: string;
  data: string;
  titulo: string;
  resumo: string;
  disciplina_id: string | null;
  /** Quem registrou no portal, sem a marca ("Prof. Rita"). */
  professor: string;
  alunos: { nome: string; motivos: string[] }[];
}

export interface Painel {
  topicosQuentes: TopicoQuente[];
  cruzamentos: Cruzamento[];
  alunos: CartaoAluno[];
}

// ---- Leitura ----

async function lerBanco(turmaId: string, disciplinaId?: string): Promise<Bruto> {
  const db = supabaseServer();
  const erro = (tabela: string, e: { message: string }) => new Error(`${tabela}: ${e.message}`);

  let portalQ = db
    .from("cronograma_itens")
    .select("id, data, topico, disciplina_id, professor")
    .eq("turma_id", turmaId)
    .like("professor", `%${MARCA_PORTAL}`);
  if (disciplinaId) portalQ = portalQ.eq("disciplina_id", disciplinaId);
  const [alunosR, portalR] = await Promise.all([
    db.from("alunos").select("id, nome").eq("turma_id", turmaId).order("nome").limit(60),
    portalQ.order("data", { ascending: false }).limit(LIMITE_PORTAL),
  ]);
  if (alunosR.error) throw erro("alunos", alunosR.error);
  if (portalR.error) throw erro("cronograma_itens", portalR.error);
  const alunos = (alunosR.data ?? []) as Bruto["alunos"];
  const portal = (portalR.data ?? []) as Bruto["portal"];
  if (!alunos.length) return { alunos, aulas: [], duvidas: [], respostas: [], pontos: [], portal };

  let aulasQ = db
    .from("aulas")
    .select("id, aluno_id, disciplina_id, tema, estado, horario")
    .in(
      "aluno_id",
      alunos.map((a) => a.id),
    )
    .neq("estado", "cancelada");
  if (disciplinaId) aulasQ = aulasQ.eq("disciplina_id", disciplinaId);
  const aulasR = await aulasQ.order("horario", { ascending: false }).limit(LIMITE_AULAS);
  if (aulasR.error) throw erro("aulas", aulasR.error);
  const aulas = (aulasR.data ?? []) as Bruto["aulas"];
  const ids = aulas.map((a) => a.id);
  if (!ids.length) return { alunos, aulas, duvidas: [], respostas: [], pontos: [], portal };

  const [duvidasR, respostasR, pontosR] = await Promise.all([
    db.from("aula_duvidas").select("aula_id, topico, nota").in("aula_id", ids).order("criado_em", { ascending: false }).limit(LIMITE_DUVIDAS),
    db.from("exercicios_respostas").select("aula_id, questao, correta").in("aula_id", ids).order("criado_em", { ascending: false }).limit(LIMITE_RESPOSTAS),
    db.from("aula_artefatos").select("aula_id, conteudo").eq("tipo", "pontos_de_atencao").in("aula_id", ids).limit(LIMITE_AULAS),
  ]);
  if (duvidasR.error) throw erro("aula_duvidas", duvidasR.error);
  if (respostasR.error) throw erro("exercicios_respostas", respostasR.error);
  if (pontosR.error) throw erro("aula_artefatos", pontosR.error);
  return {
    alunos,
    aulas,
    duvidas: (duvidasR.data ?? []) as Bruto["duvidas"],
    respostas: ((respostasR.data ?? []) as Bruto["respostas"]).reverse(),
    pontos: (pontosR.data ?? []) as Bruto["pontos"],
    portal,
  };
}

function lerDemo(turmaId: string, disciplinaId?: string): Bruto {
  const d = dataset();
  const alunos = ALUNOS.filter((a) => a.turma_id === turmaId).map((a) => ({ id: a.id, nome: a.nome }));
  const doAluno = new Set(alunos.map((a) => a.id));
  const aulas = d.AULAS.filter(
    (a) => doAluno.has(a.aluno_id) && a.estado !== "cancelada" && (!disciplinaId || a.disciplina_id === disciplinaId),
  )
    .sort((a, b) => b.horario.localeCompare(a.horario))
    .slice(0, LIMITE_AULAS)
    .map((a) => ({ id: a.id, aluno_id: a.aluno_id, disciplina_id: a.disciplina_id, tema: a.tema ?? "", estado: a.estado, horario: a.horario }));
  const ids = new Set(aulas.map((a) => a.id));
  return {
    alunos,
    aulas,
    duvidas: d.DUVIDAS.filter((x) => ids.has(x.aula_id)).slice(0, LIMITE_DUVIDAS),
    respostas: d.RESPOSTAS.filter((x) => ids.has(x.aula_id)).map((x) => ({ aula_id: x.aula_id, questao: x.questao, correta: x.correta })),
    pontos: Object.entries(d.ARTEFATOS)
      .filter(([id]) => ids.has(id))
      .flatMap(([aula_id, arts]) => arts.filter((x) => x.tipo === "pontos_de_atencao").map((x) => ({ aula_id, conteudo: x.conteudo }))),
    // Itens do portal só existem se alguém registrou neste processo (memória, ver ../dados.ts).
    portal: cronogramaDemo()
      .filter(
        (c) =>
          c.turma_id === turmaId &&
          (c.professor ?? "").endsWith(MARCA_PORTAL) &&
          (!disciplinaId || c.disciplina_id === disciplinaId),
      )
      .sort((a, b) => b.data.localeCompare(a.data))
      .slice(0, LIMITE_PORTAL)
      .map((c) => ({ id: c.id, data: c.data, topico: c.topico, disciplina_id: c.disciplina_id, professor: c.professor ?? null })),
  };
}

/** T41: com `disciplinaId`, aulas, dúvidas, acertos e itens do portal ficam só dessa disciplina. */
export async function carregarPainel(turmaId: string, disciplinaId?: string): Promise<Resultado<Painel>> {
  try {
    if (demoSemBanco()) {
      await connection();
      return ok(montarPainel(lerDemo(turmaId, disciplinaId)));
    }
    return ok(montarPainel(await lerBanco(turmaId, disciplinaId)));
  } catch (e) {
    return falha(e);
  }
}

// ---- Cruzamento por palavras ----

const STOPWORDS = new Set(
  (
    "a o e é de da do das dos em no na nos nas um uma uns umas por para pra com sem que se ao aos à às " +
    "ou como mais menos muito pouco sobre entre até seu sua seus suas ele ela eles elas isso esse essa este esta " +
    "aula aulas hoje ontem mostrei mostrou expliquei explicou vimos fiz fez sala quadro desenho exercicio exercicios " +
    "revisao parte partes tipo tipos coisa nao sim ja tambem quando onde qual quais"
  ).split(/\s+/),
);

/** Palavras significativas: minúsculas, sem acento, sem stopwords, 3+ letras. */
export function palavras(texto: string): string[] {
  return texto
    .toLocaleLowerCase("pt-BR")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^a-z0-9]+/)
    .filter((p) => p.length >= 3 && !STOPWORDS.has(p));
}

/** Iguais, ou mesmo radical de 5+ letras (genética/genes não; meiose/meiótica sim). */
function parecidas(a: string, b: string): boolean {
  if (a === b) return true;
  return a.length >= 5 && b.length >= 5 && a.slice(0, 5) === b.slice(0, 5);
}

function relacionados(base: string[], texto: string): boolean {
  const outras = palavras(texto);
  return base.some((p) => outras.some((q) => parecidas(p, q)));
}

// ---- Agregação ----

function lerPontos(conteudo: unknown): CartaoAluno["pontos"] {
  const lista = (conteudo as { pontos?: unknown })?.pontos;
  if (!Array.isArray(lista)) return [];
  return lista
    .map((p) => p as Record<string, unknown>)
    .filter((p) => typeof p.ponto === "string")
    .map((p) => ({
      ponto: String(p.ponto),
      motivo: typeof p.motivo === "string" ? p.motivo : "",
      sugestao: typeof p.sugestao_proxima_aula === "string" ? p.sugestao_proxima_aula : "",
    }));
}

export function montarPainel(b: Bruto): Painel {
  const agora = Date.now();
  const instante = (iso: string | null) => (iso ? Date.parse(iso) || 0 : 0);
  const marcada = (a: { estado: string; horario: string }) => ESTADOS_MARCADA.has(a.estado) && instante(a.horario) > agora - TOLERANCIA_MARCADA_MS;
  const aulaPorId = new Map(b.aulas.map((a) => [a.id, a]));
  const nomePorAluno = new Map(b.alunos.map((a) => [a.id, a.nome]));
  const alunoDaAula = (aulaId: string) => aulaPorId.get(aulaId)?.aluno_id ?? "";

  // Tópicos quentes: dúvidas agrupadas por texto normalizado.
  const grupos = new Map<string, TopicoQuente & { ids: Set<string> }>();
  for (const d of b.duvidas) {
    const chave = d.topico.trim().toLocaleLowerCase("pt-BR");
    if (!chave) continue;
    const g = grupos.get(chave) ?? { topico: d.topico.trim(), vezes: 0, alunos: [], ids: new Set<string>() };
    g.vezes++;
    const aluno = alunoDaAula(d.aula_id);
    if (aluno && !g.ids.has(aluno)) {
      g.ids.add(aluno);
      g.alunos.push(nomePorAluno.get(aluno) ?? "Aluno");
    }
    grupos.set(chave, g);
  }
  const topicosQuentes = [...grupos.values()]
    .sort((x, y) => y.vezes - x.vezes || y.alunos.length - x.alunos.length || x.topico.localeCompare(y.topico))
    .slice(0, 10)
    .map(({ topico, vezes, alunos }) => ({ topico, vezes, alunos }));

  // Cruzamento: item do portal × temas de aula e dúvidas da mesma turma.
  const cruzamentos: Cruzamento[] = b.portal.map((item) => {
    const [titulo, ...resto] = item.topico.split(SEPARADOR_RESUMO);
    // Só o título: o resumo cita outros assuntos ("comparei com a mitose") e gera falso positivo.
    const base = palavras(titulo);
    const motivos = new Map<string, Set<string>>();
    const marcar = (alunoId: string, motivo: string) => {
      if (!alunoId) return;
      const m = motivos.get(alunoId) ?? new Set<string>();
      m.add(motivo);
      motivos.set(alunoId, m);
    };
    // Mesma disciplina quando as duas têm (evita "função" de biologia × matemática).
    const aulasDoAssunto = b.aulas.filter(
      (a) => !(item.disciplina_id && a.disciplina_id && item.disciplina_id !== a.disciplina_id) && relacionados(base, a.tema),
    );
    // Só aula que aconteceu vale como "revisou"; a marcada entra por último, com o rótulo dela.
    for (const a of aulasDoAssunto) if (ESTADOS_COM_AULA.has(a.estado)) marcar(a.aluno_id, `revisou: ${a.tema}`);
    for (const d of b.duvidas) {
      const aula = aulaPorId.get(d.aula_id);
      if (item.disciplina_id && aula?.disciplina_id && item.disciplina_id !== aula.disciplina_id) continue;
      if (relacionados(base, d.topico)) marcar(alunoDaAula(d.aula_id), `dúvida: ${d.topico}`);
    }
    for (const a of aulasDoAssunto) if (marcada(a)) marcar(a.aluno_id, `aula marcada: ${a.tema}`);
    return {
      id: item.id,
      data: item.data,
      titulo: titulo.trim(),
      resumo: resto.join(SEPARADOR_RESUMO).trim(),
      disciplina_id: item.disciplina_id,
      professor: (item.professor ?? "").replace(MARCA_PORTAL, "").trim(),
      alunos: [...motivos.entries()].map(([id, m]) => ({ nome: nomePorAluno.get(id) ?? "Aluno", motivos: [...m] })),
    };
  });

  // Cartão por aluno.
  const alunos: CartaoAluno[] = b.alunos.map((al) => {
    const aulas = b.aulas.filter((a) => a.aluno_id === al.id);
    const ids = new Set(aulas.map((a) => a.id));
    // Acertos como no /progresso: uma resposta por questão, a tentativa mais recente já corrigida.
    const ultimaPorQuestao = new Map<string, boolean>();
    for (const r of b.respostas) {
      if (ids.has(r.aula_id) && r.questao != null && typeof r.correta === "boolean") ultimaPorQuestao.set(`${r.aula_id}|${r.questao}`, r.correta);
    }
    const respostas = [...ultimaPorQuestao.values()];
    const dadas = aulas.filter((a) => ESTADOS_COM_AULA.has(a.estado));
    return {
      id: al.id,
      nome: al.nome,
      aulas: aulas.slice(0, 5).map(({ id, tema, estado, horario, disciplina_id }) => ({
        id,
        tema,
        estado,
        horario,
        disciplina_id,
        naoRealizada: ESTADOS_MARCADA.has(estado) && !marcada({ estado, horario }),
      })),
      totalAulas: dadas.length,
      marcadas: aulas.filter(marcada).length,
      duvidas: b.duvidas.filter((d) => ids.has(d.aula_id)).slice(0, 6).map(({ topico, nota }) => ({ topico, nota })),
      acertos: { corretas: respostas.filter(Boolean).length, total: respostas.length },
      pontos: b.pontos.filter((p) => ids.has(p.aula_id)).flatMap((p) => lerPontos(p.conteudo)).slice(0, 3),
      ultimaAtividade: dadas[0]?.horario ?? null,
    };
  });
  alunos.sort((x, y) => instante(y.ultimaAtividade) - instante(x.ultimaAtividade) || x.nome.localeCompare(y.nome));

  return { topicosQuentes, cruzamentos, alunos };
}
