"use client";

import { useRef, useState, type CSSProperties } from "react";
import type { CanalQuadro } from "./canal";
import { EXEMPLOS } from "./exemplos";

/** Painel só da /quadro/teste: simula o agente mandando eventos pelo canal. */
export function PainelTeste({ canal, aula }: { canal: CanalQuadro; aula: string }) {
  const [json, setJson] = useState(JSON.stringify(EXEMPLOS[1].eventos[2], null, 2));
  const [erro, setErro] = useState("");
  const [passo, setPasso] = useState(0);
  const tocando = useRef<number[]>([]);

  const parar = () => { tocando.current.forEach(clearTimeout); tocando.current = []; };
  const tocar = (i: number) => {
    parar();
    EXEMPLOS[i].eventos.forEach((ev, k) => tocando.current.push(window.setTimeout(() => canal.enviar(ev), k * 1200)));
  };
  const enviarJson = () => {
    try { canal.enviar(JSON.parse(json)); setErro(""); } catch (e) { setErro(String(e)); }
  };
  const roteiro = (atual: number) => {
    setPasso(atual);
    canal.enviar({ v: 1, tipo: "roteiro", passos: ["Ponte", "Sondagem", "Blocos", "Checagem", "Fechamento"], atual });
  };

  const b: CSSProperties = { padding: "8px 12px", borderRadius: 8, border: "1px solid #456", background: "#22313a", color: "#eee", cursor: "pointer" };

  return (
    <section style={{ width: 1280, boxSizing: "border-box", padding: 16, color: "#ddd", fontFamily: "system-ui", display: "grid", gap: 12 }}>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <strong>Sequências:</strong>
        {EXEMPLOS.map((ex, i) => <button key={ex.nome} style={b} onClick={() => tocar(i)}>▶ {ex.nome}</button>)}
        <button style={b} onClick={parar}>■ parar</button>
        <button style={b} onClick={() => canal.enviar({ v: 1, tipo: "limpar_quadro" })}>limpar_quadro</button>
        <a href={`/quadro/${aula}?limpo=1`} target="_blank" style={{ color: "#7cc6fe", marginLeft: "auto" }}>abrir visão do bot (outra aba recebe os mesmos eventos)</a>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <strong>Preferências:</strong>
        <button style={b} onClick={() => canal.enviar({ v: 1, tipo: "preferencias", preferencias: { menos_estimulo: true } })}>menos_estimulo on</button>
        <button style={b} onClick={() => canal.enviar({ v: 1, tipo: "preferencias", preferencias: { texto_ampliado: true } })}>texto_ampliado on</button>
        <button style={b} onClick={() => canal.enviar({ v: 1, tipo: "preferencias", preferencias: { menos_estimulo: false, texto_ampliado: false } })}>desligar</button>
        <strong style={{ marginLeft: 16 }}>Roteiro:</strong>
        <button style={b} onClick={() => roteiro(Math.max(0, passo - 1))}>◀</button>
        <button style={b} onClick={() => roteiro(Math.min(4, passo + 1))}>▶ passo {passo}</button>
      </div>
      <div style={{ display: "grid", gap: 6 }}>
        <strong>Evento JSON (o mesmo que o agente publica):</strong>
        <textarea value={json} onChange={(e) => setJson(e.target.value)} rows={10}
          style={{ fontFamily: "Consolas, monospace", fontSize: 13, background: "#111a17", color: "#cfe", border: "1px solid #345", borderRadius: 8, padding: 8 }} />
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button style={b} onClick={enviarJson}>enviar</button>
          {erro && <span style={{ color: "#f88" }}>{erro}</span>}
          <span style={{ opacity: 0.6 }}>Atalho no console: <code>quadro.enviar({"{...}"})</code></span>
        </div>
      </div>
    </section>
  );
}
