import {
  COMPETENCIAS,
  ErroRedacao,
  type CompetenciaCorrecao,
  type CorrecaoRedacao,
  type CorretorRedacao,
  type EntradaOcr,
  type NumeroCompetencia,
} from "./tipos";

// Implementação TutorIA (D04, spec 07): chama a API externa por HTTP sem TLS e
// sem auth, só do servidor. Nada do código do TutorIA é copiado — só o contrato:
//   POST $TUTORIA_URL/redacao/correcao    {essay_theme, essay_text | image_base64}
//   POST $TUTORIA_URL/redacao/extract-ocr {essay_theme, image_base64} -> {ocr_text}
// Resposta: {competencias: {"1".."5": {nota, comentario}}, pontuacao_total,
//            feedback_geral, referencial_teorico} — formato exato das
// competências confirmado na 1ª chamada real; normalizar() cobre variações.

const TIMEOUT_MS = 120_000; // são 5 agentes internos, um por competência

function urlBase(): string {
  const url = process.env.TUTORIA_URL;
  if (!url?.trim()) {
    throw new ErroRedacao("TUTORIA_URL não configurada", false);
  }
  return url.trim().replace(/\/+$/, "");
}

/** Retentável: erro de rede/timeout, 408, 409, 429 e 5xx. 4xx comum não retenta. */
function statusRetentavel(status: number | undefined): boolean {
  if (status === undefined) return true;
  return status === 408 || status === 409 || status === 429 || status >= 500;
}

/** Remove o prefixo `data:image/...;base64,` se vier de FileReader.readAsDataURL. */
function limparBase64(valor: string): string {
  const i = valor.indexOf("base64,");
  return i >= 0 ? valor.slice(i + "base64,".length) : valor;
}

/** Redirecionamento recusado pelo `redirect: "error"` (undici: TypeError com causa "unexpected redirect"). */
function foiRedirecionamento(e: unknown): boolean {
  const causa = (e as { cause?: { message?: unknown } })?.cause?.message;
  return typeof causa === "string" && /redirect/i.test(causa);
}

// Logs e erros nunca levam o corpo que o TutorIA devolveu: ele pode ecoar a redação do aluno.
async function postJson(caminho: string, corpo: unknown): Promise<unknown> {
  let resp: Response;
  try {
    resp = await fetch(`${urlBase()}${caminho}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify(corpo),
      // Nunca seguir redirecionamento: um 30x de https para http reenviaria a redação em claro.
      redirect: "error",
    });
  } catch (e) {
    if (foiRedirecionamento(e)) {
      throw new ErroRedacao(`TutorIA${caminho} tentou redirecionar; recusado`, false);
    }
    throw new ErroRedacao(
      `falha de rede/timeout ao chamar TutorIA${caminho}: ${(e as Error)?.message ?? e}`,
      true,
    );
  }
  if (!resp.ok) {
    await resp.body?.cancel().catch(() => undefined);
    throw new ErroRedacao(
      `TutorIA${caminho} respondeu ${resp.status}`,
      statusRetentavel(resp.status),
    );
  }
  try {
    return await resp.json();
  } catch {
    // Sem `cause`: a mensagem do JSON.parse cita um trecho do corpo recebido.
    throw new ErroRedacao(`resposta de TutorIA${caminho} não é JSON`, false);
  }
}

function registro(v: unknown): Record<string, unknown> | undefined {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;
}

function numero(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) {
    return Number(v);
  }
  return undefined;
}

function texto(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function limitar(v: number, max: number): number {
  return Math.max(0, Math.min(max, Math.round(v)));
}

/** Acha a competência `n` no objeto bruto, tolerando variações de formato. */
function competenciaBruta(
  bruto: Record<string, unknown>,
  n: NumeroCompetencia,
): Record<string, unknown> | undefined {
  const comps = bruto.competencias;
  if (Array.isArray(comps)) {
    const porNumero = comps.find(
      (c) => numero(registro(c)?.numero ?? registro(c)?.competencia) === Number(n),
    );
    return registro(porNumero) ?? registro(comps[Number(n) - 1]);
  }
  const mapa = registro(comps);
  if (mapa) {
    return (
      registro(mapa[n]) ??
      registro(mapa[`competencia_${n}`]) ??
      registro(mapa[`competencia${n}`])
    );
  }
  return (
    registro(bruto[`competencia_${n}`]) ?? registro(bruto[`competencia${n}`])
  );
}

function normalizarCompetencia(
  bruta: Record<string, unknown> | undefined,
): CompetenciaCorrecao {
  const nota = numero(
    bruta?.nota ?? bruta?.score ?? bruta?.pontuacao ?? bruta?.grade,
  );
  return {
    nota: limitar(nota ?? 0, 200),
    comentario:
      texto(bruta?.comentario) ??
      texto(bruta?.feedback) ??
      texto(bruta?.justificativa) ??
      texto(bruta?.comment) ??
      "",
  };
}

/**
 * Normaliza a resposta do TutorIA para CorrecaoRedacao (sem `fonte`).
 * Aceita envelope ({data|correcao|result: {...}}) e variações de nome de campo.
 * Lança ErroRedacao não retentável se nada reconhecível vier na resposta.
 */
export function normalizarCorrecao(bruto: unknown): Omit<CorrecaoRedacao, "fonte"> {
  let raiz = registro(bruto);
  for (const chave of ["correcao", "resultado", "data", "result"]) {
    if (raiz?.competencias === undefined && registro(raiz?.[chave])) {
      raiz = registro(raiz?.[chave]);
    }
  }
  if (!raiz) {
    throw new ErroRedacao("resposta do TutorIA fora do contrato", false);
  }

  const competencias = {} as Record<NumeroCompetencia, CompetenciaCorrecao>;
  for (const n of COMPETENCIAS) {
    competencias[n] = normalizarCompetencia(competenciaBruta(raiz, n));
  }

  const soma = COMPETENCIAS.reduce((acc, n) => acc + competencias[n].nota, 0);
  const temCompetencia = COMPETENCIAS.some(
    (n) => competencias[n].nota > 0 || competencias[n].comentario !== "",
  );
  const totalBruto = numero(
    raiz.pontuacao_total ?? raiz.nota_total ?? raiz.total ?? raiz.score,
  );
  if (!temCompetencia && totalBruto === undefined) {
    throw new ErroRedacao(
      "resposta do TutorIA sem competências nem pontuação",
      false,
    );
  }

  return {
    competencias,
    pontuacao_total: limitar(totalBruto ?? soma, 1000),
    feedback_geral:
      texto(raiz.feedback_geral) ??
      texto(raiz.feedback) ??
      texto(raiz.comentario_geral) ??
      "",
    referencial_teorico: raiz.referencial_teorico ?? raiz.referencial,
    ocr_text: texto(raiz.ocr_text) ?? texto(raiz.ocr),
  };
}

export const tutoria: CorretorRedacao = {
  nome: "tutoria",

  async corrigir(entrada) {
    const corpo = entrada.imagem_base64
      ? { essay_theme: entrada.tema, image_base64: limparBase64(entrada.imagem_base64) }
      : { essay_theme: entrada.tema, essay_text: entrada.texto ?? "" };
    const bruto = await postJson("/redacao/correcao", corpo);
    const correcao = normalizarCorrecao(bruto);

    // Se a correção não trouxe o texto lido e a entrada foi foto, tenta o
    // endpoint de OCR uma vez (melhor esforço — falhar não derruba a correção).
    let ocrText = correcao.ocr_text;
    if (!ocrText && entrada.imagem_base64) {
      try {
        ocrText = await this.extrairOcr!({
          tema: entrada.tema,
          imagem_base64: entrada.imagem_base64,
        });
      } catch (e) {
        console.warn(
          `[redacao] extract-ocr falhou (seguindo sem o texto lido): ${(e as Error)?.message ?? e}`,
        );
      }
    }
    return { ...correcao, ocr_text: ocrText, fonte: "tutoria" };
  },

  async extrairOcr(entrada: EntradaOcr) {
    const bruto = await postJson("/redacao/extract-ocr", {
      essay_theme: entrada.tema,
      image_base64: limparBase64(entrada.imagem_base64),
    });
    const raiz = registro(bruto);
    const ocr =
      texto(raiz?.ocr_text) ?? texto(raiz?.texto) ?? texto(raiz?.text) ?? "";
    if (!ocr) {
      throw new ErroRedacao("extract-ocr respondeu sem ocr_text", false);
    }
    return ocr;
  },
};
