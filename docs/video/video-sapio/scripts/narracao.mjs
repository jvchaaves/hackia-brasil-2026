// T49 · Narração do vídeo (ElevenLabs TTS com timestamps por caractere).
// Textos = coluna "Narração" de docs/VIDEO-ROTEIRO.md. A chave vem do ambiente:
//   set -a; . ~/.hackathon.env; set +a; node scripts/narracao.mjs
// Saída: public/narracao/NN.mp3 + public/narracao/NN.json (alinhamento, usado nas legendas).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NARRACAO } from "../src/roteiro.ts";

const CHAVE = process.env.ELEVEN_API_KEY;
if (!CHAVE) throw new Error("ELEVEN_API_KEY ausente (source ~/.hackathon.env)");
// "Carla - Clear, Confident and Firm": voz feminina brasileira da biblioteca da ElevenLabs.
// (A voz do agente, "Alice", é britânica e soava como português de Portugal.)
const VOZ = process.env.VOZ ?? "7eUAxNOneHxqfyRS77mW";
// Velocidade: 1,2 é o máximo da ElevenLabs; o resto vem do atempo do ffmpeg (total ≈ 1,31×, 25% acima da 1ª versão).
const VEL_TTS = 1.2;
const ATEMPO = Number(process.env.ATEMPO ?? 1.094);
const SAIDA = join(import.meta.dirname, "../public/narracao");
mkdirSync(SAIDA, { recursive: true });

for (const [i, texto] of NARRACAO.entries()) {
  const nome = String(i + 1).padStart(2, "0");
  if (existsSync(join(SAIDA, `${nome}.mp3`)) && !process.env.REFAZER) { console.log(`= ${nome}`); continue; }
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOZ}/with-timestamps?output_format=mp3_44100_128`, {
    method: "POST",
    headers: { "xi-api-key": CHAVE, "content-type": "application/json" },
    body: JSON.stringify({
      text: texto,
      model_id: "eleven_multilingual_v2",
      language_code: "pt",
      voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.15, speed: VEL_TTS },
    }),
  });
  if (!r.ok) throw new Error(`${nome}: ${r.status} ${await r.text()}`);
  const j = await r.json();
  const bruto = join(SAIDA, `${nome}.bruto.mp3`);
  writeFileSync(bruto, Buffer.from(j.audio_base64, "base64"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", bruto, "-af", `atempo=${ATEMPO}`, "-c:a", "libmp3lame", "-b:a", "160k", join(SAIDA, `${nome}.mp3`)]);
  rmSync(bruto);
  const a = j.alignment;
  for (const k of ["character_start_times_seconds", "character_end_times_seconds"]) a[k] = a[k].map((t) => t / ATEMPO);
  writeFileSync(join(SAIDA, `${nome}.json`), JSON.stringify({ texto, voz: VOZ, alinhamento: a }));
  console.log(`✓ ${nome} ${a.character_end_times_seconds.at(-1).toFixed(2)} s`);
}
