# Pesquisa: Mento (mentoedu.vercel.app) — reverse-engineering (T20)

> Feita em 28/11 por Bruno/Devin. Método: leitura do site ao vivo, dos bundles JS do
> Next.js (chunks `/_next/static/immutable/chunks/*.js`) e chamadas à API pública do
> backend (uma sessão de teste criada, dois turnos). **Nenhum código copiado.**

## Atenção: o repositório sugerido NÃO é o produto

`github.com/morluto/rea` é **"REA: Reverse Engineer Anything"** — um servidor MCP/CLI de
engenharia reversa de binários (Frida, Hopper, Ghidra), licença MIT. Não tem relação com o
Mento; a hipótese da tarefa estava errada. **O código-fonte do Mento não é público** — os
bundles deixam vazar que é um monorepo pnpm com `packages/tutor/src/diagram`. Toda a análise
abaixo vem de observação externa (frontend minificado + API pública), então os "arquivos"
citados são os chunks do bundle ou endpoints da API.

## O que o produto faz

O Mento é um companheiro de estudos com IA para o Ensino Fundamental II (7º–9º ano). O aluno
escolhe a matéria — cada matéria tem "apostilas" do professor em PDF indexadas por capítulos
e lições — e conversa por **voz** ou **texto** numa "session". O tutor explica por fala,
escreve e desenha numa **lousa** com animação de escrita à mão, grifa e circula trechos do
que escreveu, cita página e trecho do material do professor, faz **perguntas de verificação
interativas** (incluindo arrastar evento numa linha do tempo) e, ao fim, gera **insights
pedagógicos** para um painel do professor (`/professor`, "sem nota e sem ranking"). É quase
o mesmo produto que o nosso, com duas diferenças grandes: **não usa Google Meet** — a sessão
acontece na própria página — e a voz é **por turnos** (não realtime bidirecional).

## Stack e arquitetura deles

| Peça | Escolha | Evidência |
| --- | --- | --- |
| Frontend | Next.js (App Router, Turbopack, RSC), React, Tailwind v4, zod, DOMPurify | HTML, chunks, allowlist de sanitização no bundle |
| Deploy front | Vercel | domínio `mentoedu.vercel.app` |
| Backend | Node + **Fastify** ("Route not found" típico) num único serviço | `https://mento-7m5j.onrender.com` |
| Banco | **MongoDB** (`/api/health` → `"mongo":"connected"`, ids são ObjectIds) | health + payloads |
| Deploy back | Render | hostname |
| STT | **Deepgram Nova-3** via WebSocket direto do navegador; token efêmero por `POST /api/voice/token` (JWT escopo `asr:write`, ~30 s), params: linear16/16 kHz/mono, `interim_results`, `endpointing=300`, `utterance_end_ms=1000`, `vad_events`, `smart_format` | resposta real do endpoint |
| LLM | não identificável (server-side); gera um **"script" de ações** por turno, transmitido por SSE | `POST /api/sessions/<id>/turn` |
| TTS | provedor não confirmado; áudio `pcm_s16le_24000` pré-renderizado por fala e servido em `GET /api/tts/<action_id>` (o formato sugere ElevenLabs `pcm_24000`) | eventos `tutor_action.speak` |
| Voz (caminho) | **cascata por turnos**: mic→AudioWorklet PCM16→WebSocket Deepgram → `POST /turn` (SSE com ações) → clips TTS em sequência. **Sem WebRTC, sem LiveKit, sem Meet** | chunks `0xu4t…`, `3uswhh…` |
| Quadro | elementos HTML sanitizados (DOMPurify) + **SVG com resolver determinístico**; animação "escrita à mão" | chunk `19f6cp…` |
| Sessão | event-sourced: `GET /api/sessions/<id>` devolve `events[]` completos | API |
| Resiliência | `NEXT_PUBLIC_MOCK_API` (backend inteiro simulado no cliente), `NEXT_PUBLIC_TURN_SOURCE=fixture`, `GET /api/dev/fixture-turn` (SSE com `at_ms` = replay cronometrado de roteiro gravado) | chunk `3zbdtz…` |

### API descoberta (Fastify, `/api/...`)

`GET /subjects` · `GET /subjects/<id>` · `GET /materials` (PDF→pipeline `queued→extracting→embedding→done`, com `chapters` e `sequence` de lições `L1..Ln` + `taught_in_class`) · `GET/POST /sessions` · `GET /sessions/<id>` (session + events) · `POST /sessions/<id>/turn` (**SSE**) · `POST /sessions/<id>/board` (edições idempotentes) · `POST /sessions/<id>/end` · `POST /sessions/<id>/resume` · `POST /voice/token` · `GET /tts/<action_id>` · `GET /students`, `/students/<id>`, `/students/<id>/insights`, `/insights`, `/overview` · `GET /stream/teacher` (SSE: `insight_created`, `analysis_status`).

### Modelo de turno (o coração)

O cliente guarda o log de eventos da sessão e manda só o que é novo:
`POST /sessions/<id>/turn {modality, appended:[user_message|verification_answer|…]}`
→ SSE devolve, em ordem: eventos `action` (`{order, action:{id, name, args}}`), `speech_alignment`
(`{action_id, words:[{word,start_ms,end_ms}]}` — karaokê da fala), `script_done`, e
`turn_done{timing:{context_ready_ms, llm_first_token_ms, first_action_ms, tts_first_byte_ms, script_done_ms}}`.

**As 13 ações do tutor**: `speak`, `write_text`, `write_timeline`, `highlight`,
`circle_annotate`, `draw`, `draw_result`, `update_element`, `remove_element`,
`ask_verification`, `draw_diagram`, `move_element`, `place_element`.
Detalhes que valem ouro (vistos em turno real):

- `speak.args.sources`: `[{material_id, page, quote}]` — **citação RAG por fala**.
- `speak.args.audio_url` + `audio_format:"pcm_s16le_24000"` — TTS pré-renderizado por fala,
  tocado em sequência; cliente faz prefetch.
- `write_text.args`: `{id, column:"main|visuals|side", html(<4 kB), purpose}` — o quadro
  tem colunas; o HTML é sanitizado (MathML/SVG permitidos).
- `highlight`/`circle_annotate`: `{target_id, text_to_match, color}` — anota **por cima**
  de texto já escrito, localizando o trecho pelo texto.
- `ask_verification`: `{verification_id, concept, concept_key, question, kind:
  explain|transfer|place_on_timeline}` → resposta vira `correct|partial|incorrect` e
  alimenta o motor de regras.
- `draw_diagram`: o LLM emite **shapes semânticas** — `{"kind":"arrow",
  "from":{"ref":"bloco","side":"right"}, "dir":"right","magnitude":20,"label":"P = 20 N"}`,
  `{"kind":"rect","on":{"ref":"chao","t":0.42}}` — e um **resolver determinístico** converte
  para coordenadas num view box normalizado (`{w:160,h:100}`). Golden tests do resolver
  (`pnpm diagrams:golden`). `draw`+`draw_result`: `draw` leva `prompt` de imagem,
  `draw_result` troca por um SVG gerado/pronto (na demo: `/demo/*.svg`).

Latência medida ao vivo: `context_ready` ≈ 0,5 s, `llm_first_token` ≈ 1,2–2,3 s,
`first_action` ≈ 2,3–3 s, `script_done` ≈ 7 s por turno.

## O que APROVEITAR

1. **Script ordenado de ações por turno (fala entrelaçada com desenho).**
   Em vez de tool calls ad hoc, o tutor emite `speak`/`write_text`/`highlight`/`draw_diagram`
   numa sequência com `order` — fala e quadro nascem sincronizados. Resolve exatamente a
   nossa "regra de sincronia" (spec 04: `desenhar` antes de falar). No nosso caso: o plano
   por blocos da D08 já tem `explicacao`+`desenho_previsto`; podemos pedir ao agente de voz
   uma mini-lista ordenada por bloco, e o mascote toca em sequência.
   Onde está: `tutor_action` events (`GET /api/sessions/<id>`), chunk `19f6cp…` (despachante
   de ações `a9={speak:async…}`).

2. **Resolver semântico→geométrico para o quadro (`draw_diagram`).**
   LLM descreve shapes com referências relativas (`on:{ref,t}`, `from:{ref,side}`, `dir`,
   `magnitude`, `label`); código resolve pixels. O modelo nunca calcula coordenada — muito
   mais confiável que pedir SVG bruto. Encaixa direto na nossa spec 05/D08
   (`desenho_previsto:{tipo,conteudo,area}` → grade → renderer). Ideia concreta: nossos 7
   `tipo`s + `area` da grade viram args semânticos; o renderer resolve posição/tamanho.
   Golden tests = snapshot do resolver. Onde: fixture "Golden draw_diagram examples" no
   chunk `19f6cp…` (leaked path `packages/tutor/src/diagram`).

3. **Animação "escrita à mão" barata e bonita.**
   Todo `path` do SVG recebe `pathLength:1, strokeDasharray:1` e `strokeDashoffset` anima
   1→0 em ~700 ms `ease-in-out`; grupos `g[data-shape-index]` entram escalonados; um cursor
   de "caneta" segue `getPointAtLength()`. Substitui stroke-dash por path sem libs.
   É exatamente o "parecer professor no quadro (0,5–1,5 s/elemento)" da spec 05.
   Onde: chunk `19f6cp…` (renderer SVG + reveal).

4. **Anotação por `text_to_match` sobre elemento existente.**
   `highlight`/`circle_annotate` acham o trecho dentro do elemento alvo e rabiscam em volta
   (o traço "tremido" é gerado deterministicamente a partir do `action_id`). Melhora o
   nosso `destacar(id)` da D08: destacar *a parte relevante*, não o bloco inteiro.
   Onde: payloads de `tutor_action`, renderer `data-mark-for`/`data-circle-for` no chunk `19f6cp…`.

5. **Cascata de voz por turnos como plano B da sala própria.**
   Deepgram (WS, token efêmero) + SSE de ações + clips TTS sequenciais = conversa por voz
   **sem WebRTC, sem LiveKit Cloud, sem VAD próprio** (endpointing/utterance_end do Deepgram
   resolvem fim de fala; o agente interrompe o clip ao detectar fala do aluno). Latência
   medida ~2,3 s até a primeira ação — pior que nossa meta (D11), mas é uma arquitetura
   inteira de reserva que cabe num fim de tarde. Se Realtime/LiveKit caírem: browser→
   Deepgram + nossa rota SSE + ElevenLabs `pcm_24000` clips + AudioContext.
   Onde: `POST /api/voice/token` (params Deepgram na íntegra), chunks `3uswhh…` (AudioWorklet
   `pcm16k-chunker`, `KeepAlive` a cada 4 s mutado, `CloseStream`) e `0xu4t…`.

6. **Detecção de eco/barge-in por sobreposição léxica.**
   Comparam o transcript interim do aluno com o texto do tutor: overlap ≥ `echoThreshold`
   (0,8) → `"echo"` (ignora); senão → `"interrupt"`. Simples e resolve falso turn quando o
   microfone capta a própria fala do bot — risco real no nosso caminho Meet (a página do
   mascote republica áudio da reunião). Onde: chunk `0xu4t…` (função de decisão
   `{decision:"echo"|"interrupt", overlap}`).

7. **Verificações interativas no quadro (`ask_verification`).**
   `kind: explain|transfer|place_on_timeline` vira elemento clicável/arrastável (ex.: aluno
   posiciona "1831" na linha do tempo); a resposta `correct|partial|incorrect` alimenta o
   motor de regras. Nossas `checagem` por bloco (D08) hoje são só faladas — um formato
   interativo no quadro é diferencial de demo forte. `board_select`/`quick_action` (o aluno
   clica num elemento e isso vira `user_message` para o tutor) é a outra metade da ideia.
   Onde: eventos `verification_asked`, schemas zod no chunk `2qg-kj…`.

8. **Telemetria de latência por turno embutida no protocolo.**
   `turn_timing` com `context_ready_ms, llm_first_token_ms, first_action_ms,
   tts_first_byte_ms, script_done_ms` — medem nosso P50/P90 da D11 por etapa, não por chute.
   Barato: gravar esses campos por turno em `aula_transcricao`/`quadro_eventos` ou log.

9. **Modo demo/fixture de ponta a ponta (prioridade 2: resiliência da demo).**
   `NEXT_PUBLIC_MOCK_API` reimplementa o backend no cliente; `fixture-turn` repete um
   roteiro cronometrado (`at_ms`) com áudio pré-gerado — a demo roda **inteira offline**.
   Para nós: um "modo apresentação" com um turno gravado (voz+quadro+transcrição) cobre a
   falha do LiveKit/Recall no pitch, mais seguro que só o vídeo (T09). Onde: chunk
   `3zbdtz…` (mock client), `GET /api/dev/fixture-turn`, fixtures no chunk `19f6cp…`.

10. **Insights pós-sessão por regras determinísticas versionadas.**
    `rules-v1`: `P1_consistent, P2_resolved, P3_first_success, M1_single_error,
    M2_needs_hints, R1_repeated_errors, R3_recurring`; cada insight carrega `diagnosis:
    prerequisite` com `root_cause.lesson_id` e sugestão ("retomar L2 antes de avançar").
    Analytics explicável > LLM livre. Alimenta nosso `pontos_de_atencao` (D08) e o
    "Meu progresso" (spec 07): regras simples sobre `exercicios_respostas`+`aula_duvidas`,
    com SSE `/stream/teacher` como inspiração para o resumo do responsável (spec 08,
    framing "sem nota e sem ranking"). Onde: `GET /api/insights`, `/overview`, payloads reais.

11. **Boca do mascote pelo volume sem LiveKit (se precisar).**
    PCM Int16→Float32→`AudioBuffer`→`AnalyserNode` (fftSize 256) antes do destination — é o
    volume que anima a boca (D07) no caminho alternativo de áudio; `speech_alignment`
    (word timings) permite karaokê na legenda. Onde: chunk `3uswhh…` (decoder PCM 24 kHz).

12. **Detalhes de protocolo que já estão mastigados.**
    `sendBeacon`/`fetch keepalive` para `end` (`end_reason:"beacon"`); `KeepAlive` a 4 s no
    socket Deepgram mutado; edições de quadro idempotentes com `edit_id`
    (`applied|already_applied|already_removed|element_not_found`) — o mesmo padrão que
    queremos para `quadro_eventos` retransmitidos.

## O que NÃO aproveitar

- **Fastify + MongoDB + Render.** Nossa decisão (D06/D12) é Next.js routes na Vercel +
  Supabase/Postgres, e o núcleo já está em `supabase/migrations`/`web/src/nucleo`. Trocar
  agora é suicídio de cronograma; e o modelo relacional+RLS do Supabase serve melhor à LGPD
  de menor que um Mongo solto.
- **Cascata de voz por turnos como caminho principal.** ~2,3–3 s até a primeira ação e o
  script inteiro precisa ser TTS-ado por trecho; não é conversa fluida. Nossa arquitetura
  (D03/D11: Realtime+ElevenLabs via LiveKit Agents, Recall no Meet) já está decidida,
  testada e é mais ambiciosa. A cascata fica só como plano B documentado.
- **`draw` por prompt de imagem.** `draw`+`draw_result` delega a ilustração a geração de
  imagem server-side (na demo deles eram SVGs prontos em `/demo/`). É custo/latência/
  incógnita — nossos elementos declarativos + resolver cobrem a necessidade.
- **`write_text` com HTML bruto.** Funciona (com DOMPurify rigoroso), mas elementos tipados
  (nosso vocabulário de 7 tipos) são mais seguros e mais fáceis de serializar para o
  pós-aula. Se um dia aceitarmos HTML do LLM, DOMPurify com allowlist deles é o modelo.
- **Tela sem sala de chamada.** O produto deles não entra em Meet — a sessão é a própria
  página. Nosso diferencial é justamente entrar na chamada real (D05/D10).
- **Escopo pedagógico estreito.** EF II (7º–9º), materiais fixos por matéria, sem
  agendamento/WhatsApp/responsável. Não mapeia para o nosso escopo (6º–3º médio, Meet,
  WhatsApp, consentimento).
- **O código em si.** Não é público e, mesmo que fosse, código de terceiros não entra no
  repo (regra do hackathon + D04). Vale só inspiração.

## Riscos e licença

- `morluto/rea`: MIT, porém **é outro produto** — nada a reusar de lá.
- **Fonte do Mento: não pública.** A análise usou apenas o que o produto expõe publicamente
  (HTML, bundles minificados, API REST aberta sem auth). Endpoints, formatos de evento,
  vocabulário de ações e parâmetros de protocolo são ideias/fatos — não são copyrightable.
  Nenhum código, asset ou prompt foi copiado para o nosso repositório.
- O JWT do Deepgram exposto pelo endpoint deles é da conta deles — serviu só para confirmar
  o padrão "token efêmero por escopo". Não usar.
- Comportamento durante a pesquisa: uma sessão e dois turnos criados na API deles (uso
  normal, sem auth, sem loop agressivo).
