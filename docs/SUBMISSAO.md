# Documento de submissão (rascunho)

> Hack IA Brasil 2026 · Track **Educação** · Repositório: https://github.com/jvchaaves/hackia-brasil-2026
> Rascunho de 28/11. O que depende de números finais ou de telas ainda não prontas está marcado **[PENDENTE]**.

## 1. Problema

O aluno do 6º ano do fundamental ao 3º do médio estuda sozinho, trava e não tem a quem perguntar. Os chatbots de IA dependem de duas coisas que esse aluno não tem: saber o que perguntar e ter vontade de abrir o app. Quem já está desinteressado não faz nenhuma das duas. O reforço particular resolve, mas custa caro e não conhece o que a turma viu esta semana.

- **Número de impacto, com fonte:** [PENDENTE].
- **Pessoa da demo:** Ana, 2º ano do médio (aluna fictícia do seed). A turma dela viu meiose no capítulo 4 ontem, com a Prof. Rita, e ela não entendeu.

## 2. Solução: um funcionário digital, não um chatbot

O tutor trabalha em três momentos, sem esperar o aluno pedir:

- **Antes:** o professor registra no portal dele o que ensinou em sala (assunto e resumo). O aluno marca a aula pelo site ou pelo WhatsApp (matéria, tema e horário). O tutor busca o cronograma da turma, o livro da escola e o registro do professor, monta o plano da aula e cria o evento do Meet no Google Calendar.
- **Durante:** na hora marcada, o tutor entra no Google Meet sozinho (espaço "Aberto" criado pela API do Meet) como participante. Ele fala com voz natural, aceita interrupção e desenha no quadro (compartilhamento de tela) no ritmo da fala. O mascote dele é a câmera.
- **Depois:**
  - a transcrição, os tópicos com o instante da fala, o resumo, os slides e os exercícios aparecem no site;
  - o aluno conversa com a aula passada, por texto ou voz;
  - o aluno treina redação;
  - o aluno vê o próprio progresso por matéria;
  - o professor vê no painel o que a turma perguntou ao tutor e onde travou — "o que você ensinou × o que travou", fechando o ciclo com a escola.

## 3. A IA é o centro

Cada etapa do produto é feita por IA. Sem ela, sobra uma agenda.

| Etapa | O que a IA faz | Modelo | Onde está |
| --- | --- | --- | --- |
| Preparador | Lê o cronograma, o livro e a série do aluno e monta o plano nos 6 passos da spec 10: ponte, sondagem, blocos com desenho previsto, checagem com erros comuns, prática que diminui a ajuda, fecho. Também gera o `contexto_agente` | Claude `claude-opus-5-5` (fallback OpenAI → Ollama) | `web/src/ia/preparador.ts` |
| Voz ao vivo | Conduz a aula com o plano, ouve, aceita interrupção e usa ferramentas: `desenhar`, `destacar`, `limpar_quadro`, `registrar_checagem`, `mostrar_roteiro`, `mudar_modo`, `salvar_progresso`, `encerrar_aula`, `alertar_responsavel` (D16) | OpenAI `gpt-realtime-2.1` (texto) + ElevenLabs `eleven_flash_v2_5` | `agente/` |
| Pós-aula | Da transcrição, gera 5 artefatos: tópicos, resumo, exercícios, slides e pontos de atenção | Claude (fallback OpenAI → Ollama) | `web/src/ia/pos-aula.ts` |
| Conversa com a aula | Responde em streaming usando a transcrição, o plano e as dúvidas da aula, e cita o trecho e o instante | Claude (fallback OpenAI → Ollama) | `web/app/api/aulas/[id]/conversa/` |
| Correção | Corrige as questões abertas dos exercícios e a redação por competência do ENEM, esta via API TutorIA, com corretor simulado de reserva | Claude / TutorIA | `web/app/api/aulas/[id]/exercicios/`, `web/src/redacao/` |
| Transcrição | Transforma a voz do aluno em texto no site e na chamada | OpenAI `gpt-4o-transcribe` | `web/app/api/transcricao/`, `agente/` |

**Resiliência:**
- toda chamada de texto passa por um adaptador único, com até 3 tentativas, backoff exponencial e jitter, na ordem Claude → OpenAI → Ollama (offline);
- quando a IA falha, o plano mínimo garante que o agente nunca entre sem roteiro;
- os workers contam as tentativas, e um evento que falha sempre deixa de ser reprocessado.

## 4. Diferenciais

1. **A chamada funcionando de verdade.**
   - O tutor entra no Google Meet pelo Recall.ai, com câmera (o mascote) e compartilhamento de tela (o quadro) ao mesmo tempo. Isso foi testado num Meet real em 28/11.
   - Se o Meet ou o Recall falharem, a aula segue numa sala própria no site, com o mesmo agente. A sala fica em `/aulas/<id>/sala`.
   - A cadeia de ponta a ponta já rodou em produção: uma aula de teste foi a `entregue` com os materiais gerados (28/11). O ensaio cronometrado com plateia fecha a V8.
2. **Forma de ensino com base em evidência (spec 10).**
   - Tutoria guiada em 6 passos.
   - Escada de dicas: pista, depois uma pergunta que estreita o caminho, depois parte do raciocínio. A resposta só vem depois dos três degraus.
   - "Eu faço, fazemos juntos, você faz".
   - Ajuste por série.
   - O tutor não vira "máquina de cola".
   - Base: Rosenshine (2012), VanLehn (2011), Bastani et al. (PNAS, 2025) e Kestin et al. (2025). Nenhum desses estudos mediu este produto; no pitch dizemos "método baseado em evidência", sem prometer os números deles.
3. **Neurodivergência sem diagnóstico.**
   - Nenhum campo de diagnóstico em tela ou tabela, porque diagnóstico de menor é dado sensível (LGPD arts. 11 e 14).
   - O aluno ou o responsável liga preferências: um passo por vez, mais tempo, roteiro visível, menos estímulo, texto ampliado.
   - Há conjuntos prontos (Foco, Previsível, Leitura) que entram no plano e no agente.
   - O aluno pode mudar por voz durante a aula.
4. **Contexto da escola.** O tutor chega sabendo o que a turma viu ("ontem sua turma viu meiose no capítulo 4"), a partir do cronograma e do livro da escola parceira.
5. **Planos e personalização (spec 11).**
   - Planos Pro, Max, Ultra e Enterprise.
   - Personalização por escola e por aluno.
   - A voz do tutor (feminina ou masculina) é escolha do aluno.
   - A cobrança não está integrada nesta versão.

## 5. Stack

- **Site e APIs:** Next.js 16 (App Router, TypeScript), Tailwind CSS e shadcn/ui, na Vercel. Os workers rodam logo depois do evento (no `after()` de `/api/agendar` e do webhook do Recall), com um Vercel Cron diário de reserva.
- **Banco:** Supabase (Postgres). Máquina de estados da aula num trigger, RPCs `reservar_aula`, `transicionar` e `consentimento_valido`, e fila `eventos`.
- **Voz:** agente em Python com LiveKit Agents, OpenAI Realtime em modo texto e ElevenLabs, hospedado no Railway (worker sempre ligado). O Recall.ai coloca o agente no Meet; o espaço "Aberto" e o agendamento do bot (join −15 s) saem da API do Meet.
- **Segurança:** sessões de aluno e de professor por cookie HMAC (`id.assinatura`, segredo em `SESSAO_SEGREDO`), rate-limit por aluno/IP nas rotas de custo e headers de segurança — rodada de pentest em `docs/qa-pentest.md`.
- **Quadro e mascote:** páginas web ligadas à sala do LiveKit, com eventos pelo canal de dados (D08, D15).
- **WhatsApp:** whatsapp-web.js num processo Node à parte (D16).

## 6. Ferramentas declaradas

A mesma lista do `README.md`, seção "Ferramentas, modelos e APIs usados":

- **Modelos:**
  - Anthropic Claude (`claude-opus-5-5`);
  - OpenAI (`gpt-realtime-2.1`, `gpt-4o-transcribe`, `gpt-5-mini` como fallback);
  - Ollama local (`qwen3:1.7b` / `gemma4:e2b`);
  - ElevenLabs (`eleven_flash_v2_5`).
- **APIs e serviços:** LiveKit, Recall.ai, Google Calendar/Meet (API do Meet para espaço "Aberto"), Supabase, Vercel, Railway, TutorIA (API externa, sem código copiado), whatsapp-web.js e Rive (o mascote ainda é provisório em SVG).
- **Ferramentas de código com IA:** Claude Code, Cursor, Codex e Devin.
- **Claude Design:** protótipo da área do responsável.

## 7. Cuidados com menores (LGPD art. 14 + ECA Digital)

A pesquisa é de 27/11 e não é parecer jurídico.

- **Consentimento:**
  - o do responsável é pedido para todo menor de 18, o caminho mais protetivo da LGPD art. 14;
  - a escola também autoriza;
  - o núcleo chama `consentimento_valido(aluno_id)` antes de criar o bot da chamada.
- **ECA Digital (Lei 15.211/2025), em vigor desde 17/03/2026:**
  - a idade vem do cadastro da escola parceira, e não de autodeclaração;
  - a supervisão parental é feita pelo responsável, que recebe resumo semanal e acesso às aulas (spec 08);
  - não há publicidade nem uso comercial dos dados;
  - mensagens proativas têm limite, para não prender o aluno;
  - o responsável pode revogar o consentimento.
- **Na chamada:**
  - aviso de gravação no começo;
  - o tutor volta ao assunto se o aluno desviar;
  - diante de sinal de sofrimento, acolhe, indica o CVV (188) e chama `alertar_responsavel` (`agente/tutor_prompt.py`, `agente/ferramentas.py`).
- **Sem dado de saúde:** não existe campo de diagnóstico (ver diferencial 3).
- **Sessão:** com banco, as rotas exigem cookie de sessão assinado (HMAC) do aluno ou do professor, e um aluno não acessa a aula de outro (403).
- **Antes de produção:** validar com advogado e acompanhar a regulamentação da ANPD.

## 8. Demo

**Roteiro (90 s):** a versão completa, com falas, tempos, plano B e checklist, está em `docs/PITCH.md`.

1. **Aula entregue (0:30 – 0:55):** a aula de meiose da Ana, com tópicos marcados no minuto da fala, resumo, exercícios e slides. No chat, "o que é crossing-over?" responde com o que foi dito na aula e cita o minuto (1:36).
2. **Aula ao vivo no Meet (0:55 – 1:35):** o tutor, que entrou sozinho na hora marcada, ensina por voz e desenha no quadro, com o mascote como câmera. O aluno o interrompe, e ele dá uma pista em vez da resposta. O plano em 6 blocos foi montado pelo preparador com o cronograma e o livro da turma. [PENDENTE: confirmar a V8 de ponta a ponta no ensaio]
3. **Depois da aula (1:35 – 2:00):** os slides com os desenhos do quadro e os exercícios. No WhatsApp, a revisão espaçada da Ana e o resumo para o responsável.

**Plano B:** se o Meet ou o Recall falharem, a aula segue na sala própria (`/aulas/<id>/sala`, o mesmo agente, sem o Meet). Se a internet cair, entra o vídeo de reserva.

**Rodar localmente:** 3 comandos no `README.md`. O modo demo (`DEMO_SEM_BANCO=1`) roda sem banco e sem chaves, com a aula de meiose já entregue.

**Link público (Vercel):** https://sapio-edu.vercel.app

**Vídeo de reserva:** [PENDENTE]

**Latência da voz:**
- **Meta (D11):** < 1,5 s P50 e < 2 s P90 até a primeira sílaba na sala própria, < 2,5 s pelo Meet, e < 0,5 s para a voz parar na interrupção.
- **Sonda de 28/11, só no OpenAI Realtime** (3 falas, medidas em João Pessoa): primeiro texto em ~0,6 s, primeiro áudio próprio em ~0,9 s.
- **Medida ponta a ponta com ElevenLabs (V2) e pelo Meet:** [PENDENTE]

## 9. Limitações honestas

- **Modo demo:**
  - é leitura: nada é gravado;
  - marcar aula responde erro sem banco;
  - a conversa com a aula e as questões abertas precisam de uma chave de IA ou do Ollama local; sem nenhum dos dois, respondem que a IA está fora do ar.
- **Meet:** o tutor entra sozinho quando a aula usa o espaço "Aberto" criado pela API do Meet (`GOOGLE_MEET_REFRESH_TOKEN`, V20). Com Gmail pessoal e reunião comum, alguém ainda admite o bot (aceito na D10). O Google pode barrar o bot por verificação de risco; por isso existe a sala própria.
- **Google Calendar:** marcar aula de verdade exige o OAuth do Calendar configurado (`GOOGLE_CALENDAR_*`). Sem ele, a aula vai para `falhou`.
- **WhatsApp:** usa whatsapp-web.js, que não é oficial e pode ser bloqueado. Na demo, usamos um chip reserva.
- **Mascote:** ainda é provisório em SVG; o desenho final no Rive é do Marcello. [PENDENTE]
- **Fora desta versão:**
  - cobrança dos planos;
  - painel administrativo da escola (o portal e o painel do professor já existem);
  - Telegram;
  - ensino superior;
  - mais de uma matéria por aula;
  - senha de verdade no login da demo (o cookie assinado impede forjar sessão, mas qualquer um escolhe uma pessoa da lista).
- **Produção:** não tratamos escala, custo nem prontidão para produção. Isto é uma demo.
- **Escola:** a escola, as turmas, os alunos e o cronograma são fictícios.
