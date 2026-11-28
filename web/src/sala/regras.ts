// Regras puras da sala do LiveKit (D08). Sem imports: os testes rodam direto no `node --test`.
// Token: POST /api/livekit/token {aula_id, papel} → {token, url}. Sala = aula_<aula_id>.

export const PAPEIS = ["mascote", "quadro", "aluno"] as const;
export type Papel = (typeof PAPEIS)[number];

/** Letras, números, `_` e `-`, até 64 caracteres (cabe um UUID e o `teste` das páginas de teste). */
const AULA_SEGURA = /^[A-Za-z0-9_-]{1,64}$/;

export type PedidoToken = { aula_id: string; papel: Papel };
export type ResultadoPedido = { ok: true; pedido: PedidoToken } | { ok: false; erro: string; mensagem: string };

export function validarPedidoToken(bruto: unknown): ResultadoPedido {
  if (typeof bruto !== "object" || bruto === null || Array.isArray(bruto)) {
    return { ok: false, erro: "corpo_invalido", mensagem: "Envie um JSON com aula_id e papel." };
  }
  const { aula_id, papel } = bruto as Record<string, unknown>;
  if (typeof aula_id !== "string" || !AULA_SEGURA.test(aula_id)) {
    return { ok: false, erro: "aula_id_invalido", mensagem: "aula_id precisa ter de 1 a 64 letras, números, _ ou -." };
  }
  if (typeof papel !== "string" || !PAPEIS.includes(papel as Papel)) {
    return { ok: false, erro: "papel_invalido", mensagem: `papel precisa ser um de: ${PAPEIS.join(", ")}.` };
  }
  return { ok: true, pedido: { aula_id, papel: papel as Papel } };
}

export const nomeDaSala = (aulaId: string) => `aula_${aulaId}`;
export const identidadeDe = (papel: Papel, aulaId: string) => `${papel}-${aulaId}`;

const NOMES: Record<Papel, string> = { mascote: "Tutor", quadro: "Quadro", aluno: "Aluno" };
export const nomeDe = (papel: Papel) => NOMES[papel];

/** Mascote e quadro são páginas do bot: token curto. O aluno pode ficar a aula inteira. */
export const validadeSegundos = (papel: Papel) => (papel === "aluno" ? 60 * 60 : 10 * 60);

export interface Permissoes {
  canPublish: boolean;
  canSubscribe: boolean;
  canPublishData: boolean;
}

/** `mascote` e `aluno` publicam e assinam; `quadro` só assina e recebe dados. */
export function permissoesDe(papel: Papel): Permissoes {
  return papel === "quadro"
    ? { canPublish: false, canSubscribe: true, canPublishData: false }
    : { canPublish: true, canSubscribe: true, canPublishData: true };
}

export type ConfigLiveKit =
  | { ok: true; url: string; apiKey: string; apiSecret: string }
  | { ok: false; faltando: string[] };

export function configLiveKit(env: Record<string, string | undefined>): ConfigLiveKit {
  const url = env.LIVEKIT_URL?.trim() ?? "";
  const apiKey = env.LIVEKIT_API_KEY?.trim() ?? "";
  const apiSecret = env.LIVEKIT_API_SECRET?.trim() ?? "";
  const faltando = [
    !url && "LIVEKIT_URL",
    !apiKey && "LIVEKIT_API_KEY",
    !apiSecret && "LIVEKIT_API_SECRET",
  ].filter((x): x is string => Boolean(x));
  return faltando.length ? { ok: false, faltando } : { ok: true, url, apiKey, apiSecret };
}

/** Payload do canal de dados → JSON quando der; senão o texto cru. */
export function decodificarMensagem(payload: Uint8Array): unknown {
  const texto = new TextDecoder().decode(payload);
  try {
    return JSON.parse(texto);
  } catch {
    return texto;
  }
}

/** Mensagem legível para a falha do microfone (nomes de MediaDeviceFailure do livekit-client). */
export function mensagemMicrofone(falha: string | undefined): string {
  switch (falha) {
    case "PermissionDenied":
      return "O navegador bloqueou o microfone. Clique no cadeado da barra de endereço, permita o microfone e entre de novo.";
    case "NotFound":
      return "Nenhum microfone encontrado. Conecte um e entre de novo.";
    case "DeviceInUse":
      return "O microfone está em uso por outro programa. Feche-o e entre de novo.";
    default:
      return "Não foi possível ligar o microfone. O tutor não vai te ouvir.";
  }
}
