# Vídeo demo do Sapio (T49)

Remotion + ffmpeg, fiel a `docs/VIDEO-ROTEIRO.md` (mais 3 trechos pedidos: Meet, progresso/redação e WhatsApp).
Toda tela vem do produto real em `https://sapio-edu.vercel.app`; as
legendas são sincronizadas pelos tempos de cada palavra (whisper-1). A voz atual (v3) é a `marin` do
`gpt-4o-mini-tts` em português do Brasil, gravada numa tomada só e cortada por frase; cada shot dura
exatamente o seu trecho de fala, então a narração corre sem buracos entre os cortes. O trecho do
WhatsApp é uma conversa simulada (revisão da Ana 48 h depois e relatório da semana para a mãe, Paula).

```bash
cd docs/video/video-sapio
npm install
npm run capturar                                   # clipes e telas do site (public/clips, public/telas)
set -a; . ~/.hackathon.env; set +a; node scripts/narracao-continua.mjs  # voz atual (marin, tomada única); TOMADA=x.wav reaproveita uma gravação
# node scripts/narracao-openai.mjs → v2 (uma chamada por frase, acelerada; SO=10,11 refaz só algumas)
# npm run narracao  → ElevenLabs (voz brasileira exige plano Creator; a chave atual é free e esgotou a cota)
npm run render                                     # out/demo-sapio.mp4 → ../demo-sapio.mp4
npm run gif                                        # GIF do README (~26 s, 800 px): out/sapio-demo.mp4 → ../../arte/sapio-demo.gif
npm run studio                                     # pré-visualizar e ajustar
```

- `src/falas.ts`: textos da narração. `src/roteiro.ts`: a montagem de cada shot (durações vêm de `public/narracao/tempos.json`) (trecho do clipe, velocidade, câmera).
- `src/Video.tsx`: câmera (Ken Burns/zoom), cursor nos cliques gravados, legendas, plano JSON, cartão final.
- `src/Gif.tsx`: o GIF do README, com os mesmos clipes, câmera parada e uma legenda fixa por passo (passa de 10 MB com o zoom contínuo do vídeo).
- `scripts/capturar.mjs`: grava via screencast do DevTools. Não envia o registro da professora nem
  confirma a aula no /marcar (não cria aula, Meet nem bot em produção). `SO=06,09` regrava só alguns.
  Com `RESPONSAVEL_LINK=<link do WhatsApp>` fotografa o painel real do responsável (shot 11).
- `public/plano-meiose.json`: o `aulas.plano` da aula de Meiose da Ana, extraído de `supabase/seed.sql`.
- O ffmpeg do Fedora não tem libx264: a captura passa os quadros para o ffmpeg do Remotion codificar.
