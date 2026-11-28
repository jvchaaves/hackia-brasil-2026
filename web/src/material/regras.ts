// V17 · Regras puras do material (prova ou lista) que o aluno envia para o tutor.
// Só depende do zod: os testes rodam direto no `node --test`.

import { z } from "zod";

export const TIPOS_ACEITOS = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
export type TipoMaterial = (typeof TIPOS_ACEITOS)[number];

export const LIMITE_BYTES = 10 * 1024 * 1024;
export const MAX_QUESTOES = 20;
export const MAX_TITULO = 200;
export const MAX_ENUNCIADO = 4000;
export const MAX_ALTERNATIVAS = 10;
export const MAX_ALTERNATIVA = 600;

/** Canal de dados da sala LiveKit (`aula_<id>`), entrega confiável. */
export const TOPICO_MATERIAL = "material";
export const LIMITE_PACOTE = 12 * 1024;

export interface Questao {
  numero: number;
  enunciado: string;
  alternativas?: string[];
  tem_figura: boolean;
}

export interface Material {
  titulo: string;
  disciplina?: string;
  questoes: Questao[];
}

export interface PacoteMaterial {
  tipo: "material";
  id: string;
  parte: number;
  total: number;
  titulo: string;
  questoes: Questao[];
}

// ---- Arquivo ----

/** Tipo pelo conteúdo (assinatura dos primeiros bytes), não pelo nome nem pelo que o navegador disse. */
export function detectarTipo(inicio: Uint8Array): TipoMaterial | null {
  const b = inicio;
  const ascii = (de: number, ate: number) => String.fromCharCode(...b.subarray(de, ate));
  if (b.length >= 5 && ascii(0, 5) === "%PDF-") return "application/pdf";
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === "PNG" && b[4] === 0x0d && b[5] === 0x0a) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

export type ResultadoArquivo =
  | { ok: true; tipo: TipoMaterial }
  | { ok: false; status: 400 | 413 | 415; erro: string; mensagem: string };

/**
 * Valida tamanho e tipo. O tipo vale pelo conteúdo: uma foto `.jpg` que o celular
 * mandou como `image/png` passa; um `.txt` renomeado para `.pdf` não passa.
 */
export function validarArquivo(arq: { tamanho: number; inicio: Uint8Array }): ResultadoArquivo {
  if (!Number.isFinite(arq.tamanho) || arq.tamanho <= 0) {
    return { ok: false, status: 400, erro: "arquivo_vazio", mensagem: "O arquivo chegou vazio. Escolha a prova de novo." };
  }
  if (arq.tamanho > LIMITE_BYTES) {
    return { ok: false, status: 413, erro: "arquivo_grande", mensagem: "O arquivo passa de 10 MB. Mande uma foto menor ou só as páginas das questões." };
  }
  const tipo = detectarTipo(arq.inicio);
  if (!tipo) {
    return {
      ok: false,
      status: 415,
      erro: "tipo_nao_aceito",
      mensagem: "Aceito só PDF ou foto (PNG, JPEG ou WEBP).",
    };
  }
  return { ok: true, tipo };
}

// ---- Saída da IA ----

// Sem .min/.max e sem opcionais: a saída estruturada do Claude rejeita restrições de tamanho
// (ver src/ia/preparador.ts). "" e [] valem "ausente"; os limites são aplicados em normalizarMaterial.
export const MaterialIA = z.object({
  titulo: z.string(),
  disciplina: z.string(),
  questoes: z.array(
    z.object({
      numero: z.number(),
      enunciado: z.string(),
      alternativas: z.array(z.string()),
      tem_figura: z.boolean(),
    }),
  ),
});

const cortar = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
const limpar = (s: string) => s.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").trim();

/** Valida o que veio da IA e devolve o material do contrato; lixo ou nenhuma questão → null. */
export function normalizarMaterial(bruto: unknown): Material | null {
  const r = MaterialIA.safeParse(bruto);
  if (!r.success) return null;
  const questoes: Questao[] = [];
  for (const q of r.data.questoes) {
    if (questoes.length >= MAX_QUESTOES) break;
    const enunciado = cortar(limpar(q.enunciado), MAX_ENUNCIADO);
    if (!enunciado) continue;
    const alternativas = q.alternativas
      .map((a) => cortar(limpar(a), MAX_ALTERNATIVA))
      .filter(Boolean)
      .slice(0, MAX_ALTERNATIVAS);
    const numero = Number.isFinite(q.numero) && q.numero >= 1 ? Math.round(q.numero) : questoes.length + 1;
    questoes.push({ numero, enunciado, ...(alternativas.length ? { alternativas } : {}), tem_figura: q.tem_figura });
  }
  if (questoes.length === 0) return null;
  const disciplina = cortar(limpar(r.data.disciplina), 80);
  return {
    titulo: cortar(limpar(r.data.titulo), MAX_TITULO) || "Material da aula",
    ...(disciplina ? { disciplina } : {}),
    questoes,
  };
}

// ---- Pacotes para a sala ----

const enc = new TextEncoder();
export const bytesDe = (obj: unknown) => enc.encode(JSON.stringify(obj)).length;

/** Encolhe uma questão até caber sozinha num pacote (enunciado gigante ou alternativas longas). */
function caber(q: Questao, base: Omit<PacoteMaterial, "questoes">, limite: number): Questao {
  let atual = q;
  let max = q.enunciado.length;
  while (bytesDe({ ...base, questoes: [atual] }) > limite && max > 20) {
    max = Math.floor(max / 2);
    atual = {
      ...atual,
      enunciado: cortar(q.enunciado, max),
      ...(q.alternativas ? { alternativas: q.alternativas.map((a) => cortar(a, Math.max(20, Math.floor(max / 4)))) } : {}),
    };
  }
  return atual;
}

/**
 * Divide o material em pacotes JSON de no máximo `limite` bytes cada, para o
 * `sendData` do LiveKit. As questões vão inteiras e em ordem; o título repete em todos.
 */
export function dividirEmPacotes(material: Material, id: string, limite = LIMITE_PACOTE): PacoteMaterial[] {
  // Mede com parte/total de 2 dígitos (≤ 20 questões → ≤ 20 pacotes): o número final nunca é maior.
  const base = { tipo: "material" as const, id, parte: 99, total: 99, titulo: cortar(material.titulo, MAX_TITULO) };
  const grupos: Questao[][] = [];
  let grupo: Questao[] = [];
  for (const original of material.questoes) {
    const q = caber(original, base, limite);
    if (grupo.length && bytesDe({ ...base, questoes: [...grupo, q] }) > limite) {
      grupos.push(grupo);
      grupo = [];
    }
    grupo.push(q);
  }
  if (grupo.length || grupos.length === 0) grupos.push(grupo);
  return grupos.map((questoes, i) => ({ ...base, parte: i + 1, total: grupos.length, questoes }));
}
