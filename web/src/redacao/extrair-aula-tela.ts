// V19 · Regras da tela /aulas/<id>/redacao (cliente). Puras: rodam no `node --test`.
// Interpretam as respostas das duas rotas e dizem o que falta antes de enviar.

import {
  MAX_BYTES_REDACAO,
  MAX_CARACTERES_REDACAO,
  MAX_CARACTERES_TEMA,
  MARCA_ILEGIVEL,
  MIN_CARACTERES_REDACAO,
  normalizarParagrafos,
  juntarParagrafos,
  type FonteExtracao,
} from "./extrair-aula";
import type { FonteCorrecao } from "./tipos";

export const TIPOS_ACEITOS = "image/jpeg,image/png,image/webp,application/pdf,text/plain,.txt";

export type Extraido = {
  tipo: "ok";
  texto: string;
  paragrafos: number;
  origem: "texto" | "imagem" | "pdf";
  fonte: FonteExtracao;
  ilegiveis: number;
};
export type FalhaTela = { tipo: "erro"; mensagem: string; codigo?: string; sessao?: boolean };

function objeto(v: unknown): Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function mensagemDoCorpo(corpo: Record<string, unknown>, status: number, padrao: string): string {
  for (const chave of ["mensagem", "detalhe", "erro"]) {
    const v = corpo[chave];
    // `erro` costuma ser código (snake_case): só serve se parecer frase.
    if (typeof v === "string" && v.trim() && (chave !== "erro" || /\s/.test(v))) return v.trim();
  }
  if (status === 413) return "O arquivo é grande demais (máximo de 3 MB).";
  if (status >= 500) return `${padrao} (erro ${status}).`;
  return padrao;
}

function falha(status: number, corpoBruto: unknown, padrao: string): FalhaTela {
  const corpo = objeto(corpoBruto);
  const codigo = typeof corpo.erro === "string" ? corpo.erro : undefined;
  return { tipo: "erro", mensagem: mensagemDoCorpo(corpo, status, padrao), codigo, sessao: status === 401 };
}

/** Confere o arquivo no navegador antes de subir (o servidor confere de novo pelos bytes). */
export function conferirArquivoLocal(arquivo: { size: number; type: string; name: string }): string | null {
  if (arquivo.size === 0) return "O arquivo está vazio.";
  if (arquivo.size > MAX_BYTES_REDACAO) return "O arquivo passa de 3 MB. Tire uma foto mais leve ou cole o texto.";
  if (/heic|heif/i.test(arquivo.type) || /\.(heic|heif)$/i.test(arquivo.name)) {
    return "Foto HEIC do iPhone: salve como JPG ou tire um print da foto.";
  }
  return null;
}

export function interpretarExtracao(status: number, corpoBruto: unknown): Extraido | FalhaTela {
  if (status !== 200) return falha(status, corpoBruto, "Não consegui ler o arquivo");
  const c = objeto(corpoBruto);
  const origem = c.tipo;
  const fonte = c.fonte;
  if (
    typeof c.texto !== "string" ||
    !c.texto.trim() ||
    (origem !== "texto" && origem !== "imagem" && origem !== "pdf") ||
    (fonte !== "arquivo_texto" && fonte !== "anthropic" && fonte !== "openai")
  ) {
    return { tipo: "erro", mensagem: "A leitura voltou num formato inesperado. Digite ou cole o texto." };
  }
  const texto = juntarParagrafos(normalizarParagrafos(c.texto));
  return {
    tipo: "ok",
    texto,
    paragrafos: normalizarParagrafos(texto).length,
    origem,
    fonte,
    ilegiveis: typeof c.ilegiveis === "number" && c.ilegiveis > 0 ? Math.round(c.ilegiveis) : 0,
  };
}

export type Enviado = { tipo: "ok"; id: string; entregue: boolean; fonte: FonteCorrecao };

const FONTES: ReadonlySet<string> = new Set(["tutoria", "simulada", "simulada_fallback"]);

/** Resposta do POST /api/aulas/<id>/redacao: {id, entregue, fonte} (contrato V19). */
export function interpretarEnvio(status: number, corpoBruto: unknown): Enviado | FalhaTela {
  if (status < 200 || status >= 300) return falha(status, corpoBruto, "Não consegui enviar a redação");
  const c = objeto(corpoBruto);
  if (typeof c.id !== "string" || !c.id || typeof c.entregue !== "boolean" || typeof c.fonte !== "string" || !FONTES.has(c.fonte)) {
    return { tipo: "erro", mensagem: "O envio voltou num formato inesperado. Avise o tutor na chamada." };
  }
  return { tipo: "ok", id: c.id, entregue: c.entregue, fonte: c.fonte as FonteCorrecao };
}

/** Fetch que nem chegou ao servidor (rede, timeout). */
export function mensagemDeRede(e: unknown, acao: "ler" | "enviar"): string {
  const nome = (e as Error)?.name;
  if (nome === "TimeoutError" || nome === "AbortError") {
    return acao === "ler" ? "A leitura demorou demais. Tente de novo ou digite o texto." : "O envio demorou demais. Confira sua conexão e tente de novo.";
  }
  return acao === "ler" ? "Sem conexão para ler o arquivo. Digite ou cole o texto." : "Sem conexão para enviar. Confira a internet e tente de novo.";
}

export interface Rascunho {
  tema: string;
  texto: string;
  /** O texto veio de leitura automática (foto ou PDF) e ainda não foi conferido. */
  veioDeLeitura: boolean;
  conferido: boolean;
}

/** O que falta para poder enviar. Vazio = pode enviar. */
export function pendencias(r: Rascunho): string[] {
  const lista: string[] = [];
  const tema = r.tema.trim();
  const texto = r.texto.trim();
  if (!tema) lista.push("Escreva o tema da proposta (copie da folha da proposta).");
  else if (tema.length > MAX_CARACTERES_TEMA) lista.push(`O tema passa de ${MAX_CARACTERES_TEMA} caracteres.`);
  if (texto.length < MIN_CARACTERES_REDACAO) lista.push("Escreva, cole ou envie o texto da redação.");
  else if (texto.length > MAX_CARACTERES_REDACAO) lista.push(`A redação passa de ${MAX_CARACTERES_REDACAO} caracteres.`);
  if (texto.includes(MARCA_ILEGIVEL)) lista.push(`Troque cada ${MARCA_ILEGIVEL} pela palavra que você escreveu.`);
  if (r.veioDeLeitura && !r.conferido) lista.push("Confira o texto lido com o seu original e marque que conferiu.");
  return lista;
}

/** Corpo do POST: parágrafos preservados, espaços sobrando fora. */
export function corpoDoEnvio(r: Pick<Rascunho, "tema" | "texto">): { tema: string; texto: string } {
  return { tema: r.tema.trim().replace(/\s+/g, " "), texto: juntarParagrafos(normalizarParagrafos(r.texto)) };
}

/** Aviso honesto sobre a correção recebida. Simulada não é avaliação individual. */
export function avisoDaFonte(fonte: FonteCorrecao): { titulo: string; detalhe: string } | null {
  if (fonte === "tutoria") return null;
  if (fonte === "simulada") {
    return {
      titulo: "Modo demonstração: a correção é simulada",
      detalhe: "O tutor usa sua redação para conversar, mas não há nota nem diagnóstico real desta versão.",
    };
  }
  return {
    titulo: "O corretor está fora do ar: a correção é simulada",
    detalhe: "O tutor revisa o texto com você, mas não há nota nem diagnóstico real. Dá para reenviar depois.",
  };
}

export const ROTULO_ORIGEM: Record<Extraido["origem"], string> = {
  texto: "arquivo de texto",
  imagem: "foto",
  pdf: "PDF",
};
