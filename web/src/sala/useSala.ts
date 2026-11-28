"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConnectionState,
  createAudioAnalyser,
  MediaDeviceFailure,
  Room,
  RoomEvent,
  Track,
  type Participant,
  type RemoteAudioTrack,
  type RemoteParticipant,
  type RemoteTrack,
} from "livekit-client";
import { criarMedidorBoca } from "../mascote/boca";
import { DO_AGENTE_LIVEKIT, validarEventoCenario, validarEventoMascote, type EstadoMascote, type Fundo } from "../mascote/tipos";
import { aceitarDadosDe, decodificarMensagem, mensagemMicrofone, type Papel } from "./regras";

export type EstadoConexao = "desconectado" | "conectando" | "conectado" | "reconectando" | "erro";

export interface MensagemSala {
  n: number;
  topico: string;
  de: string;
  dados: unknown;
  instante: number;
}

interface Opcoes {
  aula: string;
  papel: Papel;
  /** Chamado a cada mensagem do tópico `quadro` (D08/D15), já decodificada. */
  aoQuadro?: (evento: unknown) => void;
  /** Entra sozinho ao montar (páginas do bot). Na página de teste, false: entra pelo botão. */
  autoConectar?: boolean;
}

const ATRIBUTO_ESTADO = "lk.agent.state";
const MAX_MENSAGENS = 30;
const PRODUCAO = process.env.NODE_ENV === "production";

/** Assinatura `t` que o orquestrador põe na URL das páginas do bot (/tutor e /quadro). */
function assinaturaDaPagina(): string | undefined {
  if (typeof window === "undefined") return undefined;
  return new URLSearchParams(window.location.search).get("t") || undefined;
}

/** Tira da página os <audio> que o attach() criou (marcados com data-sala-audio). */
function removerAudios() {
  document.querySelectorAll("[data-sala-audio]").forEach((el) => el.remove());
}

async function desligar(room: Room) {
  await room.disconnect();
  removerAudios();
}

/**
 * Cliente da sala `aula_<aula>` do LiveKit: pede o token, conecta, publica o microfone (aluno e mascote),
 * toca a voz do agente e expõe o que as páginas precisam (estado do agente, faixa para a boca, dados).
 * O quadro só assina dados: não toca áudio nem assina faixas.
 */
export function useSala({ aula, papel, aoQuadro, autoConectar = false }: Opcoes) {
  const [conexao, setConexao] = useState<EstadoConexao>("desconectado");
  const [erro, setErro] = useState<string | null>(null);
  const [erroMicrofone, setErroMicrofone] = useState<string | null>(null);
  const [microfoneLigado, setMicrofoneLigado] = useState(false);
  const [audioBloqueado, setAudioBloqueado] = useState(false);
  const [agentePresente, setAgentePresente] = useState(false);
  /** Valor cru do atributo `lk.agent.state` (idle | initializing | listening | thinking | speaking). */
  const [estadoAgente, setEstadoAgente] = useState<string | null>(null);
  /** O que vale para o mascote: o último entre o tópico `mascote` e o `lk.agent.state`. */
  const [estadoMascote, setEstadoMascote] = useState<EstadoMascote>("parado");
  /** Último `{ tipo: "cenario", fundo }` do tópico `mascote`; null até o agente mandar (vale o `?fundo=`). */
  const [cenario, setCenario] = useState<Fundo | null>(null);
  const [faixaAgente, setFaixaAgente] = useState<RemoteAudioTrack | null>(null);
  const [medirBoca, setMedirBoca] = useState<(() => number) | undefined>();
  const [mensagens, setMensagens] = useState<MensagemSala[]>([]);

  const sala = useRef<Room | null>(null);
  const geracao = useRef(0);
  const contador = useRef(0);
  const aoQuadroRef = useRef(aoQuadro);
  useEffect(() => { aoQuadroRef.current = aoQuadro; }, [aoQuadro]);

  const tocaAudio = papel !== "quadro";

  const limparEstado = useCallback(() => {
    setAgentePresente(false);
    setEstadoAgente(null);
    setEstadoMascote("parado");
    setFaixaAgente(null);
    setMicrofoneLigado(false);
    setAudioBloqueado(false);
  }, []);

  /** Invalida qualquer `entrar` em curso e derruba a sala atual. */
  const abandonar = useCallback(async () => {
    geracao.current++;
    const r = sala.current;
    sala.current = null;
    if (r) await desligar(r);
  }, []);

  const sair = useCallback(async () => {
    await abandonar();
    limparEstado();
    setConexao("desconectado");
  }, [abandonar, limparEstado]);

  const entrar = useCallback(async () => {
    if (sala.current) return;
    const minha = ++geracao.current;
    const vigente = () => geracao.current === minha;
    setErro(null);
    setErroMicrofone(null);
    setConexao("conectando");

    let token: string, url: string;
    try {
      const resp = await fetch("/api/livekit/token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aula_id: aula, papel, t: assinaturaDaPagina() }),
      });
      const corpo = (await resp.json().catch(() => ({}))) as { token?: string; url?: string; mensagem?: string };
      if (!resp.ok || !corpo.token || !corpo.url) {
        throw new Error(corpo.mensagem ?? `O servidor recusou o acesso à sala (HTTP ${resp.status}).`);
      }
      token = corpo.token;
      url = corpo.url;
    } catch (e) {
      if (!vigente()) return;
      setErro(e instanceof Error && e.message ? e.message : "Sem resposta do servidor ao pedir o acesso à sala.");
      setConexao("erro");
      return;
    }
    if (!vigente()) return;

    const room = new Room();
    sala.current = room;

    const registrar = (topico: string, de: string, dados: unknown) =>
      setMensagens((m) => [{ n: ++contador.current, topico, de, dados, instante: Date.now() }, ...m].slice(0, MAX_MENSAGENS));

    const lerAgente = (p: Participant) => {
      const bruto = p.attributes[ATRIBUTO_ESTADO];
      if (bruto === undefined) return;
      setEstadoAgente(bruto);
      const traduzido = DO_AGENTE_LIVEKIT[bruto];
      if (traduzido) setEstadoMascote(traduzido);
    };

    room
      .on(RoomEvent.ConnectionStateChanged, (s) => {
        if (!vigente()) return;
        if (s === ConnectionState.Connected) setConexao("conectado");
        else if (s === ConnectionState.Reconnecting || s === ConnectionState.SignalReconnecting) setConexao("reconectando");
      })
      .on(RoomEvent.Disconnected, () => {
        if (!vigente()) return;
        sala.current = null;
        removerAudios();
        limparEstado();
        setErro("A conexão com a sala caiu. Clique em Entrar para voltar.");
        setConexao("erro");
      })
      .on(RoomEvent.ParticipantConnected, (p) => {
        if (p.isAgent) { setAgentePresente(true); lerAgente(p); }
      })
      .on(RoomEvent.ParticipantDisconnected, (p) => {
        if (!p.isAgent) return;
        setAgentePresente(false);
        setEstadoAgente(null);
        setEstadoMascote("parado");
        setFaixaAgente(null);
      })
      .on(RoomEvent.ParticipantAttributesChanged, (_mudou, p) => {
        if (p.isAgent) lerAgente(p);
      })
      .on(RoomEvent.TrackSubscribed, (track: RemoteTrack, _pub, p: RemoteParticipant) => {
        if (!tocaAudio || track.kind !== Track.Kind.Audio) return;
        const el = track.attach();
        el.dataset.salaAudio = "";
        el.style.display = "none";
        document.body.appendChild(el);
        if (p.isAgent) setFaixaAgente(track as RemoteAudioTrack);
      })
      .on(RoomEvent.TrackUnsubscribed, (track: RemoteTrack, _pub, p: RemoteParticipant) => {
        track.detach().forEach((el) => el.remove());
        if (p.isAgent && track.kind === Track.Kind.Audio) setFaixaAgente((f) => (f === track ? null : f));
      })
      .on(RoomEvent.AudioPlaybackStatusChanged, () => setAudioBloqueado(tocaAudio && !room.canPlaybackAudio))
      .on(RoomEvent.MediaDevicesError, (e) => setErroMicrofone(mensagemMicrofone(MediaDeviceFailure.getFailure(e))))
      .on(RoomEvent.DataReceived, (payload, participante, _tipo, topico) => {
        const dados = decodificarMensagem(payload);
        const t = topico ?? "";
        registrar(t || "(sem tópico)", participante?.identity ?? "servidor", dados);
        if ((t === "quadro" || t === "mascote") && !aceitarDadosDe(participante, PRODUCAO)) return;
        if (t === "quadro") aoQuadroRef.current?.(dados);
        if (t === "mascote") {
          const ev = validarEventoMascote(dados);
          if (ev) setEstadoMascote(ev.estado);
          const cena = validarEventoCenario(dados);
          if (cena) setCenario(cena.fundo);
        }
      });

    try {
      await room.connect(url, token, { autoSubscribe: tocaAudio });
    } catch {
      if (!vigente()) return;
      sala.current = null;
      setErro("Não foi possível conectar na sala de voz. Confira a internet e o LIVEKIT_URL.");
      setConexao("erro");
      return;
    }
    if (!vigente()) { await desligar(room); return; }
    setConexao("conectado");

    for (const p of room.remoteParticipants.values()) {
      if (p.isAgent) { setAgentePresente(true); lerAgente(p); }
    }

    if (tocaAudio) {
      // Dentro do clique em "Entrar" o navegador libera o áudio; nas páginas do bot o autoplay já é livre.
      await room.startAudio().catch(() => undefined);
      setAudioBloqueado(!room.canPlaybackAudio);
    }

    if (papel !== "quadro") {
      try {
        await room.localParticipant.setMicrophoneEnabled(true);
        if (vigente()) setMicrofoneLigado(true);
      } catch (e) {
        if (vigente()) setErroMicrofone(mensagemMicrofone(MediaDeviceFailure.getFailure(e)));
      }
    }
  }, [aula, papel, tocaAudio, limparEstado]);

  /** Botão "Ativar som" quando o navegador bloqueou o autoplay. Precisa ser chamado num clique. */
  const liberarAudio = useCallback(async () => {
    const r = sala.current;
    if (!r) return;
    await r.startAudio().catch(() => undefined);
    setAudioBloqueado(!r.canPlaybackAudio);
  }, []);

  // Boca do mascote: AnalyserNode sobre a voz do agente.
  useEffect(() => {
    if (!faixaAgente) {
      queueMicrotask(() => setMedirBoca(undefined));
      return;
    }
    const { analyser, cleanup } = createAudioAnalyser(faixaAgente);
    const medir = criarMedidorBoca(analyser);
    queueMicrotask(() => setMedirBoca(() => medir));
    return () => { void cleanup(); };
  }, [faixaAgente]);

  useEffect(() => {
    if (autoConectar) queueMicrotask(() => void entrar());
    return () => { void abandonar(); };
  }, [autoConectar, entrar, abandonar]);

  return {
    conexao,
    erro,
    erroMicrofone,
    microfoneLigado,
    audioBloqueado,
    agentePresente,
    estadoAgente,
    estadoMascote,
    cenario,
    faixaAgente,
    medirBoca,
    mensagens,
    entrar,
    sair,
    liberarAudio,
  };
}
