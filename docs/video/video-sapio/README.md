# Vídeo demo do Sapio (T49)

Remotion + ffmpeg, fiel a `docs/VIDEO-ROTEIRO.md`. Toda tela vem do produto real em
`https://sapio-edu.vercel.app`; a narração é ElevenLabs (mesma voz feminina do agente) e as
legendas são sincronizadas pelos tempos por caractere que a ElevenLabs devolve.

```bash
cd docs/video/video-sapio
npm install
npm run capturar                                   # clipes e telas do site (public/clips, public/telas)
set -a; . ~/.hackathon.env; set +a; npm run narracao   # public/narracao/NN.mp3 + .json (REFAZER=1 regrava)
npm run render                                     # out/demo-sapio.mp4 → ../demo-sapio.mp4
npm run studio                                     # pré-visualizar e ajustar
```

- `src/roteiro.ts`: textos da narração e a montagem de cada shot (trecho do clipe, velocidade, câmera).
- `src/Video.tsx`: câmera (Ken Burns/zoom), cursor nos cliques gravados, legendas, plano JSON, cartão final.
- `scripts/capturar.mjs`: grava via screencast do DevTools. Não envia o registro da professora nem
  confirma a aula no /marcar (não cria aula, Meet nem bot em produção). `SO=06,09` regrava só alguns.
  Com `RESPONSAVEL_LINK=<link do WhatsApp>` fotografa o painel real do responsável (shot 11).
- `public/plano-meiose.json`: o `aulas.plano` da aula de Meiose da Ana, extraído de `supabase/seed.sql`.
- O ffmpeg do Fedora não tem libx264: a captura passa os quadros para o ffmpeg do Remotion codificar.
