// Abertura da boca a partir do volume da voz do tutor (AnalyserNode). Sem custo nem demora extra.

/** Devolve uma função que lê o volume atual (0 a 1), com ataque rápido e soltura suave. */
export function criarMedidorBoca(analisador: AnalyserNode): () => number {
  analisador.fftSize = 1024;
  const buf = new Float32Array(analisador.fftSize);
  let atual = 0;
  return () => {
    analisador.getFloatTimeDomainData(buf);
    let soma = 0;
    for (let i = 0; i < buf.length; i++) soma += buf[i] * buf[i];
    const rms = Math.sqrt(soma / buf.length);
    const alvo = Math.min(1, Math.max(0, (rms - 0.012) * 7));
    atual += (alvo - atual) * (alvo > atual ? 0.6 : 0.22);
    return atual;
  };
}

/**
 * Áudio de exemplo sem arquivo: "sílabas" sintéticas (onda dente-de-serra filtrada,
 * com envelope em ritmo de fala). Serve para testar a boca na /tutor/teste.
 */
export function tocarSilabas(ctx: AudioContext, destino: AudioNode): () => void {
  const osc = ctx.createOscillator();
  osc.type = "sawtooth";
  osc.frequency.value = 150;
  const filtro = ctx.createBiquadFilter();
  filtro.type = "bandpass";
  filtro.frequency.value = 900;
  filtro.Q.value = 1.2;
  const ganho = ctx.createGain();
  ganho.gain.value = 0;
  osc.connect(filtro).connect(ganho).connect(destino);
  osc.start();

  let t = ctx.currentTime + 0.05;
  const fim = t + 30;
  while (t < fim) {
    const pausa = Math.random() < 0.15; // pausa entre "frases"
    const dur = pausa ? 0.35 + Math.random() * 0.3 : 0.12 + Math.random() * 0.16;
    if (!pausa) {
      const pico = 0.25 + Math.random() * 0.35;
      ganho.gain.setTargetAtTime(pico, t, 0.02);
      ganho.gain.setTargetAtTime(0.02, t + dur * 0.7, 0.03);
      osc.frequency.setTargetAtTime(130 + Math.random() * 60, t, 0.05);
      filtro.frequency.setTargetAtTime(600 + Math.random() * 1200, t, 0.04);
    }
    t += dur;
  }
  ganho.gain.setTargetAtTime(0, fim, 0.05);
  osc.stop(fim + 0.3);
  return () => { try { osc.stop(); } catch { /* já parou */ } osc.disconnect(); ganho.disconnect(); };
}
