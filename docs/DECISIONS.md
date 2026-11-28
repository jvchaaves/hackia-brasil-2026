# DECISIONS

> Decisões que todo mundo (pessoas e agentes) precisa respeitar. Uma entrada por decisão, a mais recente em cima.
> Formato: **D## · data · quem**: decisão. _Por quê:_ … _Consequência:_ …

**D10 · 28/11 · João**: escopo fechado. Público: do 6º ano do fundamental ao 3º do médio, todas as matérias; o assunto é o que o aluno ou a grade definir. Diferenciais: a chamada funcionando de verdade e a forma de ensino (spec 10), com preferências de aprendizagem para neurodivergentes, **sem campo de diagnóstico**. Planos Pro, Max, Ultra e Enterprise, com personalização por escola e por aluno (spec 11), sem cobrança integrada. No Meet, alguém admite o tutor.
_Por quê:_ conversa com o mentor; diagnóstico de menor é dado sensível (LGPD arts. 11 e 14).
_Consequência:_ o preparador monta o plano nos seis passos da spec 10; `alunos.preferencias` e `escolas.personalizacao` entram no núcleo; o primeiro teste de código é a voz.

**D09 · 28/11 · João/Claude**: equipe Devin no repositório. `/gerente` (skill em `.devin/skills/gerente/`) transforma a sessão do Devin em gerente: não escreve código, só planeja, reserva em `TASKS.md`, delega, confere e commita o que foi provado. Especialistas em `.devin/agents/`: `voz`, `frontend`, `backend`, `integracoes`, `ia`, `infra`, `qa` (só testes) e `revisor` (só lê e roda). Permissões do projeto em `.devin/config.json`.
_Por quê:_ o time ganhou o Devin Enterprise; um gerente que só delega e confere evita que agentes pisem nos arquivos uns dos outros.
_Consequência:_ especialistas não commitam; o gerente commita por tarefa. Dono nas tarefas: `<pessoa>/Devin-<especialista>`. Deploy, instalação de pacote e `gh` sempre pedem aprovação humana.

**D07 · 27/11 · João**: o tutor tem um mascote próprio, animado no Rive (conceito inspirado no Aidan da Sable, sem copiá-lo). Ele é a câmera do bot no Meet (página `/tutor/<aula>`, boca pelo volume da voz) e a identidade visual do produto. O Marcello desenha.
_Por quê:_ identidade forte e demo marcante, sem custo por minuto nem demora extra, ao contrário dos avatares pagos.
_Consequência:_ a câmera passa a ser uma página nossa ligada à sala do LiveKit (spec 09). Já confirmado na documentação do Recall: o áudio da página vira a voz do bot, e a página recebe o áudio da reunião. Câmera e tela juntas testadas num Meet real em 28/11: funcionam. Rive no runtime Canvas 2D, porque o bot não tem WebGL. O plano pago do Rive para exportar sem marca d'água é decisão do João.

**D06 · 27/11 · João**: tudo publicado: site, APIs, webhooks e quadro na Vercel; banco no Supabase; agente de voz no LiveKit Cloud; worker do WhatsApp num notebook do time (fallback: Railway ou Fly). Demora mínima, com meta de menos de 1 s até a primeira sílaba, medida por salto. Time de 4 dividido por frente (desenho, seção 9).
_Por quê:_ o time já tem conta na Vercel; a Vercel não roda o agente de voz nem o whatsapp-web.js.
_Consequência:_ contas LiveKit Cloud, Recall.ai e ElevenLabs; trocar a voz para a abordagem A só com o João vendo os números.

**D05 · 27/11 · João**: produto = tutor digital de reforço (track Educação). Site + chamada no Google Meet são o centro; WhatsApp (whatsapp-web.js) é facilitador; Telegram fica para depois.
_Por quê:_ funcionário digital que prepara a aula, entra na chamada e acompanha depois, em vez de chatbot.
_Consequência:_ desenho completo em `specs/2026-11-27-tutor-digital-design.md` e specs por peça em `specs/componentes/` (rascunho, aguardando aprovação).

**D04 · 27/11 · João/Claude**: TutorIA entra como API externa declarada no README; nada do código dele é copiado para o repositório.
_Por quê:_ o guia permite APIs declaradas; código privado pré-existente pode ser lido como trapaça.
_Consequência:_ adaptador `CorretorRedacao` com implementação TutorIA e uma simulada. Contrato: `POST $TUTORIA_URL/redacao/correcao` com `{essay_theme, essay_text | image_base64}`, chamado só pelo servidor (spec 07).

**D03 · 27/11 · João**: voz da chamada em arquitetura híbrida: OpenAI Realtime (`gpt-realtime-2.1`, só texto) ouve e pensa, ElevenLabs fala, LiveKit Agents orquestra, Recall.ai coloca o agente no Meet (áudio + quadro como compartilhamento de tela).
_Por quê:_ voz natural com atraso baixo e interrupção; a Media API oficial do Meet só recebe áudio e será desligada.
_Consequência:_ contas novas no Recall.ai e na ElevenLabs; Claude fica fora do caminho da fala (preparação, pós-aula, triagem, conversa com a aula).

**D02 · 27/11 · João**: provedores de IA disponíveis: Anthropic (Claude) e OpenAI, com Ollama local (`gemma4:e2b`, `qwen3:1.7b`) como plano B sem internet. Sem Gemini.
_Por quê:_ as duas chaves foram testadas com chamadas reais; o projeto do Gemini está sem crédito.
_Consequência:_ o adaptador de IA tem essas três implementações, nesta ordem de fallback.

**D01 · 27/11 · João**: nenhum código antes das 9h20 de 28/11; repositório no GitHub criado no dia.
_Por quê:_ regra do evento (a organização pode pedir o histórico de commits).
_Consequência:_ esta pasta fica sem `git init` até lá.

**D11 · 28/11 · Bruno/Devin**: stack consolidada — Next.js (App Router, TypeScript) na Vercel, Supabase (Postgres), Tailwind + shadcn/ui no site, npm como gerenciador.
_Por quê:_ só formaliza o que já estava decidido em D06 (Vercel/Supabase) e na spec 07 (Next.js); o esqueleto (T02) precisa disso para nascer.
_Consequência:_ qualquer lib fora disso exige entrada aqui antes de instalar.

**D08 · 28/11 · Bruno/Devin**: contratos da frente do Bruno (site, preparador, pós-aula). Tabelas e máquina de estados: nomes fixos da spec 01. `aulas.plano` (JSON): campos da spec 03 (`objetivos`, `ponte_com_a_escola`, `roteiro`, `desenhos_previstos`, `perguntas_checagem`, `glossario`, `fontes`, `duvidas_anteriores`). `aula_artefatos.tipo` ∈ `topicos | resumo | exercicios | slides | pontos_de_atencao`. Eventos consumidos pelos workers: `aula.agendada` (preparador) e `aula.concluida` (pós-aula), publicados por `transicionar` na tabela `eventos` com `processado_em`. `CorretorRedacao`: contrato da D04. Eventos do quadro continuam pendentes com João/Marcello.
_Por quê:_ destravar os agentes sem reunião; tudo já está nas specs.
_Consequência:_ mudança nesses nomes só com nova entrada aqui.

**D00 · 27/11 · Claude (a confirmar pelo João)**: a regra "nenhum SDK de IA fora do adaptador, fallback Claude → OpenAI → Ollama" do AGENTS.md vale para chamadas de texto (triagem, preparador, pós-aula, conversa com a aula). O caminho de voz ao vivo (spec 04) usa os plugins do LiveKit direto; ali o fallback é trocar a abordagem de voz, não cair para Ollama.
_Por quê:_ não existe Ollama em tempo real com interrupção; uma camada extra só atrapalharia a latência.
