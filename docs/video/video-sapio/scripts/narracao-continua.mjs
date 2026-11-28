// T49 v3 · Narração numa tomada só (gpt-4o-mini-tts, voz "marin", pt-BR), sem aceleração por frase.
// A fala inteira sai com prosódia contínua; depois é cortada nas pausas entre frases:
//   public/narracao/NN.mp3 + NN.json (mesmo formato de antes) e public/narracao/tempos.json
// com a duração de cada trecho, que o roteiro usa para casar cada shot com a fala.
//   set -a; . ~/.hackathon.env; set +a; node scripts/narracao-continua.mjs
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { NARRACAO } from "../src/falas.ts";

const CHAVE = process.env.OPENAI_API_KEY;
if (!CHAVE) throw new Error("OPENAI_API_KEY ausente (source ~/.hackathon.env)");
const VOZ = process.env.VOZ ?? "marin";
const RAPIDEZ = Number(process.env.RAPIDEZ ?? 1.06); // leve, igual para a fala toda
const INSTRUCOES =
  "Português do Brasil, sotaque brasileiro neutro (nunca português de Portugal). " +
  "Narradora de vídeo de produto educacional: voz feminina, calorosa, sorridente e confiante. " +
  "Ritmo natural e fluido, como quem conta uma história curta. Entre uma frase e outra, faça uma pausa curta e clara.";
const SAIDA = join(import.meta.dirname, "../public/narracao");
const TMP = join(SAIDA, ".tmp");
mkdirSync(TMP, { recursive: true });

const sh = (bin, args) => execFileSync(bin, args, { stdio: ["ignore", "pipe", "pipe"] }).toString();
const duracao = (f) => Number(sh("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]));

// 1) Tomada única (TOMADA=arquivo.wav reaproveita uma já gravada)
const tomada = join(TMP, "tomada.wav");
if (process.env.TOMADA) {
  sh("ffmpeg", ["-y", "-loglevel", "error", "-i", process.env.TOMADA, "-ar", "44100", "-ac", "1", tomada]);
} else {
  const r = await fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { authorization: `Bearer ${CHAVE}`, "content-type": "application/json" },
    body: JSON.stringify({ model: "gpt-4o-mini-tts", voice: VOZ, input: NARRACAO.join("\n\n"), instructions: INSTRUCOES, response_format: "wav" }),
  });
  if (!r.ok) throw new Error(`tts: ${r.status} ${await r.text()}`);
  const bruto = join(TMP, "bruto.wav");
  writeFileSync(bruto, Buffer.from(await r.arrayBuffer()));
  sh("ffmpeg", ["-y", "-loglevel", "error", "-i", bruto, "-af",
    `silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,atempo=${RAPIDEZ},loudnorm=I=-16:TP=-1.5:LRA=9`,
    "-ar", "44100", "-ac", "1", tomada]);
}
const total = duracao(tomada);
sh("ffmpeg", ["-y", "-loglevel", "error", "-i", tomada, "-c:a", "libmp3lame", "-b:a", "192k", join(SAIDA, "tomada.mp3")]);

// 2) Tempos por palavra da tomada inteira (whisper) e fronteira de cada frase pelo texto,
//    não pelas pausas (frases com ponto no meio têm pausas internas longas).
const form = new FormData();
form.append("file", new Blob([readFileSync(join(SAIDA, "tomada.mp3"))], { type: "audio/mpeg" }), "tomada.mp3");
form.append("model", "whisper-1");
form.append("language", "pt");
form.append("prompt", NARRACAO.join(" "));
form.append("response_format", "verbose_json");
form.append("timestamp_granularities[]", "word");
const tr = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { authorization: `Bearer ${CHAVE}` }, body: form });
if (!tr.ok) throw new Error(`whisper: ${tr.status} ${await tr.text()}`);
const ws = (await tr.json()).words ?? [];
const norm = (t) => t.normalize("NFD").replace(/[^a-zA-Z0-9]/g, "").toLowerCase();
// posição (em letras normalizadas) onde cada palavra do whisper termina
let acc = 0;
const fimLetras = ws.map((w) => (acc += norm(w.word).length));
const totalLetras = acc;
const roteiroLetras = NARRACAO.map((f) => norm(f).length);
const somaRoteiro = roteiroLetras.reduce((x, y) => x + y, 0);
let alvo = 0;
const cortes = [0];
const cortesIdx = [];
for (let i = 0; i < NARRACAO.length - 1; i++) {
  alvo += roteiroLetras[i];
  const pos = (alvo / somaRoteiro) * totalLetras;
  // prefere a ocorrência da última palavra da frase (seguida da 1ª da próxima) mais perto da posição estimada
  const ultima = norm(NARRACAO[i].split(" ").at(-1)), primeira = norm(NARRACAO[i + 1].split(" ")[0]);
  const nota = (j) => (norm(ws[j].word) === ultima ? 0 : 40) + (norm(ws[j + 1]?.word ?? "") === primeira ? 0 : 15);
  let k = 0, melhor = Infinity;
  fimLetras.forEach((f, j) => {
    if (j <= (cortesIdx.at(-1) ?? -1)) return;
    const custo = Math.abs(f - pos) + nota(j);
    if (custo < melhor) { melhor = custo; k = j; }
  });
  cortesIdx.push(k);
  const fimFrase = ws[k].end, proxima = ws[k + 1]?.start ?? fimFrase;
  cortes.push(Math.min(fimFrase + 0.15, (fimFrase + proxima) / 2));
}
cortes.push(total);
const palavrasDe = (t0, t1) => ws.filter((w) => w.start >= t0 - 0.05 && w.start < t1).map((w) => ({ start: Math.max(0, w.start - t0), end: w.end - t0 }));

// 3) Trechos + tempos por palavra (whisper) no formato da ElevenLabs
const tempos = [];
for (let i = 0; i < NARRACAO.length; i++) {
  const nome = String(i + 1).padStart(2, "0");
  const mp3 = join(SAIDA, `${nome}.mp3`);
  const t0 = cortes[i], t1 = cortes[i + 1];
  sh("ffmpeg", ["-y", "-loglevel", "error", "-ss", t0.toFixed(3), "-to", t1.toFixed(3), "-i", tomada, "-c:a", "libmp3lame", "-b:a", "192k", mp3]);
  const dur = duracao(mp3);
  tempos.push(dur);
  const texto = NARRACAO[i];
  const ws = palavrasDe(t0, t1);
  const palavras = texto.split(" ");
  const fimFala = ws.at(-1)?.end ?? dur;
  const comeco = ws[0]?.start ?? 0;
  const inicioDe = (k) =>
    ws.length === palavras.length ? ws[k].start : comeco + (fimFala - comeco) * (palavras.slice(0, k).join(" ").length / texto.length);
  const characters = [], cs = [], ce = [];
  palavras.forEach((p, k) => {
    const a = inicioDe(k), b = k + 1 < palavras.length ? inicioDe(k + 1) : fimFala;
    for (const c of p) { characters.push(c); cs.push(a); ce.push(b); }
    if (k + 1 < palavras.length) { characters.push(" "); cs.push(b); ce.push(b); }
  });
  writeFileSync(join(SAIDA, `${nome}.json`), JSON.stringify({
    texto, voz: `openai/${VOZ}`,
    alinhamento: { characters, character_start_times_seconds: cs, character_end_times_seconds: ce },
  }));
  console.log(`✓ ${nome} ${dur.toFixed(2)} s · palavras ${ws.length}/${palavras.length} · "${texto.slice(0, 40)}…"`);
}
writeFileSync(join(SAIDA, "tempos.json"), JSON.stringify(tempos.map((t) => Number(t.toFixed(3)))));
rmSync(TMP, { recursive: true, force: true });
rmSync(join(SAIDA, "tomada.mp3"), { force: true });
console.log(`total ${total.toFixed(1)} s`);
