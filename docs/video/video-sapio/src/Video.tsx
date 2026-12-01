import React from "react";
import {
  AbsoluteFill, Audio, Easing, Img, interpolate, OffthreadVideo, Sequence, staticFile,
  useCurrentFrame, useVideoConfig,
} from "remotion";
import { loadFont } from "@remotion/google-fonts/Quicksand";
import { atrasoFala, DISSOLVE, FPS, NARRACAO, Quadro, SHOTS, Shot } from "./roteiro";
import plano from "../public/plano-meiose.json";

export const { fontFamily } = loadFont("normal", { weights: ["500", "700"], subsets: ["latin", "latin-ext"] });

// Marca Sapio (web/DESIGN.md)
export const TINTA = "#1C2735";
export const CREME = "#FFF9E7";
export const URUCUM = "#EA6A2F";
const GRAD = "linear-gradient(135deg, #5880F1 0%, #77C7C1 55%, #FFE080 100%)";

// Alinhamentos da ElevenLabs (um por fala) e eventos de cursor de cada clipe.
type Alinhamento = { characters: string[]; character_start_times_seconds: number[]; character_end_times_seconds: number[] };
const ctxNarr = require.context("../public/narracao", false, /\.json$/);
const FALAS: { texto: string; alinhamento: Alinhamento }[] = NARRACAO.map((_, i) => ctxNarr(`./${String(i + 1).padStart(2, "0")}.json`));
type Evento = { tipo: "mover" | "clique"; t: number; x: number; y: number };
const ctxClips = require.context("../public/clips", false, /\.json$/);
const eventosDe = (arquivo: string): Evento[] => ctxClips(`./${arquivo}.json`).eventos;

// ---------- tempo ----------
const quadros = (s: number) => Math.round(s * FPS);
export const INICIOS = SHOTS.reduce<number[]>((acc, s, i) => {
  acc.push(i === 0 ? 0 : acc[i - 1] + quadros(SHOTS[i - 1].duracao) - DISSOLVE);
  return acc;
}, []);
export const DURACAO_TOTAL = INICIOS.at(-1)! + quadros(SHOTS.at(-1)!.duracao);

const suave = Easing.bezier(0.45, 0, 0.25, 1);
function camera(cam: Quadro[], t: number) {
  const ts = cam.map((c) => c.t);
  const v = (k: "x" | "y" | "zoom") =>
    cam.length === 1 ? cam[0][k] : interpolate(t, ts, cam.map((c) => c[k]), { easing: suave, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return { x: v("x"), y: v("y"), zoom: v("zoom") };
}

/** Câmera (Ken Burns/zoom no detalhe) sobre um quadro 1920×1080, sem sair das bordas. */
const Camera: React.FC<{ cam: Quadro[]; children: React.ReactNode }> = ({ cam, children }) => {
  const frame = useCurrentFrame();
  const { x, y, zoom } = camera(cam, frame / FPS);
  // translada para o foco ficar no centro, limitado para não mostrar borda vazia
  const meiaL = 960 / zoom, meiaA = 540 / zoom;
  const cx = Math.min(Math.max(x, meiaL), 1920 - meiaL);
  const cy = Math.min(Math.max(y, meiaA), 1080 - meiaA);
  return (
    <AbsoluteFill style={{ overflow: "hidden", backgroundColor: "#F9FBFF" }}>
      <AbsoluteFill style={{ transformOrigin: "0 0", transform: `translate(${960 - cx * zoom}px, ${540 - cy * zoom}px) scale(${zoom})` }}>
        {children}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// ---------- cursor animado (posições reais dos cliques gravados) ----------
const Cursor: React.FC<{ eventos: Evento[]; inicio: number; taxa: number }> = ({ eventos, inicio, taxa }) => {
  const frame = useCurrentFrame();
  if (!eventos.length) return null;
  const tc = inicio + (frame / FPS) * taxa; // tempo no clipe
  const movs = eventos.filter((e) => e.tipo === "mover");
  const DESLOC = 0.55 * Math.max(taxa, 1); // duração do deslocamento, em tempo de clipe
  let pos = { x: movs[0].x + 240, y: movs[0].y + 160 };
  for (const m of movs) {
    const ini = m.t - DESLOC * 0.6;
    if (tc < ini) break;
    const k = interpolate(tc, [ini, ini + DESLOC], [0, 1], { easing: suave, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    pos = { x: pos.x + (m.x - pos.x) * k, y: pos.y + (m.y - pos.y) * k };
  }
  const clique = [...eventos].reverse().find((e) => e.tipo === "clique" && e.t <= tc);
  const dc = clique ? (tc - clique.t) / Math.max(taxa, 1) : 9;
  const aperto = dc < 0.18 ? 0.85 : 1;
  const aparece = interpolate(frame, [0, 8], [0, 1], { extrapolateRight: "clamp" });
  return (
    <>
      {clique && dc < 0.5 ? (
        <div style={{
          position: "absolute", left: clique.x - 40, top: clique.y - 40, width: 80, height: 80, borderRadius: 40,
          border: `5px solid ${URUCUM}`, opacity: 1 - dc / 0.5, transform: `scale(${0.4 + dc * 1.6})`,
        }} />
      ) : null}
      <svg width="44" height="52" viewBox="0 0 22 26" style={{
        position: "absolute", left: pos.x - 4, top: pos.y - 2, opacity: aparece,
        transform: `scale(${aperto})`, transformOrigin: "4px 2px", filter: "drop-shadow(0 3px 6px rgba(0,0,0,.35))",
      }}>
        <path d="M2 1 L2 20 L7 15.5 L10.5 23.5 L13.8 22 L10.4 14.3 L17 14.3 Z" fill="#fff" stroke={TINTA} strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </>
  );
};

// ---------- shots ----------
export const ShotClip: React.FC<{ s: Extract<Shot, { tipo: "clip" }> }> = ({ s }) => (
  <Camera cam={s.camera}>
    <OffthreadVideo src={staticFile(`clips/${s.arquivo}.mp4`)} startFrom={quadros(s.inicio)} playbackRate={s.taxa} muted
      style={{ width: 1920, height: 1080 }} />
    <Cursor eventos={eventosDe(s.arquivo)} inicio={s.inicio} taxa={s.taxa} />
  </Camera>
);

const ShotTela: React.FC<{ s: Extract<Shot, { tipo: "tela" }> }> = ({ s }) => (
  <Camera cam={s.camera}>
    <Img src={staticFile(`telas/${s.arquivo}`)} style={{ width: 1920, height: 1080 }} />
  </Camera>
);

// Plano real da aula de Meiose da Ana (aulas.plano, mesmo conteúdo do seed), rolando até cada chave citada.
const LINHAS = JSON.stringify(plano, null, 2).split("\n");
const linhaDe = (chave: string) => LINHAS.findIndex((l) => l.startsWith(`  "${chave}"`));
const DESTAQUES = ["ponte_com_a_escola", "roteiro", "desenhos_previstos", "perguntas_checagem"];
export const ShotPlano: React.FC<{ duracao: number; estatico?: boolean }> = ({ duracao, estatico }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const ALT = 44;
  const paradas = [linhaDe("objetivos"), linhaDe("ponte_com_a_escola"), linhaDe("roteiro") + 4, linhaDe("desenhos_previstos"), linhaDe("perguntas_checagem")];
  const tempos = paradas.map((_, i) => 0.3 + (i * (duracao - 1.2)) / (paradas.length - 1));
  const topo = interpolate(t, tempos, paradas.map((l) => Math.max(l - 3, 0) * ALT), { easing: suave, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const zoom = estatico ? 1 : interpolate(t, [0, duracao], [1, 1.04]);
  return (
    <AbsoluteFill style={{ background: "linear-gradient(160deg, #EDF2FF 0%, #F9FBFF 45%, #E8F7F5 75%, #FFF9E7 100%)", fontFamily, alignItems: "center", justifyContent: "center" }}>
      <div style={{ width: 1500, height: 900, borderRadius: 32, background: TINTA, boxShadow: "0 30px 80px rgba(28,39,53,.25)", overflow: "hidden", transform: `scale(${zoom})`, display: "flex", flexDirection: "column" }}>
        <div style={{ padding: "26px 40px", display: "flex", alignItems: "center", gap: 18, borderBottom: "1px solid rgba(255,255,255,.12)" }}>
          <span style={{ width: 14, height: 14, borderRadius: 7, background: URUCUM }} />
          <span style={{ color: CREME, fontSize: 34, fontWeight: 700 }}>Plano que o tutor gerou para a aula</span>
          <span style={{ color: "#92A6B2", fontSize: 28, fontWeight: 500, marginLeft: "auto", fontFamily: "monospace" }}>aulas.plano · Meiose · Ana Lima</span>
        </div>
        <div style={{ position: "relative", flex: 1, overflow: "hidden" }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: -topo, padding: "18px 44px" }}>
            {LINHAS.map((l, i) => {
              const m = l.match(/^(\s*)"([^"]+)":(.*)$/);
              const chave = m?.[2];
              const forte = chave && DESTAQUES.includes(chave) && m![1].length === 2;
              return (
                <div key={i} style={{
                  height: ALT, lineHeight: `${ALT}px`, fontFamily: "'DejaVu Sans Mono', monospace", fontSize: 27, whiteSpace: "pre", overflow: "hidden", textOverflow: "ellipsis",
                  color: "#D5E1ED", background: forte ? "rgba(234,106,47,.22)" : undefined, borderRadius: 8,
                }}>
                  {m ? (<>{m[1]}<span style={{ color: forte ? "#FFBD44" : "#77C7C1", fontWeight: forte ? 700 : 400 }}>"{m[2]}"</span>:<span style={{ color: "#FFF9E7" }}>{m[3]}</span></>) : l}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};

// Durante a aula: as duas páginas reais que o bot transmite na chamada — a tela compartilhada
// (/quadro, desenhando sozinho) e a câmera (/tutor, a coruja falando). Sem imitar a interface do Meet.
export const ShotMeet: React.FC<{ estatico?: boolean }> = ({ estatico }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  const zoom = estatico ? 1 : interpolate(t, [0, 10], [1, 1.05], { easing: suave });
  const rotulo = (txt: string) => (
    <div style={{ fontFamily, fontWeight: 700, fontSize: 26, color: CREME, marginTop: 14, display: "flex", alignItems: "center", gap: 10 }}>
      <span style={{ width: 10, height: 10, borderRadius: 5, background: URUCUM }} />{txt}
    </div>
  );
  return (
    <AbsoluteFill style={{ background: TINTA, alignItems: "center", justifyContent: "center" }}>
      <div style={{ position: "absolute", top: 44, fontFamily, fontWeight: 700, fontSize: 40, color: CREME }}>O que o Sapio transmite na chamada do Meet</div>
      <div style={{ display: "flex", gap: 36, alignItems: "flex-start", marginTop: -90, transform: `scale(${zoom})` }}>
        <div>
          <div style={{ width: 1280, height: 720, borderRadius: 20, overflow: "hidden", boxShadow: "0 20px 60px rgba(0,0,0,.4)" }}>
            <OffthreadVideo src={staticFile("clips/06-quadro.mp4")} startFrom={quadros(1.4)} playbackRate={0.6} muted style={{ width: 1280, height: 720 }} />
          </div>
          {rotulo("Tela compartilhada: o quadro, desenhado no ritmo da fala")}
        </div>
        <div>
          <div style={{ width: 440, height: 248, borderRadius: 20, overflow: "hidden", boxShadow: "0 20px 60px rgba(0,0,0,.4)" }}>
            <OffthreadVideo src={staticFile("clips/15-tutor.mp4")} startFrom={quadros(3)} muted style={{ width: 440, height: 248 }} />
          </div>
          {rotulo("Câmera: a coruja falando")}
        </div>
      </div>
    </AbsoluteFill>
  );
};

// Depois da aula, pelo WhatsApp (conversa simulada, fiel ao fluxo do worker em whatsapp/):
// 48 h depois a Ana recebe duas perguntas de checagem do plano; a Paula (mãe, com consentimento) recebe o relatório.
type Msg = { t: number; de: "tutor" | "eu"; texto: React.ReactNode; hora: string };
const CONVERSA_ANA: Msg[] = [
  { t: 0.15, de: "tutor", hora: "18:00", texto: <>Oi, Ana! 🦉 Faz dois dias da aula de <b>Meiose</b>. Bora revisar em 2 perguntas?</> },
  { t: 0.75, de: "tutor", hora: "18:00", texto: <><b>1)</b> O que são cromossomos homólogos?</> },
  { t: 1.7, de: "eu", hora: "18:02", texto: <>um veio da mãe e o outro do pai, com os mesmos genes</> },
  { t: 2.55, de: "tutor", hora: "18:02", texto: <>Isso! ✅ <b>2)</b> Se 2n = 8, quantas células e quantos cromossomos cada uma tem no fim da meiose?</> },
  { t: 3.5, de: "eu", hora: "18:03", texto: <>4 células, cada uma com 4</> },
  { t: 4.15, de: "tutor", hora: "18:03", texto: <>Perfeito, acertou as duas! 🎉</> },
];
const CONVERSA_PAULA: Msg[] = [
  { t: 4.9, de: "tutor", hora: "18:10", texto: (
    <>
      <b>Relatório da semana da Ana</b> 🦉<br />
      • 1 aula de reforço: Meiose (Biologia)<br />
      • Revisão: acertou 2 de 2<br />
      • Ainda vale reforçar: crossing-over<br />
      • Próxima aula: Teorema de Pitágoras, qui 19h
      <div style={{ marginTop: 10, fontSize: 19, color: "#667781" }}>Você autorizou as aulas da Ana. Para revogar, responda “cancelar”.</div>
    </>
  ) },
  { t: 7, de: "eu", hora: "18:12", texto: <>Que ótimo, obrigada! 💙</> },
];

const Celular: React.FC<{ msgs: Msg[]; titulo: string; legenda: string; destaque: number }> = ({ msgs, titulo, legenda, destaque }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const visiveis = msgs.filter((m) => t >= m.t);
  const proxima = msgs.find((m) => t < m.t && m.de === "tutor" && m.t - t < 0.6);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 18, opacity: destaque, transform: `scale(${0.96 + 0.04 * destaque})` }}>
      <div style={{ fontFamily, fontWeight: 700, fontSize: 30, color: TINTA, display: "flex", alignItems: "center", gap: 12 }}>
        <span style={{ width: 12, height: 12, borderRadius: 6, background: URUCUM }} />{legenda}
      </div>
      <div style={{ width: 470, height: 800, borderRadius: 56, background: "#111", padding: 14, boxShadow: "0 30px 80px rgba(28,39,53,.35)" }}>
        <div style={{ width: "100%", height: "100%", borderRadius: 44, overflow: "hidden", display: "flex", flexDirection: "column", background: "#EFEAE2", fontFamily: "-apple-system, 'Helvetica Neue', Arial, sans-serif" }}>
          <div style={{ background: "#008069", padding: "40px 18px 14px", display: "flex", alignItems: "center", gap: 12, color: "#fff" }}>
            <span style={{ fontSize: 26 }}>‹</span>
            <div style={{ width: 46, height: 46, borderRadius: 23, background: CREME, overflow: "hidden", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
              <Img src={staticFile("coruja.png")} style={{ width: 44, height: 44 }} />
            </div>
            <div>
              <div style={{ fontSize: 22, fontWeight: 600 }}>{titulo}</div>
              <div style={{ fontSize: 15, opacity: 0.85 }}>{proxima ? "digitando…" : "online"}</div>
            </div>
          </div>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 10, padding: "16px 14px 20px", overflow: "hidden" }}>
            {visiveis.map((m, k) => {
              const dt = t - m.t;
              const entra = interpolate(dt, [0, 0.22], [0, 1], { easing: suave, extrapolateRight: "clamp" });
              const meu = m.de === "eu";
              return (
                <div key={k} style={{
                  alignSelf: meu ? "flex-end" : "flex-start", maxWidth: "84%", background: meu ? "#D9FDD3" : "#fff",
                  borderRadius: 14, borderTopRightRadius: meu ? 4 : 14, borderTopLeftRadius: meu ? 14 : 4,
                  padding: "9px 12px 6px", fontSize: 21, lineHeight: 1.35, color: "#111B21", boxShadow: "0 1px 1px rgba(0,0,0,.12)",
                  opacity: entra, transform: `translateY(${(1 - entra) * 14}px) scale(${0.94 + 0.06 * entra})`, transformOrigin: meu ? "right bottom" : "left bottom",
                }}>
                  {m.texto}
                  <div style={{ fontSize: 14, color: "#667781", textAlign: "right", marginTop: 2 }}>{m.hora}{meu ? <span style={{ color: "#53BDEB" }}> ✓✓</span> : null}</div>
                </div>
              );
            })}
            {proxima ? (
              <div style={{ alignSelf: "flex-start", background: "#fff", borderRadius: 14, padding: "12px 16px", display: "flex", gap: 6 }}>
                {[0, 1, 2].map((d) => (
                  <span key={d} style={{ width: 9, height: 9, borderRadius: 5, background: "#8696A0", opacity: 0.4 + 0.6 * Math.abs(Math.sin(t * 6 + d)) }} />
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

const ShotWhatsApp: React.FC = () => {
  const frame = useCurrentFrame();
  const t = frame / FPS;
  // o foco passa da conversa da Ana para a da Paula quando chega o relatório
  const paraPaula = interpolate(t, [4.4, 5.0], [0, 1], { easing: suave, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "linear-gradient(160deg, #EDF2FF 0%, #F9FBFF 45%, #E8F7F5 75%, #FFF9E7 100%)", alignItems: "center", justifyContent: "flex-start", paddingTop: 70 }}>
      <div style={{ display: "flex", gap: 140, alignItems: "flex-start" }}>
        <Celular msgs={CONVERSA_ANA} titulo="Sapio · tutor" legenda="Ana · revisão 2 dias depois" destaque={1 - 0.35 * paraPaula} />
        <Celular msgs={CONVERSA_PAULA} titulo="Sapio · tutor" legenda="Paula, mãe da Ana · relatório" destaque={0.65 + 0.35 * paraPaula} />
      </div>
    </AbsoluteFill>
  );
};

export const Final: React.FC = () => {
  const frame = useCurrentFrame();
  const entra = interpolate(frame, [0, 18], [0, 1], { easing: suave, extrapolateRight: "clamp" });
  const risco = interpolate(frame, [20, 45], [0, 1], { easing: suave, extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: CREME, fontFamily, alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 36 }}>
      <div style={{ width: 300, height: 300, borderRadius: 150, padding: 10, background: GRAD, transform: `scale(${0.85 + 0.15 * entra})`, opacity: entra }}>
        <div style={{ width: "100%", height: "100%", borderRadius: 140, background: CREME, overflow: "hidden", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
          <Img src={staticFile("coruja.png")} style={{ width: 270, height: 270 }} />
        </div>
      </div>
      <div style={{ fontSize: 120, fontWeight: 700, color: TINTA, opacity: entra, letterSpacing: -2 }}>Sapio</div>
      <div style={{ fontSize: 50, fontWeight: 500, color: TINTA, opacity: entra, textAlign: "center", maxWidth: 1400, lineHeight: 1.3 }}>
        um tutor que trabalha{" "}
        <span style={{ position: "relative", display: "inline-block" }}>
          antes, durante e depois
          <span style={{ position: "absolute", left: 0, bottom: -8, height: 7, borderRadius: 4, background: URUCUM, width: `${risco * 100}%` }} />
        </span>{" "}
        da aula
      </div>
      <div style={{ fontSize: 30, color: "#597080", opacity: risco, marginTop: 10 }}>sapio-edu.vercel.app</div>
    </AbsoluteFill>
  );
};

// ---------- legendas (sincronizadas pelos tempos por caractere da ElevenLabs) ----------
type Trecho = { texto: string; ini: number; fim: number };
function trechos(i: number, duracaoShot: number): Trecho[] {
  const { texto, alinhamento: a } = FALAS[i];
  const palavras: { p: string; ini: number }[] = [];
  let atual = "", ini = 0;
  a.characters.forEach((c, k) => {
    if (c === " ") { if (atual) palavras.push({ p: atual, ini }); atual = ""; return; }
    if (!atual) ini = a.character_start_times_seconds[k];
    atual += c;
  });
  if (atual) palavras.push({ p: atual, ini });
  const MAX = texto.length > 60 ? Math.ceil(texto.length / Math.ceil(texto.length / 52)) + 6 : 64;
  const grupos: { p: string; ini: number }[][] = [[]];
  for (const w of palavras) {
    const g = grupos.at(-1)!;
    const len = g.map((x) => x.p).join(" ").length;
    const fimFrase = g.length && /[.:—,]$/.test(g.at(-1)!.p) && len > 28;
    if (g.length && (len + w.p.length + 1 > MAX || fimFrase)) grupos.push([w]);
    else g.push(w);
  }
  const fimFala = a.character_end_times_seconds.at(-1)!;
  return grupos.map((g, k) => ({
    texto: g.map((x) => x.p).join(" "),
    ini: g[0].ini,
    fim: k + 1 < grupos.length ? grupos[k + 1][0].ini : Math.min(fimFala + 0.6, duracaoShot - atrasoFala(i)),
  }));
}

const Legenda: React.FC<{ i: number; duracao: number }> = ({ i, duracao }) => {
  const frame = useCurrentFrame();
  const t = frame / FPS - atrasoFala(i);
  const trecho = trechos(i, duracao).find((x) => t >= x.ini - 0.05 && t < x.fim);
  if (!trecho) return null;
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: "center", paddingBottom: 56, pointerEvents: "none" }}>
      <div style={{
        fontFamily, fontWeight: 700, fontSize: 50, lineHeight: 1.25, color: "#fff", textAlign: "center",
        background: "rgba(28,39,53,.9)", padding: "16px 34px", borderRadius: 22, maxWidth: 1600,
        boxShadow: "0 10px 30px rgba(0,0,0,.25)",
      }}>{trecho.texto}</div>
    </AbsoluteFill>
  );
};

// Selo da fase (antes → durante → depois), no canto, com o ponto urucum.
export const SeloFase: React.FC<{ fase: string }> = ({ fase }) => (
  <div style={{
    position: "absolute", left: 36, top: 30, fontFamily, fontWeight: 700, fontSize: 22, color: CREME,
    background: "rgba(28,39,53,.88)", padding: "8px 18px 8px 14px", borderRadius: 999, display: "flex", alignItems: "center", gap: 12,
    letterSpacing: 1.5, textTransform: "uppercase",
  }}>
    <span style={{ width: 12, height: 12, borderRadius: 6, background: URUCUM }} />{fase}
  </div>
);

export const Fade: React.FC<{ duracao: number; primeiro: boolean; children: React.ReactNode }> = ({ duracao, primeiro, children }) => {
  const frame = useCurrentFrame();
  const op = primeiro ? 1 : interpolate(frame, [0, DISSOLVE], [0, 1], { extrapolateRight: "clamp" });
  const fim = frame > duracao - 1 ? 0 : 1;
  return <AbsoluteFill style={{ opacity: op * fim }}>{children}</AbsoluteFill>;
};

export const DemoSapio: React.FC = () => {
  const { durationInFrames } = useVideoConfig();
  return (
    <AbsoluteFill style={{ backgroundColor: "#F9FBFF" }}>
      {SHOTS.map((s, i) => {
        const dur = quadros(s.duracao);
        return (
          <Sequence key={i} from={INICIOS[i]} durationInFrames={Math.min(dur, durationInFrames - INICIOS[i])} name={`shot ${i + 1}`}>
            <Fade duracao={dur} primeiro={i === 0}>
              {s.tipo === "clip" ? <ShotClip s={s} /> : s.tipo === "tela" ? <ShotTela s={s} /> : s.tipo === "plano" ? <ShotPlano duracao={s.duracao} /> : s.tipo === "meet" ? <ShotMeet /> : s.tipo === "whatsapp" ? <ShotWhatsApp /> : <Final />}
              {s.fase ? <SeloFase fase={s.fase} /> : null}
              <Legenda i={i} duracao={s.duracao} />
            </Fade>
            <Sequence from={quadros(atrasoFala(i))}>
              <Audio src={staticFile(`narracao/${String(i + 1).padStart(2, "0")}.mp3`)} />
            </Sequence>
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
