# Roteiro do vídeo de reserva da demo (T09/T49)

> Plano B do pitch: se o Meet, o Recall ou a internet falharem às 16h30, este vídeo toca no lugar da demo ao vivo.
> Duração alvo: **~90 s**. Arco do pitch: **professor registra → aluno reforça → professor vê o que travou** (antes → durante → depois).
> Personas: **Prof. Rita** (Biologia) e **Ana Lima** (2º EM), que viu meiose com ela e não entendeu.
> Produção: **Remotion + ffmpeg + motion effects** (T49). Não é gravação manual — toda tela vem do produto real (PNG ou clip), nada inventado.

## 1. Shot list

Base: **`https://sapio-edu.vercel.app`** (a URL antiga `tutor-digital-hackia.vercel.app` foi removida — não use).
Marca: **Sapio** (sem acento). Ids fixos do seed:

- Ana (`aluno_id`): `30000000-0000-4000-8000-000000000001`
- Aula de Meiose entregue: `90000000-0000-4000-8000-000000000001`

| # | Tempo | Tela / rota | Ação | O que aparece | Narração |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:06 (6 s) | `/professor/entrar` → `/professor` | Clicar **Prof. Rita** → wizard de registro (turma → assunto) | Portal do professor, disciplina fixa dela | "A Prof. Rita registra o que ensinou em sala: meiose, no segundo ano." |
| 2 | 0:06–0:11 (5 s) | `/entrar` | Clicar **Ana Lima** | Tela nova com "O tutor que não espera você perguntar", cartões Antes/Durante/Depois | "A Ana, aluna dela, não entendeu a matéria. Ela entra no Sapio." |
| 3 | 0:11–0:19 (8 s) | `/marcar` | **Biologia** → sugestão "meiose" do cronograma → confirmar dia/hora | O tema vem do cronograma da turma (inclusive do registro da Rita) | "Ela marca um reforço. O tutor já sugere o tema, porque conhece o cronograma da escola." |
| 4 | 0:19–0:25 (6 s) | `/minhas-aulas` | Selo virar **Preparada** + link do Meet | "Aula agendada!" → Preparada | "Na hora, o tutor prepara a aula com o livro e o cronograma — e já deixa o Meet pronto." |
| 5 | 0:25–0:31 (6 s) | Plano da aula (Supabase `aulas.plano` ou detalhe na página) | Rolar o JSON | `roteiro`, `desenhos_previstos`, `perguntas_checagem`, `ponte_com_a_escola` | "O plano tem ponte com a escola, explicação em blocos e desenho previsto." |
| 6 | 0:31–0:44 (13 s) | `/quadro/teste?limpo=1&exemplo=0` | Só abrir; o quadro se desenha sozinho | Caderno: célula, cromossomo, fluxo prófase→telófase, passo atual em destaque | "Durante a aula, o tutor entra no Meet, fala por voz e desenha neste quadro, no ritmo da fala." |
| 7 | 0:44–0:54 (10 s) | `/aulas/90000000-0000-4000-8000-000000000001` | Topo (selo **Material disponível**) → rolar Tópicos e Resumo | 4 tópicos com instante e fala citada; resumo ligado ao capítulo | "Depois da aula, chega o material: tópicos com o momento exato da fala, resumo ligado ao livro…" |
| 8 | 0:54–1:02 (8 s) | Mesma página, **Slides de revisão** | Carrossel do slide 2 ao 5 | Desenhos do quadro viram slides: cromossomo, fluxo 2n→n, 2n=46 ⇒ n=23 | "…slides com os mesmos desenhos do quadro…" |
| 9 | 1:02–1:12 (10 s) | Mesma página, **Conversar com a aula** | Digitar "o que é crossing-over?" → Perguntar | Resposta citando o trecho e o instante da aula | "…e ela conversa com a aula. O tutor responde com o que foi dito e mostra quando foi dito." |
| 10 | 1:12–1:19 (7 s) | `/professor/painel?turma=<id 2º EM>` | Rolar "O que você ensinou × o que travou" | O registro da Rita cruzado com as dúvidas da Ana; tópicos quentes | "E a Prof. Rita vê no painel o que a turma perguntou ao tutor — o que travou depois da aula dela." |
| 11 | 1:19–1:25 (6 s) | `/responsavel/30000000-0000-4000-8000-000000000001` | Painel do responsável | Aulas da Ana, dificuldades registradas | "O responsável acompanha tudo, sem diagnóstico e com consentimento." |
| 12 | 1:25–1:30 (5 s) | Cartão final | — | Coruja + "Sapio · um tutor que trabalha antes, durante e depois da aula" | "Não é um chatbot: é um tutor que trabalha antes, durante e depois da aula." |

## 2. Produção (Remotion + ffmpeg)

- **Projeto:** `docs/video/video-sapio/` (Remotion local; `node_modules` e `out/` fora do git — conferir `.gitignore`).
- **Assets reais, nada inventado:**
  - Telas estáticas → PNGs 1920×1080 de `docs/video/shots/` (re-gerar com `node docs/video/capturar-shots.mjs` — ver §6). Recapturar **depois** do último deploy para pegar o visual final.
  - Partes animadas (quadro se desenhando, chat em streaming, fluxo do marcar) → clipes reais do navegador via Playwright `recordVideo` ou sequência de frames → ffmpeg.
  - Cartões de texto só com os textos desta tabela; paleta/tipografia da marca em `web/DESIGN.md` (coruja, tinta, creme, urucum).
- **Motion:** Ken Burns/pan leve nas telas estáticas, zoom no detalhe que a narração cita, cursor animado sobre os botões clicados, transições secas ou dissolves curtos. Sem efeito que sugestione UI inexistente.
- **Narração:** ElevenLabs TTS — chave `ELEVEN_API_KEY` em `~/.hackathon.env` (nunca commitar). Voz feminina pt-BR; textos = coluna Narração. Sem trilha sonora.
- **Legendas embutidas** sincronizadas com a narração — o vídeo precisa funcionar sem som no palco.
- **Saída:** `docs/video/demo-sapio.mp4`, 1920×1080, 30 fps, H.264, ~90 s. **Fora do git.**
- **Verificação:** `ffprobe` (duração ~90 s, 1920×1080), abrir o mp4, conferir legendas e legibilidade a 100%.

## 3. Estado necessário antes de capturar

- [ ] **Site publicado** `https://sapio-edu.vercel.app` no deploy mais recente (telas de entrada novas e marca Sapio já estão no ar).
- [ ] **Aula de Meiose da Ana** `90000000-…-0001` em **Material disponível** (tópicos, resumo, slides, exercícios, transcrição).
- [ ] **`/minhas-aulas` da Ana limpa** — sem aulas de teste antigas.
- [ ] **Cronograma do 2º EM** com "Meiose I e crossing-over" (Prof. Rita) — é o que alimenta a sugestão do shot 3.
- [ ] **Chave de IA** ativa para a conversa com a aula responder (shot 9; aquecer com uma pergunta antes).
- [ ] **Cookies assinados** para captura: `aluno_id` e `professor_id` no formato `id.hmac` (ver `web/src/lib/sessao.ts` e `sessao-professor.ts`; segredo em `~/.hackathon.env` / `web/.env`). O script aceita `ALUNO_COOKIE=…` por env — estender para professor se necessário.

## 4. Onde salvar

- **Arquivo final:** `docs/video/demo-sapio.mp4` (local, fora do git). Cópia no Drive do time + link não listado no YouTube.
- **Link:** colar no `docs/SUBMISSAO.md` (seção do vídeo) e no `README.md`.
- **Prints de apoio:** `docs/video/shots/*.png` — plano C se até o vídeo falhar.

## 5. Uso no palco

- Vídeo **baixado no notebook**, aberto no VLC ou numa aba própria, **parado no primeiro quadro**. Ordem das abas: demo ao vivo → vídeo → slides.
- Se o tutor não entrar no Meet em ~15 s ou a voz não responder: "vamos mostrar a gravação da mesma aula" e dá play. Não depurar no palco.
- Tela cheia; som baixo ou mudo — quem apresenta narra por cima, as legendas cobrem o resto.

## 6. Captura automática dos prints

`docs/video/capturar-shots.mjs` abre o Chromium do Playwright via CDP (sem instalar nada), entra como a Ana e salva PNGs 1920×1080 (zoom 125%):

```bash
node docs/video/capturar-shots.mjs                                    # local
BASE=https://sapio-edu.vercel.app node docs/video/capturar-shots.mjs  # produção
ALUNO_COOKIE="<id>.<hmac>" node docs/video/capturar-shots.mjs         # cookie assinado
```

Telas: `01-entrar`, `02-aula-topo`, `03-aula-slides`, `04-marcar`, `05-minhas-aulas`, `06-quadro-meiose`, `07-progresso`, `09-professor-entrar`, `10-professor-painel`.

### Vídeo montado (T49)

Projeto em `docs/video/video-sapio/` (ver o README de lá): `npm run capturar` grava clipes reais do site,
`npm run narracao` gera a voz (ElevenLabs) e `npm run render` sai em `docs/video/demo-sapio.mp4` (fora do git).
