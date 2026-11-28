// T49 · Narração do vídeo (ElevenLabs TTS com timestamps por caractere).
// Textos = coluna "Narração" de docs/VIDEO-ROTEIRO.md. A chave vem do ambiente:
//   set -a; . ~/.hackathon.env; set +a; node scripts/narracao.mjs
// Saída: public/narracao/NN.mp3 + public/narracao/NN.json (alinhamento, usado nas legendas).
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NARRACAO } from "../src/roteiro.ts";

const CHAVE = process.env.ELEVEN_API_KEY;
if (!CHAVE) throw new Error("ELEVEN_API_KEY ausente (source ~/.hackathon.env)");
const VOZ = process.env.VOZ ?? "Xb7hH8MSUJpSbSDYk0k2"; // mesma voz feminina do agente (agente/voz.py)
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
      voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.15, speed: 1.05 },
    }),
  });
  if (!r.ok) throw new Error(`${nome}: ${r.status} ${await r.text()}`);
  const j = await r.json();
  writeFileSync(join(SAIDA, `${nome}.mp3`), Buffer.from(j.audio_base64, "base64"));
  writeFileSync(join(SAIDA, `${nome}.json`), JSON.stringify({ texto, alinhamento: j.alignment }));
  const a = j.alignment;
  console.log(`✓ ${nome} ${a.character_end_times_seconds.at(-1).toFixed(2)} s`);
}
