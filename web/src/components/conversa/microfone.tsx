"use client";

// Botão de microfone (T17, spec 07 "Falar em vez de digitar"): grava com
// MediaRecorder, envia o blob para POST /api/transcricao e devolve o texto
// via onTexto. O texto cai no campo de pergunta para o aluno revisar antes
// de enviar — nada é enviado direto ao tutor.

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Mic, Square } from "lucide-react";
import { Button } from "@/src/components/ui/button";

type Fase = "parado" | "gravando" | "transcrevendo";

/** Melhor mimeType que o navegador grava (Chrome/Firefox: webm; Safari: mp4). */
function mimeSuportado(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  const candidatos = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  return candidatos.find((m) => MediaRecorder.isTypeSupported(m));
}

function nomeArquivo(mime: string): string {
  if (mime.includes("mp4") || mime.includes("m4a")) return "pergunta.m4a";
  if (mime.includes("ogg")) return "pergunta.ogg";
  if (mime.includes("mpeg") || mime.includes("mp3")) return "pergunta.mp3";
  if (mime.includes("wav")) return "pergunta.wav";
  return "pergunta.webm";
}

export function BotaoMicrofone({
  onTexto,
  desabilitado = false,
}: {
  onTexto: (texto: string) => void;
  desabilitado?: boolean;
}) {
  const [fase, setFase] = useState<Fase>("parado");
  const [erro, setErro] = useState<string | null>(null);
  const [segundos, setSegundos] = useState(0);
  const gravadorRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const partesRef = useRef<Blob[]>([]);

  // Cronômetro da gravação.
  useEffect(() => {
    if (fase !== "gravando") return;
    const t = setInterval(() => setSegundos((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [fase]);

  // Ao desmontar: para o gravador e solta o microfone.
  useEffect(
    () => () => {
      partesRef.current = []; // impede que o onstop dispare transcrição órfã
      const g = gravadorRef.current;
      if (g && g.state !== "inactive") {
        try {
          g.stop();
        } catch {
          /* já parado */
        }
      }
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  async function iniciar() {
    setErro(null);
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setErro("Este navegador não grava áudio. Digite a pergunta.");
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      const nome = (e as DOMException)?.name;
      setErro(
        nome === "NotAllowedError" || nome === "SecurityError"
          ? "Permita o acesso ao microfone para falar a pergunta."
          : nome === "NotFoundError" || nome === "OverconstrainedError"
            ? "Nenhum microfone encontrado. Digite a pergunta."
            : "Não consegui acessar o microfone. Digite a pergunta.",
      );
      return;
    }
    const mime = mimeSuportado();
    const gravador = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    partesRef.current = [];
    gravador.ondataavailable = (ev) => {
      if (ev.data.size > 0) partesRef.current.push(ev.data);
    };
    gravador.onerror = () => {
      setErro("A gravação falhou. Tente de novo ou digite.");
      setFase("parado");
    };
    gravador.onstop = () => {
      const blob = new Blob(partesRef.current, {
        type: gravador.mimeType || mime || "audio/webm",
      });
      partesRef.current = [];
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      void transcrever(blob);
    };
    gravadorRef.current = gravador;
    streamRef.current = stream;
    gravador.start();
    setSegundos(0);
    setFase("gravando");
  }

  function parar() {
    const g = gravadorRef.current;
    gravadorRef.current = null;
    if (g && g.state !== "inactive") g.stop(); // dispara onstop → transcrever
    else setFase("parado");
  }

  async function transcrever(blob: Blob) {
    if (blob.size === 0) {
      setFase("parado");
      setErro("Não ouvi nada — segure um pouco mais e fale perto do microfone.");
      return;
    }
    setFase("transcrevendo");
    try {
      const fd = new FormData();
      fd.append("audio", blob, nomeArquivo(blob.type));
      const resp = await fetch("/api/transcricao", {
        method: "POST",
        body: fd,
        signal: AbortSignal.timeout(60_000),
      });
      const dados = (await resp.json().catch(() => null)) as {
        texto?: string;
        erro?: string;
        mensagem?: string;
      } | null;
      if (!resp.ok) {
        throw new Error(dados?.mensagem ?? dados?.erro ?? `Erro ${resp.status}`);
      }
      const texto = (dados?.texto ?? "").trim();
      if (texto) onTexto(texto);
      else setErro("Não entendi o áudio. Tente falar de novo ou digite.");
    } catch (e) {
      setErro(
        (e as Error)?.name === "TimeoutError" || (e as Error)?.name === "AbortError"
          ? "A transcrição demorou demais. Tente de novo ou digite."
          : ((e as Error)?.message ?? "Falha ao transcrever. Digite a pergunta."),
      );
    } finally {
      setFase("parado");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant={fase === "gravando" ? "destructive" : "outline"}
        size="icon-lg"
        onClick={fase === "gravando" ? parar : iniciar}
        disabled={desabilitado || fase === "transcrevendo"}
        className={fase === "gravando" ? "animate-pulse" : undefined}
        title={fase === "gravando" ? "Parar e transcrever" : "Falar a pergunta"}
        aria-label={fase === "gravando" ? "Parar gravação" : "Gravar pergunta por voz"}
      >
        {fase === "transcrevendo" ? (
          <LoaderCircle className="animate-spin" />
        ) : fase === "gravando" ? (
          <Square />
        ) : (
          <Mic />
        )}
      </Button>
      {fase === "gravando" && (
        <span className="text-xs text-muted-foreground" role="status">
          Gravando… {segundos}s · toque para parar
        </span>
      )}
      {fase === "transcrevendo" && (
        <span className="text-xs text-muted-foreground" role="status">
          Transcrevendo…
        </span>
      )}
      {erro && fase === "parado" && (
        <span className="text-xs text-destructive" role="alert">
          {erro}
        </span>
      )}
    </div>
  );
}

export default BotaoMicrofone;
