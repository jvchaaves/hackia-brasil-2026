import { meetingUrlValida } from "@/src/chamada/protecao";
import { criarEspacoAberto } from "./meet";

type EntradaSala = {
  aulaId: string;
  tema: string;
  inicio: Date;
  fim: Date;
  emailAluno: string;
};

export interface SalaDeAula {
  criar(entrada: EntradaSala): Promise<{ id: string; link: string }>;
  cancelar(aulaId: string, eventoId?: string): Promise<void>;
  remarcar(aulaId: string, inicio: Date, fim: Date, eventoId?: string): Promise<void>;
}

export class ErroCalendario extends Error {
  constructor(message: string, readonly retentar: boolean, readonly eventoId?: string) {
    super(message);
  }
}

type EventoGoogle = {
  id: string;
  location?: string;
  hangoutLink?: string;
  conferenceData?: {
    createRequest?: { status?: { statusCode?: "pending" | "success" | "failure" } };
    entryPoints?: Array<{ entryPointType: string; uri: string }>;
  };
};

async function requisicao(url: string, init: RequestInit = {}): Promise<Response> {
  try {
    return await fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(8000) });
  } catch {
    throw new ErroCalendario("Google Calendar indisponível", true);
  }
}

async function token(): Promise<string> {
  const client_id = process.env.GOOGLE_CALENDAR_CLIENT_ID;
  const client_secret = process.env.GOOGLE_CALENDAR_CLIENT_SECRET;
  const refresh_token = process.env.GOOGLE_CALENDAR_REFRESH_TOKEN;
  if (!client_id || !client_secret || !refresh_token) {
    throw new ErroCalendario("Credenciais do Google Calendar ausentes", false);
  }

  const resposta = await requisicao("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id, client_secret, refresh_token, grant_type: "refresh_token" }),
  });
  if (!resposta.ok) {
    throw new ErroCalendario("Falha na autorização do Google Calendar", resposta.status === 429 || resposta.status >= 500);
  }
  const dados = (await resposta.json()) as { access_token?: string };
  if (!dados.access_token) throw new ErroCalendario("Token do Google Calendar ausente", true);
  return dados.access_token;
}

function eventosUrl(): string {
  const calendario = encodeURIComponent(process.env.GOOGLE_CALENDAR_ID || "primary");
  return `https://www.googleapis.com/calendar/v3/calendars/${calendario}/events`;
}

function idDoEvento(aulaId: string): string {
  // IDs de eventos aceitam caracteres base32hex. Repetir a operação usa o mesmo evento.
  return aulaId.replaceAll("-", "").toLowerCase();
}

async function carregarEvento(resposta: Response): Promise<EventoGoogle> {
  if (!resposta.ok) {
    const retentar = [403, 404, 409, 429].includes(resposta.status) || resposta.status >= 500;
    throw new ErroCalendario(`Google Calendar retornou HTTP ${resposta.status}`, retentar);
  }
  return (await resposta.json()) as EventoGoogle;
}

export const googleCalendar: SalaDeAula = {
  async criar({ aulaId, tema, inicio, fim, emailAluno }) {
    const id = idDoEvento(aulaId);
    const url = eventosUrl();
    const headers = { Authorization: `Bearer ${await token()}` };
    // D27: Meet aberto (sem sala de espera) no local do evento; sem ele, o Meet do próprio Calendar.
    const salaAberta = await criarEspacoAberto();
    const sala = salaAberta
      ? { location: salaAberta, description: `Aula com o Sápio. Entre pelo link: ${salaAberta}` }
      : { conferenceData: { createRequest: { requestId: id, conferenceSolutionKey: { type: "hangoutsMeet" } } } };
    const resposta = await requisicao(`${url}?${salaAberta ? "" : "conferenceDataVersion=1&"}sendUpdates=all`, {
      method: "POST",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        summary: `Reforço · ${tema}`,
        start: { dateTime: inicio.toISOString() },
        end: { dateTime: fim.toISOString() },
        attendees: [{ email: emailAluno }],
        ...sala,
      }),
    });

    const ler = async () => carregarEvento(await requisicao(`${url}/${id}`, { headers }));
    let evento = resposta.status === 409 ? await ler() : await carregarEvento(resposta);
    // O Google pode criar o evento antes de disponibilizar o link da chamada.
    for (const atraso of [600, 1200, null]) {
      const link = (evento.location && meetingUrlValida(evento.location) ? evento.location : undefined)
        ?? evento.hangoutLink
        ?? evento.conferenceData?.entryPoints?.find(({ entryPointType }) => entryPointType === "video")?.uri;
      if (link) return { id: evento.id, link };
      if (evento.conferenceData?.createRequest?.status?.statusCode === "failure") {
        throw new ErroCalendario("O Google não criou a conferência Meet", false, evento.id);
      }
      if (atraso === null) break;
      await new Promise((resolve) => setTimeout(resolve, atraso));
      evento = await ler();
    }
    throw new ErroCalendario("O Google Meet ainda está preparando o link", true);
  },

  async cancelar(aulaId, eventoId) {
    const id = encodeURIComponent(eventoId ?? idDoEvento(aulaId));
    const resposta = await requisicao(`${eventosUrl()}/${id}?sendUpdates=all`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${await token()}` },
    });
    if (!resposta.ok && ![404, 410].includes(resposta.status)) {
      throw new ErroCalendario(`Falha ao cancelar o evento no Google Calendar (HTTP ${resposta.status})`, true);
    }
  },

  async remarcar(aulaId, inicio, fim, eventoId) {
    const id = encodeURIComponent(eventoId ?? idDoEvento(aulaId));
    const resposta = await requisicao(`${eventosUrl()}/${id}?conferenceDataVersion=1&sendUpdates=all`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${await token()}`, "Content-Type": "application/json" },
      body: JSON.stringify({ start: { dateTime: inicio.toISOString() }, end: { dateTime: fim.toISOString() } }),
    });
    if (!resposta.ok) {
      throw new ErroCalendario(`Falha ao remarcar o evento no Google Calendar (HTTP ${resposta.status})`, true);
    }
  },
};
