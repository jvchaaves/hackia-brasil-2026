# Sapio

**O tutor de reforço escolar que entra no Google Meet para ensinar.**

![Sapio: o tutor de reforço que entra no Meet para ensinar](docs/arte/sapio-capa.png)

> Site: [sapio-edu.vercel.app](https://sapio-edu.vercel.app) · Criado no Hack IA Brasil 2026, track **Educação**

O Sapio é um tutor digital para alunos do 6º ano do fundamental ao 3º do médio. Ele **marca a aula**, **se prepara com o material da escola** (cronograma da turma e livro adotado) e **entra no Google Meet para ensinar por voz, desenhando no quadro**. Depois da aula, entrega resumo, exercícios corrigidos e uma conversa com a própria aula.

## Veja em 26 segundos

![Demonstração do Sapio: o aluno marca a aula, o Sapio monta o plano, entra no Meet desenhando no quadro, entrega o material e a professora acompanha a turma](docs/arte/sapio-demo.gif)

Todas as telas são do site publicado. O vídeo completo e narrado, de onde vem este GIF, fica em [`docs/video/video-sapio`](docs/video/video-sapio).

## Não é um chatbot

É um funcionário digital que trabalha antes, durante e depois da aula:

| Antes | Durante | Depois |
| --- | --- | --- |
| O aluno marca pelo site ou pelo WhatsApp. O Sapio lê o cronograma da turma e o que a professora postou e monta o plano da aula. | Ele entra sozinho no Meet como uma coruja que fala, ouve, aceita interrupção e desenha no quadro. Também recebe uma prova ou redação enviada pelo site. | Tópicos com o minuto da fala, resumo, slides, exercícios, transcrição e um chat que responde citando a própria aula. O responsável e a professora acompanham. |

## Experimente no site publicado

1. **Entre como aluna:** abra [sapio-edu.vercel.app/entrar](https://sapio-edu.vercel.app/entrar) e escolha **Ana Lima**.
2. **Abra uma aula já dada:** em **Minhas aulas**, abra **Meiose** (ou vá direto para a [aula de Meiose](https://sapio-edu.vercel.app/aulas/90000000-0000-4000-8000-000000000001)). Lá estão:
   - os tópicos, cada um com o instante da fala;
   - o resumo, os slides e a transcrição;
   - os exercícios: os de múltipla escolha são corrigidos na hora, e as questões abertas, pela IA.
3. **Converse com a aula:** pergunte "o que é meiose?". A resposta vem em streaming, citando trechos e instantes da transcrição. Dá para falar em vez de digitar.
4. **Mande uma redação:** em `/redacao`, escreva ou fotografe o texto e receba a nota por competência do ENEM.
5. **Veja o progresso:** `/progresso` mostra o que a Ana já domina, onde ainda trava e a sugestão da próxima aula.
6. **Marque uma aula:** em **Marcar aula**, escolha a matéria e o tema sugerido pelo cronograma. No último passo, escolha o dia no calendário e a hora na roda de horário (arraste, role ou use as setas).
7. **Entre como professora:** na [entrada do professor](https://sapio-edu.vercel.app/professor/entrar), escolha **Prof. Rita**. Ela posta o assunto e o material da aula da escola, que viram contexto do preparador, e vê no painel o desempenho da turma.
8. **Veja o quadro e o mascote isolados**, sem chamada: `/quadro/teste?exemplo=0` e `/tutor/teste`.

O portal do responsável abre pelo link de acesso enviado ao contato cadastrado.

> Não abra `/quadro/<aula>` nem `/tutor/<aula>` de uma aula real: essas páginas usam a identidade do bot. Para mostrar a aula num projetor, use `/aulas/<id>/sala`.

## Como a aula ao vivo acontece

Ninguém precisa apertar nada entre marcar e receber o material:

1. **Marcar:** o site (ou o WhatsApp) cria a aula, um evento no Google Calendar e uma sala do Meet **aberta** pela Meet REST API, sem sala de espera (D27).
2. **Preparar:** o preparador gera o plano com o Claude, usando o cronograma da turma e o material da professora. A aula fica `preparada`.
3. **Entrar:** nesse momento o bot do Recall.ai é agendado para entrar no Meet 15 s antes do horário. A câmera dele é a coruja (`/tutor/<aula>`) e o compartilhamento de tela é o quadro (`/quadro/<aula>`).
4. **Ensinar:** o agente de voz (LiveKit Agents, no Railway) ouve o aluno, pensa com o OpenAI Realtime e fala com a ElevenLabs. Pelas ferramentas, ele desenha no quadro, muda o cenário e o estado da coruja.
5. **Entregar:** quando a chamada termina, o webhook do Recall e o agente confirmam a transcrição, e o pós-aula gera os cinco materiais. A aula fica `entregue`.

Se a IA principal cair, o adaptador troca de provedor (Claude → OpenAI → Ollama). Se o agente de voz cair no meio da aula, o próximo retoma do bloco seguinte do plano.

## Como rodar

Use **Node.js 24 LTS**. Sem nenhuma chave, o site abre no **modo demo**, com dados locais:

```bash
git clone https://github.com/jvchaaves/sapio && cd sapio/web
npm ci
npm run dev
```

Depois, abra **http://localhost:3000**. O site já entra como a aluna de teste **Ana Lima**, e o aviso "Modo demo" aparece no topo.

Para apresentar sem internet, rode `npm ci` e `npm run build` enquanto estiver conectado (o build baixa as fontes do site). Na hora, rode `npm start` na pasta `web` e abra **http://localhost:3000**. A aula de Meiose, o progresso e os exercícios de múltipla escolha funcionam com os dados locais.

### O modo demo

Ele salva a apresentação se a internet ou o banco falharem.

- **Quando liga:** com `DEMO_SEM_BANCO=1`, ou sozinho quando faltam `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`.
- **De onde vêm os dados:** de um conjunto local em `web/src/lib/demo/`, que espelha o seed: a escola fictícia, os alunos Ana e Caio, o cronograma e uma aula de **meiose** já entregue, com transcrição, tópicos, resumo, slides, exercícios e dúvidas.
- **Login:** sem cookie, o site entra como Ana. Em `/entrar` dá para trocar de aluno.
- **Nada é gravado:** a redação volta corrigida com `persistido: false`, e o exercício volta corrigido com `gravado: false`.

| Funciona sem nenhuma chave | Precisa de chave de IA | Precisa de banco |
| --- | --- | --- |
| Todas as telas, os exercícios de múltipla escolha, a correção de redação (pelo corretor simulado) e o progresso | A conversa com a aula (`ANTHROPIC_API_KEY` ou `OPENAI_API_KEY`; sem chave, responde "a IA está fora do ar"; com Ollama local, roda offline), as questões abertas e o microfone (transcrição pela OpenAI) | Marcar aula: no modo demo, `/marcar` mostra as telas, mas o envio responde erro |

### Com as chaves (banco e IA de verdade)

Quem tem as chaves do time:

```bash
cp ~/.hackathon.env .env && cp .env web/.env
cd web && npm install && npm run dev
```

- O site (Next.js) lê `web/.env`. O agente de voz lê o `.env` da raiz.
- Os nomes das variáveis estão em `.env.example`. Nenhum valor vai para o git.
- Para o banco: aplicar as migrações de `supabase/migrations/` e o `supabase/seed.sql` no projeto Supabase.
- Agente de voz no console (Python 3.12 + `uv`): `cd agente && uv run agent.py console`.

## Arquitetura

| Pasta | O que tem |
| --- | --- |
| `web/` | Site e APIs (Next.js 16 na Vercel), núcleo da aula e workers de IA |
| `agente/` | Agente de voz ao vivo (Python, LiveKit Agents) |
| `supabase/` | Migrações e seed do Postgres |
| `whatsapp/` | Canal do WhatsApp (processo Node à parte) |
| `specs/` | O que construir: design do produto e componentes |
| `docs/` | Decisões, estado do time, pitch, arte e vídeo |

1. **Site e APIs** (`web/`): telas do aluno, conversa com a aula, redação, progresso e as rotas da chamada, do LiveKit e dos workers.
2. **Núcleo** (`supabase/` + `web/src/nucleo/`): Postgres no Supabase. Tem uma máquina de estados da aula (`solicitada → agendada → preparada → … → entregue`), e cada transição publica um evento na tabela `eventos`.
3. **Workers de IA** (`web/src/ia/`):
   - o **preparador** consome `aula.agendada` e monta o plano nos 6 passos da spec 10;
   - o **pós-aula** consome `aula.concluida` e gera os 5 artefatos;
   - os dois são disparados na hora pela rota que gera o evento, e o Vercel Cron fica de reserva.
4. **Chamada** (`agente/` + `web/src/chamada/`):
   - o Recall.ai põe o bot no Meet;
   - o agente LiveKit em Python ouve e pensa com o OpenAI Realtime (só texto) e fala com a ElevenLabs;
   - em produção ele roda no **Railway** (worker sempre ligado; `URL_PUBLICA` aponta para o site). Para rodar local: `cd agente && uv run agent.py console`. Rode só um dos dois por vez, senão eles dividem o despacho das aulas;
   - as ferramentas desenham no quadro e mudam o estado do mascote.
5. **Adaptador de IA** (`web/src/ia/`): toda chamada de texto passa por `gerar()`. A ordem é Claude, depois OpenAI, depois Ollama, com até 3 tentativas, backoff e jitter. A voz ao vivo é a exceção (D00).

Detalhes: [`specs/2026-11-27-tutor-digital-design.md`](specs/2026-11-27-tutor-digital-design.md), [`specs/componentes/`](specs/componentes) e [`docs/DECISIONS.md`](docs/DECISIONS.md).

## Ferramentas, modelos e APIs usados

Declarados conforme o regulamento do Hack IA Brasil. A lista sai de `docs/DECISIONS.md`.

**Modelos de IA**
- **Anthropic Claude** (`claude-opus-5-5`): preparador da aula, pós-aula, conversa com a aula e correção das questões abertas. É o provedor principal do adaptador (D02, D03).
- **OpenAI**:
  - `gpt-realtime-2.1` em modo texto: ouve e pensa na chamada ao vivo (D03, D11);
  - `gpt-4o-transcribe`: transcreve a fala do aluno no site e na chamada;
  - modelo de texto (`gpt-5-mini` por padrão): fallback do adaptador (D02).
- **Ollama**, local (`qwen3:1.7b` por padrão, ou `gemma4:e2b`): fallback offline do adaptador (D02).
- **ElevenLabs** (`eleven_flash_v2_5`): a voz do tutor, com as vozes Alice ou Will escolhidas pelo aluno (D11).

**APIs e serviços**
- **LiveKit**: sala de voz, canal de dados do quadro e do mascote, e LiveKit Agents (D03, D06, D08).
- **Recall.ai**: coloca o tutor no Google Meet como participante. Envia câmera (o mascote) e compartilhamento de tela (o quadro), e o webhook vai para `/api/chamada/webhook/recall` (D03, D08).
- **Google Calendar / Meet**: cria o evento da aula e convida o aluno (D14). A sala do Meet é criada aberta pela Meet REST API, para o bot entrar sem ser admitido (D27).
- **Railway**: hospeda o agente de voz (worker sempre ligado).
- **Supabase** (Postgres): banco, máquina de estados e fila de eventos (D06, D12, D14).
- **Vercel**: hospeda o site e as APIs, e roda o Vercel Cron dos workers (D06, D12).
- **TutorIA**: API externa de correção de redação, `POST $TUTORIA_URL/redacao/correcao`. Nenhum código dela foi copiado, e há um corretor simulado como reserva (D04).
- **whatsapp-web.js**: canal do WhatsApp para agendar e mandar avisos, num processo Node à parte (D05, D16).
- **Google Gemini / Imagen**: gerou a ilustração base do mascote, a coruja tutora em feltro de `web/public/mascote/tutor-base.png`, sobre a qual a mandíbula articulada em SVG e os 6 estados foram montados (D07).
- **Rive**: previsto para a animação do mascote (D07). A versão atual usa a ilustração acima com bico articulado em SVG+CSS, mesma interface.

**Bibliotecas principais:** Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, zod e os SDKs oficiais `@anthropic-ai/sdk`, `openai`, `@supabase/supabase-js`, `livekit-client`, `livekit-server-sdk` e `livekit-agents` (Python).

**Ferramentas de código com IA:** Claude Code, Cursor, Codex e Devin (CLI, com gerente e especialistas em `.devin/`, D09).

**Prototipagem:** Claude Design na área do responsável.

**Arte e vídeo de apresentação:**
- a capa `docs/arte/sapio-capa.png` é montada em HTML (`docs/arte/capa.html`) com o lettering e a coruja do projeto e exportada pelo Playwright (`docs/arte/exportar.mjs`);
- o vídeo demo e o GIF `docs/arte/sapio-demo.gif` são montados com Remotion a partir de gravações do site publicado (`docs/video/video-sapio`; o GIF sai com `npm run gif`).

## Cuidados com menores

- **Diagnóstico:** nenhum campo de diagnóstico em tela ou tabela. A adaptação para neurodivergentes é feita por preferências que o aluno liga (spec 10).
- **Consentimento:** o do responsável é checado antes da chamada (`consentimento_valido`).
- **Na chamada:** o tutor dá aviso de gravação. Diante de sinal de sofrimento, indica o CVV (188) e avisa o responsável.
- **Leis seguidas:** LGPD art. 14 e ECA Digital (Lei 15.211/2025), conforme `specs/2026-11-27-tutor-digital-design.md` §3.

## Time

| Pessoa | Frente |
| --- | --- |
| João (líder) | Chamada e voz: agente, Recall e LiveKit |
| Marcello Siqueira | Mascote, quadro ao vivo e sala própria |
| João Meireles | Núcleo, banco, WhatsApp e responsável |
| Bruno Costa | Site do aluno, preparador, pós-aula e redação |
