import { comRetry, type OpcoesRetry } from "@/src/chamada/recall";
import { meetingUrlValida } from "@/src/chamada/protecao";

// Sala do Meet aberta (D27): o espaço é criado pela Meet REST API com `accessType: OPEN`,
// então quem tem o link entra sem pedir para participar. É isso que deixa o bot do Recall
// entrar sozinho. O Meet que o Calendar cria tem sala de espera e alguém precisa admitir.

export const MEET_SPACES_URL = "https://meet.googleapis.com/v2/spaces";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const TEMPO_LIMITE_MS = 8000;

export interface OpcoesMeet {
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  retry?: OpcoesRetry;
}

/**
 * Cria um espaço do Meet aberto e devolve o `meetingUri`. Nunca lança: sem
 * GOOGLE_MEET_REFRESH_TOKEN ou com a API fora, devolve null e o Calendar cria o Meet comum.
 */
export async function criarEspacoAberto(opcoes: OpcoesMeet = {}): Promise<string | null> {
  const { env = process.env, fetch: f = fetch, retry } = opcoes;
  const client_id = env.GOOGLE_CALENDAR_CLIENT_ID;
  const client_secret = env.GOOGLE_CALENDAR_CLIENT_SECRET;
  const refresh_token = env.GOOGLE_MEET_REFRESH_TOKEN;
  if (!client_id || !client_secret || !refresh_token) {
    console.warn("[meet] sem GOOGLE_MEET_REFRESH_TOKEN: a aula usa o Meet do Calendar, com sala de espera");
    return null;
  }

  try {
    const token = await comRetry(() => f(TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({ client_id, client_secret, refresh_token, grant_type: "refresh_token" }),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    }), retry);
    if (!token.ok) throw new Error(`token HTTP ${token.status}`);
    const { access_token } = (await token.json()) as { access_token?: string };
    if (!access_token) throw new Error("token sem access_token");

    const resposta = await comRetry(() => f(MEET_SPACES_URL, {
      method: "POST",
      headers: { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ config: { accessType: "OPEN", entryPointAccess: "ALL" } }),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    }), retry);
    if (!resposta.ok) throw new Error(`spaces HTTP ${resposta.status}`);
    const espaco = (await resposta.json()) as { meetingUri?: string };
    if (!espaco.meetingUri || !meetingUrlValida(espaco.meetingUri)) throw new Error("resposta sem meetingUri do Meet");
    return espaco.meetingUri;
  } catch (erro) {
    console.warn(`[meet] espaço aberto falhou, a aula usa o Meet do Calendar: ${erro instanceof Error ? erro.message : erro}`);
    return null;
  }
}
