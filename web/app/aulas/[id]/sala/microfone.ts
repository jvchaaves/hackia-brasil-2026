// T19 · Mutar o microfone sem mexer no useSala (fora da reserva).
// O useSala publica o microfone via livekit-client, que chama getUserMedia; aqui guardamos as
// faixas de áudio que saem dele e mutamos com `track.enabled = false` (o WebRTC manda silêncio,
// a publicação continua de pé). Quando o useSala expuser `alternarMicrofone`, trocar por ele.

const faixas = new Set<MediaStreamTrack>();
let original: MediaDevices["getUserMedia"] | null = null;
let usuarios = 0;

/** Instala a captura (idempotente). Devolve a função que desinstala. */
export function capturarMicrofone(): () => void {
  const md = typeof navigator !== "undefined" ? navigator.mediaDevices : undefined;
  if (!md?.getUserMedia) return () => undefined;
  if (usuarios++ === 0) {
    original = md.getUserMedia.bind(md);
    const base = original;
    md.getUserMedia = async (c?: MediaStreamConstraints) => {
      const stream = await base(c);
      for (const t of stream.getAudioTracks()) {
        faixas.add(t);
        t.addEventListener("ended", () => faixas.delete(t));
      }
      return stream;
    };
  }
  return () => {
    if (--usuarios > 0 || !original) return;
    md.getUserMedia = original;
    original = null;
    faixas.clear();
  };
}

/** Liga/desliga o som das faixas capturadas. Devolve se havia alguma faixa para mutar. */
export function definirMudo(mudo: boolean): boolean {
  let achou = false;
  for (const t of faixas) {
    if (t.readyState === "ended") { faixas.delete(t); continue; }
    t.enabled = !mudo;
    achou = true;
  }
  return achou;
}
