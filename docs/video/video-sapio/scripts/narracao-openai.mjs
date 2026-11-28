// T49 · Narração pela OpenAI (gpt-4o-mini-tts, português do Brasil) — usada porque a chave
// da ElevenLabs é do plano free e esgotou a cota. Mesmo formato de saída de narracao.mjs:
//   public/narracao/NN.mp3 + NN.json ({ texto, alinhamento } com tempos por caractere),
// os tempos vêm das palavras transcritas pelo whisper-1 sobre o próprio áudio.
//   set -a; . ~/.hackathon.env; set +a; node scripts/narracao-openai.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NARRACAO } from "../src/roteiro.ts";

const CHAVE = process.env.OPENAI_API_KEY;
if (!CHAVE) throw new Error("OPENAI_API_KEY ausente (source ~/.hackathon.env)");
const VOZ = process.env.VOZ ?? "coral";
const INSTRUCOES =
  "Fale em português do Brasil, com sotaque brasileiro neutro (nunca português de Portugal). " +
  "Narradora de vídeo de produto educacional: voz feminina, acolhedora e confiante, ritmo ágil e claro.";
// Duração de cada fala na 1ª versão (ElevenLabs); a nova fica 25% mais rápida que ela.
const REF = [5.29, 4.74, 5.9, 6.32, 4.92, 6.78, 6.87, 3.16, 5.9, null, null, 6.87, null, 5.11];
const RAPIDEZ = Number(process.env.RAPIDEZ ?? 1.25);
const SAIDA = join(import.meta.dirname, "../public/narracao");
mkdirSync(SAIDA, { recursive: true });
const so = process.env.SO?.split(",").map(Number);

const duracao = (f) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]).toString());

async function falar(i) {
  const texto = NARRACAO[i];
  const nome = String(i + 1).padStart(2, "0");
  const bruto = join(SAIDA, `${nome}.bruto.mp3`);
  const r = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { authorization: `Bearer ${CHAVE}`, "content-type": "application/json" },
    body: JSON.stringify({ model: "gpt-4o-mini-tts", voice: VOZ, input: texto, instructions: INSTRUCOES, response_format: "mp3" }),
  });
  if (!r.ok) throw new Error(`${nome}: ${r.status} ${await r.text()}`);
  writeFileSync(bruto, Buffer.from(await r.arrayBuffer()));
  // Corta silêncio das pontas e acelera até a duração-alvo.
  const aparado = join(SAIDA, `${nome}.aparado.wav`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", bruto, "-af",
    "silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse", aparado]);
  const alvo = (REF[i] ?? texto.length * 0.078) / RAPIDEZ; // sem referência: mesmo ritmo médio da 1ª versão
  const atempo = Math.min(Math.max(duracao(aparado) / alvo, 0.8), 1.8);
  const mp3 = join(SAIDA, `${nome}.mp3`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", aparado, "-af", `atempo=${atempo.toFixed(4)}`, "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "160k", mp3]);
  rmSync(bruto); rmSync(aparado);

  // Tempos por palavra (whisper) → tempos por caractere no formato da ElevenLabs.
  const form = new FormData();
  form.append("file", new Blob([readFileSync(mp3)], { type: "audio/mpeg" }), `${nome}.mp3`);
  form.append("model", "whisper-1");
  form.append("language", "pt");
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "word");
  const tr = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { authorization: `Bearer ${CHAVE}` }, body: form });
  if (!tr.ok) throw new Error(`${nome} (whisper): ${tr.status} ${await tr.text()}`);
  const ws = (await tr.json()).words ?? [];
  const total = duracao(mp3);
  const palavras = texto.split(" ");
  const fimFala = ws.at(-1)?.end ?? total;
  const inicioDe = (k) =>
    ws.length === palavras.length ? ws[k].start : (ws[0]?.start ?? 0) + (fimFala - (ws[0]?.start ?? 0)) * (palavras.slice(0, k).join(" ").length / texto.length);
  const characters = [], ini = [], fim = [];
  palavras.forEach((p, k) => {
    const t0 = inicioDe(k), t1 = k + 1 < palavras.length ? inicioDe(k + 1) : fimFala;
    for (const c of p) { characters.push(c); ini.push(t0); fim.push(t1); }
    if (k + 1 < palavras.length) { characters.push(" "); ini.push(t1); fim.push(t1); }
  });
  writeFileSync(join(SAIDA, `${nome}.json`), JSON.stringify({
    texto, voz: `openai/${VOZ}`,
    alinhamento: { characters, character_start_times_seconds: ini, character_end_times_seconds: fim },
  }));
  console.log(`✓ ${nome} ${total.toFixed(2)} s (antes ${REF[i]} s, atempo ${atempo.toFixed(2)}, palavras ${ws.length}/${palavras.length})`);
}

await Promise.all(NARRACAO.map((_, i) => (so && !so.includes(i + 1) ? null : falar(i))));
