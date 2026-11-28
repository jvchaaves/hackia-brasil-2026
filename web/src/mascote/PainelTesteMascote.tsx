"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { criarMedidorBoca, tocarSilabas } from "./boca";
import { MascoteSvg } from "./MascoteSvg";
import { ESTADOS, type EstadoMascote } from "./tipos";

interface Props {
  estado: EstadoMascote;
  aoMudarEstado: (e: EstadoMascote) => void;
  aoTerMedidor: (f: (() => number) | undefined) => void;
  menosEstimulo: boolean;
  aoMenosEstimulo: (v: boolean) => void;
}

/** Painel só da /tutor/teste: troca de estado e áudio de exemplo movendo a boca. */
export function PainelTesteMascote({ estado, aoMudarEstado, aoTerMedidor, menosEstimulo, aoMenosEstimulo }: Props) {
  const ctx = useRef<AudioContext | null>(null);
  const parar = useRef<() => void>(() => {});
  const [fonte, setFonte] = useState<"nenhuma" | "silabas" | "microfone" | "arquivo">("nenhuma");
  const [percorrendo, setPercorrendo] = useState(false);

  // "percorrer estados": troca sozinho a cada 2,5 s, para comparar todos de longe
  useEffect(() => {
    if (!percorrendo) return;
    let i = ESTADOS.indexOf(estado);
    const t = window.setInterval(() => { i = (i + 1) % ESTADOS.length; aoMudarEstado(ESTADOS[i]); }, 2500);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só liga/desliga; o estado corrente é lido ao ligar
  }, [percorrendo]);

  /** Liga uma fonte de áudio ao analisador; a saída vai para os alto-falantes (exceto o microfone). */
  const ligar = async (tipo: "silabas" | "microfone" | "arquivo", arquivo?: File) => {
    parar.current();
    ctx.current ??= new AudioContext();
    const c = ctx.current;
    await c.resume();
    const analisador = c.createAnalyser();

    if (tipo === "silabas") {
      analisador.connect(c.destination);
      const fim = tocarSilabas(c, analisador);
      parar.current = () => { fim(); analisador.disconnect(); };
    } else if (tipo === "microfone") {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const src = c.createMediaStreamSource(stream);
      src.connect(analisador); // sem saída: evita microfonia
      parar.current = () => { stream.getTracks().forEach((t) => t.stop()); src.disconnect(); };
    } else if (arquivo) {
      const el = new Audio(URL.createObjectURL(arquivo));
      const src = c.createMediaElementSource(el);
      src.connect(analisador).connect(c.destination);
      await el.play();
      el.onended = () => aoMudarEstado("parado");
      parar.current = () => { el.pause(); src.disconnect(); analisador.disconnect(); };
    }
    aoTerMedidor(criarMedidorBoca(analisador));
    aoMudarEstado("falando");
    setFonte(tipo);
  };

  const desligar = () => { parar.current(); parar.current = () => {}; aoTerMedidor(undefined); setFonte("nenhuma"); aoMudarEstado("parado"); };

  const b = (ativo: boolean): CSSProperties => ({
    padding: "8px 14px", borderRadius: 8, border: "1px solid #456", cursor: "pointer",
    background: ativo ? "#ffd166" : "#22313a", color: ativo ? "#111" : "#eee", fontWeight: ativo ? 700 : 400,
  });

  return (
    <section style={{ width: 1280, boxSizing: "border-box", padding: 16, color: "#ddd", fontFamily: "system-ui", display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <strong>Estado:</strong>
        {ESTADOS.map((e) => <button key={e} style={b(e === estado)} onClick={() => aoMudarEstado(e)}>{e}</button>)}
        <button style={b(percorrendo)} onClick={() => setPercorrendo((v) => !v)}>{percorrendo ? "■ parar ciclo" : "↻ percorrer estados"}</button>
        <label style={{ marginLeft: 16 }}>
          <input type="checkbox" checked={menosEstimulo} onChange={(e) => aoMenosEstimulo(e.target.checked)} /> menos_estimulo
        </label>
      </div>
      <div style={{ display: "flex", gap: 20, alignItems: "flex-end" }}>
        <strong style={{ alignSelf: "center" }}>Miniaturas:</strong>
        {[64, 96, 150].map((t) => (
          <figure key={t} style={{ margin: 0, textAlign: "center" }}>
            <div style={{ background: "#fbf6ea", borderRadius: 12, padding: 6 }}>
              <MascoteSvg estado={estado} tamanho={t} menosEstimulo={menosEstimulo} />
            </div>
            <figcaption style={{ fontSize: 12, opacity: 0.7 }}>{t}px{t === 96 ? " (bloco do Meet)" : t === 64 ? " (WhatsApp)" : ""}</figcaption>
          </figure>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <strong>Áudio (boca):</strong>
        <button style={b(fonte === "silabas")} onClick={() => ligar("silabas")}>▶ sílabas sintéticas</button>
        <button style={b(fonte === "microfone")} onClick={() => ligar("microfone")}>🎤 meu microfone</button>
        <label style={{ ...b(fonte === "arquivo"), display: "inline-block" }}>
          📁 arquivo de áudio
          <input type="file" accept="audio/*" hidden onChange={(e) => e.target.files?.[0] && ligar("arquivo", e.target.files[0])} />
        </label>
        <button style={b(false)} onClick={desligar}>■ parar</button>
        <span style={{ opacity: 0.6 }}>Ao tocar áudio o estado vai para <code>falando</code>.</span>
      </div>
    </section>
  );
}
