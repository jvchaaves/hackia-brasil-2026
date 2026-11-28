"use client";

import { useState, type CSSProperties } from "react";
import { MascoteSvg } from "../mascote/MascoteSvg";
import { Quadro } from "../quadro/Quadro";
import { useQuadro } from "../quadro/useQuadro";
import { useSala, type EstadoConexao } from "./useSala";

const ESCALA = 0.6; // o quadro tem 1280×720; aqui cabe em 768×432

const COR: Record<EstadoConexao, string> = {
  desconectado: "#888",
  conectando: "#e6c34a",
  conectado: "#4ade80",
  reconectando: "#e6c34a",
  erro: "#f87171",
};

const botao: CSSProperties = {
  background: "#1f2d28", color: "#eee", border: "1px solid #3b5249", borderRadius: 8, padding: "8px 14px", cursor: "pointer",
};

/**
 * /teste-sala: entra na sala `aula_<aula>` como aluno, conversa com o agente de voz e mostra o que chega
 * pelo canal de dados (quadro, mascote). O agente entra sozinho (despacho automático, D11).
 */
export function TelaTesteSala() {
  const [aula, setAula] = useState("teste");
  // O quadro é o do Marcello, sem mudança: os eventos da sala entram pela fachada `canal.enviar`.
  // Efeito colateral bom: uma aba com /quadro/<aula>?limpo=1 recebe os mesmos eventos (BroadcastChannel).
  const { estado: quadro, canal } = useQuadro(aula);
  const sala = useSala({ aula, papel: "aluno", aoQuadro: canal.enviar });

  const ocupado = sala.conexao === "conectando" || sala.conexao === "conectado" || sala.conexao === "reconectando";

  return (
    <main style={{ background: "#0d1411", color: "#ddd", fontFamily: "system-ui", minHeight: "100vh", padding: 16, display: "grid", gap: 16, alignContent: "start" }}>
      <header style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <strong style={{ fontSize: 18 }}>Teste da sala de voz</strong>
        <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
          aula
          <input
            value={aula}
            disabled={ocupado}
            onChange={(e) => setAula(e.target.value.trim())}
            style={{ background: "#111a17", color: "#eee", border: "1px solid #345", borderRadius: 6, padding: "6px 8px", width: 220 }}
          />
        </label>
        {ocupado ? (
          <button style={botao} onClick={() => void sala.sair()}>Sair</button>
        ) : (
          <button style={botao} disabled={!aula} onClick={() => void sala.entrar()}>Entrar</button>
        )}
        <span style={{ display: "flex", gap: 6, alignItems: "center" }} aria-live="polite">
          <span style={{ width: 10, height: 10, borderRadius: 5, background: COR[sala.conexao] }} />
          {sala.conexao}
        </span>
        <span>sala: <code>aula_{aula || "?"}</code></span>
        <span>microfone: {sala.microfoneLigado ? "ligado" : "desligado"}</span>
        {sala.audioBloqueado && <button style={botao} onClick={() => void sala.liberarAudio()}>Ativar som</button>}
      </header>

      {sala.erro && <p role="alert" style={{ margin: 0, color: "#f87171" }}>{sala.erro}</p>}
      {sala.erroMicrofone && <p role="alert" style={{ margin: 0, color: "#fbbf24" }}>{sala.erroMicrofone}</p>}

      <section style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
        <div style={{ width: 1280 * ESCALA, height: 720 * ESCALA, overflow: "hidden", borderRadius: 8, border: "1px solid #234" }}>
          <div style={{ transform: `scale(${ESCALA})`, transformOrigin: "top left" }}>
            <Quadro estado={quadro} />
          </div>
        </div>

        <div style={{ display: "grid", gap: 8, justifyItems: "center", width: 260 }}>
          <div style={{ width: 240, height: 240, borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "center", background: "radial-gradient(circle at 50% 45%, #fff7e6 0%, #ffe3a8 60%, #f5c56b 100%)" }}>
            <MascoteSvg estado={sala.estadoMascote} obterBoca={sala.medirBoca} tamanho={220} />
          </div>
          <div>mascote: <strong>{sala.estadoMascote}</strong></div>
          <div style={{ fontSize: 13, opacity: 0.8, textAlign: "center" }}>
            {!ocupado
              ? "fora da sala"
              : sala.agentePresente
                ? `agente na sala · lk.agent.state: ${sala.estadoAgente ?? "—"}`
                : "esperando o agente entrar…"}
          </div>
          <div style={{ fontSize: 13, opacity: 0.8 }}>voz do agente: {sala.faixaAgente ? "recebendo" : "—"}</div>
        </div>
      </section>

      <section>
        <strong>Últimas mensagens de dados</strong>
        {sala.mensagens.length === 0 ? (
          <p style={{ opacity: 0.6, margin: "6px 0 0" }}>
            Nenhuma mensagem ainda. Os tópicos <code>quadro</code> e <code>mascote</code> aparecem aqui quando o agente publicar.
          </p>
        ) : (
          <ol style={{ listStyle: "none", padding: 0, margin: "6px 0 0", display: "grid", gap: 4, fontFamily: "Consolas, monospace", fontSize: 12 }}>
            {sala.mensagens.map((m) => (
              <li key={m.n} style={{ background: "#111a17", border: "1px solid #234", borderRadius: 6, padding: "4px 8px", overflowWrap: "anywhere" }}>
                <span style={{ opacity: 0.6 }}>{new Date(m.instante).toLocaleTimeString("pt-BR")}</span>{" "}
                <strong>{m.topico}</strong> <span style={{ opacity: 0.6 }}>de {m.de}</span>{" "}
                {typeof m.dados === "string" ? m.dados : JSON.stringify(m.dados)}
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
