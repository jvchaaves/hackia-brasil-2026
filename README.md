# Sapio, tutor digital de reforço escolar

![Sapio: o tutor de reforço que entra no Meet para ensinar](docs/arte/sapio-capa.png)

> Hack IA Brasil 2026 · Track: **Educação** · Site: [sapio-edu.vercel.app](https://sapio-edu.vercel.app)

O Sapio é um tutor digital para alunos do 6º ano do fundamental ao 3º do médio. Ele **marca a aula**, **se prepara com o material da escola** (cronograma da turma e livro adotado) e **entra no Google Meet para ensinar por voz, desenhando no quadro**. Depois da aula, entrega resumo, exercícios corrigidos e uma conversa com a própria aula.

Não é um chatbot. É um funcionário digital que trabalha antes, durante e depois da aula:

| Antes | Durante | Depois |
| --- | --- | --- |
| O aluno marca pelo site ou pelo WhatsApp. O Sapio lê o cronograma da turma e o que a professora postou e monta o plano da aula. | Ele entra sozinho no Meet como uma coruja que fala, ouve, aceita interrupção e desenha no quadro. Também recebe uma prova ou redação enviada pelo site. | Tópicos com o minuto da fala, resumo, slides, exercícios, transcrição e um chat que responde citando a própria aula. O responsável e a professora acompanham. |

## Demonstração publicada

1. Acesse [sapio-edu.vercel.app/entrar](https://sapio-edu.vercel.app/entrar) e selecione **Ana Lima**.
2. Em **Minhas aulas**, abra **Meiose** para ver o resumo, a transcrição, os slides e os exercícios da aula de demonstração já entregue. Também dá para abrir a [aula de Meiose](https://sapio-edu.vercel.app/aulas/90000000-0000-4000-8000-000000000001) após entrar.
3. Para ver o painel docente, abra a [entrada do professor](https://sapio-edu.vercel.app/professor/entrar), selecione **Prof. Rita** e abra o painel da turma. O portal do responsável usa o link de acesso enviado ao contato cadastrado.
4. Para marcar uma aula, use **Marcar aula**: matéria, tema sugerido pelo cronograma e, no último passo, o calendário com a roda de horário (arraste, role ou use as setas).

## Como a aula ao vivo acontece

Ninguém precisa apertar nada entre marcar e receber o material:

1. **Marcar:** o site (ou o WhatsApp) cria a aula, um evento no Google Calendar e uma sala do Meet **aberta** pela Meet REST API, sem sala de espera (D27).
2. **Preparar:** o preparador gera o plano com o Claude, usando o cronograma da turma e o material da professora. A aula fica `preparada`.
3. **Entrar:** nesse momento o bot do Recall.ai é agendado para entrar no Meet 15 s antes do horário. A câmera dele é a coruja (`/tutor/<aula>`) e o compartilhamento de tela é o quadro (`/quadro/<aula>`).
4. **Ensinar:** o agente de voz (LiveKit Agents, no Railway) ouve o aluno, pensa com o OpenAI Realtime e fala com a ElevenLabs. Pelas ferramentas, ele desenha no quadro, muda o cenário e o estado da coruja.
5. **Entregar:** quando a chamada termina, o webhook do Recall e o agente confirmam a transcrição, e o pós-aula gera os cinco materiais. A aula fica `entregue`.

Se a IA principal cair, o adaptador troca de provedor (Claude → OpenAI → Ollama). Se o agente de voz cair no meio da aula, o próximo retoma do bloco seguinte do plano.

## Como rodar (para jurados)

Use **Node.js 24 LTS**. O **modo demo** usa dados locais e abre automaticamente quando as credenciais do Supabase estão ausentes.

```bash
git clone https://github.com/jvchaaves/hackia-brasil-2026 && cd hackia-brasil-2026/web
npm ci
npm run dev
```

Depois, abra **http://localhost:3000**. O site já entra como a aluna de teste **Ana Lima**, e o aviso "Modo demo" aparece no topo.

Para apresentar sem internet, execute `npm ci` e `npm run build` enquanto estiver conectado. O build baixa as fontes do site. No dia, rode `npm start` na pasta `web` e abra **http://localhost:3000**. A aula de Meiose, o progresso e os exercícios de múltipla escolha funcionam com os dados locais.

### Rodando com as chaves (banco e IA de verdade)

Quem tem as chaves do time:

```bash
cp ~/.hackathon.env .env && cp .env web/.env
cd web && npm install && npm run dev
```

- O site (Next.js) lê `web/.env`. O agente de voz lê o `.env` da raiz.
- Os nomes das variáveis estão em `.env.example`. Nenhum valor vai para o git.
- Para o banco: aplicar as migrações de `supabase/migrations/` e o `supabase/seed.sql` no projeto Supabase.
- Agente de voz no console (Python 3.12 + `uv`): `cd agente && uv run agent.py console`.

### Rodando sem chaves: o modo demo

Esse modo salva a apresentação se a internet ou o banco do local falharem.

- **Quando liga:** com `DEMO_SEM_BANCO=1`, ou automaticamente quando faltam `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`.
- **De onde vêm os dados:** de um conjunto local em `web/src/lib/demo/`, que espelha o seed:
  - a escola fictícia e os alunos Ana e Caio;
  - o cronograma;
  - uma aula de **meiose** já entregue, com transcrição, tópicos, resumo, slides, exercícios e dúvidas.
- **Login:** sem cookie, o site entra como Ana. Em `/entrar` dá para trocar de aluno.
- **Nada é gravado:** a redação volta corrigida com `persistido: false`, e o exercício volta corrigido com `gravado: false`.

**O que funciona sem nenhuma chave:**
- todas as telas;
- os exercícios de múltipla escolha da aula;
- a correção de redação (pelo corretor simulado);
- o progresso.

**O que precisa de chave de IA:**
- **A conversa com a aula:** precisa de `ANTHROPIC_API_KEY` ou `OPENAI_API_KEY`. Sem chave, responde "a IA está fora do ar"; com Ollama local, roda offline.
- **As questões abertas**, corrigidas pela IA.
- **O microfone** (transcrição pela OpenAI).

**O que precisa de banco:** marcar aula. No modo demo, `/marcar` mostra as telas, mas o envio responde erro.

## O que olhar (roteiro da demo)

1. **`/entrar`**: escolha a **Ana Lima**. No modo demo, ela já entra sozinha.
2. **Início** (`/`): a próxima aula e o atalho para o Meet. Em **Minhas aulas** (`/minhas-aulas`), abra a aula de **Meiose**.
3. **Tela da aula** (`/aulas/90000000-0000-4000-8000-000000000001`):
   - tópicos com o instante da fala;
   - resumo;
   - slides;
   - transcrição;
   - exercícios: os de múltipla escolha são corrigidos na hora, e as abertas pela IA.
4. **Conversar com a aula**: pergunte "o que é meiose?". A resposta vem em streaming, citando trechos e instantes da transcrição. Dá para falar em vez de digitar.
5. **`/redacao`**: escreva ou fotografe uma redação e receba a nota por competência do ENEM.
6. **`/progresso`**: o que a Ana já domina, onde ainda trava e a sugestão da próxima aula.
7. **Professor** (`/professor/entrar`, Prof. Rita): posta o assunto e o material da aula da escola, que viram contexto do preparador, e vê no painel o desempenho da turma.
8. **Quadro e mascote, isolados** (sem chamada): `/quadro/teste?exemplo=0` e `/tutor/teste`. Não abra `/quadro/<aula>` nem `/tutor/<aula>` de uma aula real: eles usam a identidade do bot. Para mostrar a aula no projetor, use `/aulas/<id>/sala`.

## Arquitetura (5 linhas)

1. **Site e APIs** (`web/`): Next.js 16 na Vercel. Telas do aluno, conversa com a aula, redação, progresso e as rotas da chamada, do LiveKit e dos workers.
2. **Núcleo** (`supabase/` + `web/src/nucleo/`): Postgres no Supabase. Tem uma máquina de estados da aula (`solicitada → agendada → preparada → … → entregue`), e cada transição publica um evento na tabela `eventos`.
3. **Workers de IA** (`web/src/ia/`):
   - o **preparador** consome `aula.agendada` e monta o plano nos 6 passos da spec 10;
   - o **pós-aula** consome `aula.concluida` e gera os 5 artefatos;
   - os dois são disparados na hora pela rota que gera o evento, e o Vercel Cron passa de reserva.
4. **Chamada** (`agente/` + `web/src/chamada/`):
   - o Recall.ai põe o bot no Meet;
   - o agente LiveKit em Python ouve e pensa com o OpenAI Realtime (só texto) e fala com a ElevenLabs;
   - na demo ele roda hospedado no **Railway** (worker sempre ligado; `URL_PUBLICA` aponta para o site). Para rodar local: `cd agente && uv run agent.py console` — só um dos dois por vez, senão dividem o despacho das aulas;
   - as ferramentas desenham no quadro e mudam o estado do mascote.
5. **Adaptador de IA** (`web/src/ia/`): toda chamada de texto passa por `gerar()`. A ordem é Claude, depois OpenAI, depois Ollama, com até 3 tentativas, backoff e jitter. A voz ao vivo é a exceção (D00).

Detalhes: `specs/2026-11-27-tutor-digital-design.md`, `specs/componentes/` e `docs/DECISIONS.md`.

## Ferramentas, modelos e APIs usados

Declaração obrigatória pelo regulamento. A lista sai de `docs/DECISIONS.md`.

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
- **Google Gemini / Imagen**: gerou a ilustração base do mascote — a coruja tutora em feltro de `web/public/mascote/tutor-base.png`, sobre a qual a mandíbula articulada em SVG e os 6 estados foram montados (D07).
- **Rive**: previsto para a animação do mascote (D07). A versão atual usa a ilustração acima com bico articulado em SVG+CSS, mesma interface.

**Bibliotecas principais:** Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, zod e os SDKs oficiais `@anthropic-ai/sdk`, `openai`, `@supabase/supabase-js`, `livekit-client`, `livekit-server-sdk` e `livekit-agents` (Python).

**Ferramentas de código com IA:** Claude Code, Cursor, Codex e Devin (CLI, com gerente e especialistas em `.devin/`, D09).

**Prototipagem:** Claude Design na área do responsável.

**Arte de apresentação:** `docs/arte/sapio-capa.png`, montada em HTML (`docs/arte/capa.html`) com o lettering e a coruja do projeto e exportada pelo Playwright (`docs/arte/exportar.mjs`).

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
