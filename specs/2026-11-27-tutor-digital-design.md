# Tutor digital: desenho do produto

> Status: rascunho para aprovação · 27/11/2026 · Track: Educação
> Explicação para leigos: doc "Tutor digital: o produto explicado" (Claude Docs).
> Specs por componente: `specs/componentes/`.

## 1. Intenção

O aluno do 6º ano do fundamental ao 3º ano do médio estuda sozinho, trava e não tem a quem perguntar. Os chatbots de IA esperam que ele saiba o que perguntar e que tenha vontade de abrir o app. Quem já está desinteressado não faz isso.

O produto é um **funcionário digital**, não um chatbot. Ele faz três coisas:
- **Antes da aula:** prepara a aula sozinho, a partir do que a escola do aluno está ensinando.
- **Durante:** entra numa chamada de vídeo como um professor de reforço, por voz natural e desenhando no quadro.
- **Depois:** acompanha o aluno com resumo, exercícios e uma conversa sobre a aula.

O que precisa ficar claro para quem usa: **"isso não é o ChatGPT com voz"**. A diferença precisa estar à vista: o tutor chega sabendo o que a turma viu, entra no Meet e desenha enquanto fala.

## 2. Objetivos, não objetivos e anti-objetivos

**Objetivos**
1. O aluno marca uma aula pelo site ou pelo WhatsApp em poucas mensagens: escolhe a matéria, o tema e o horário.
2. Na hora marcada, o tutor entra no Google Meet sozinho, como participante.
3. Na chamada, o tutor fala com voz natural, aceita interrupção e desenha no quadro (compartilhamento de tela) no ritmo da fala.
4. O tutor chega com contexto: cronograma do professor, livro adotado e habilidades da BNCC do tema.
5. Depois da aula: transcrição, tópicos principais, resumo e exercícios no site, com aviso no WhatsApp.
6. No site, o aluno conversa com uma aula passada usando a transcrição dela, por texto ou por voz.
7. No site, o aluno treina redação com a correção da API do TutorIA.
8. **O tutor puxa a conversa:** com o contexto da semana da turma ("esta semana vocês viram subtração e multiplicação em matemática"), ele oferece revisão pelo WhatsApp sem esperar o aluno.
9. **Responsável por perto:** o número do pai ou da mãe fica ligado ao aluno. O responsável recebe um resumo semanal (o que foi estudado, como o tutor ajudou, como o aluno se saiu) e pode ver as aulas no site.
10. **Consentimento antes de tudo:** o responsável (para menores de 18) e a escola autorizam o uso e a gravação antes da primeira aula.
11. **Aula que dá errado não some:** o tutor espera o aluno por 15 minutos; se a conexão cai, ele retoma de onde parou; se o Meet ou o Recall falham, a aula segue numa sala própria no site.
12. **Meu progresso:** por matéria, o aluno vê o que já domina e onde ainda trava, a partir das dúvidas da chamada e dos exercícios corrigidos no site.

**Não objetivos** (fora desta versão)
- Painel de professor ou da escola.
- Telegram e outras redes (próximos passos).
- Ensino superior. Mais de uma matéria por aula.
- Pagamento, planos, limites de uso.
- Escala, custo e prontidão para produção. Isto é uma demo.

**Anti-objetivos** (falha mesmo que funcione)
- O tutor virar "máquina de cola" que entrega respostas sem ensinar.
- O tutor ensinar algo que contradiz o livro da escola sem avisar.
- A demora entre o aluno parar de falar e o tutor responder quebrar a conversa (meta: abaixo de cerca de 1,5 s).
- Um quadro poluído, que distrai em vez de explicar.

## 3. Restrições

- **Regras do hackathon:** nenhum código antes das 9h20 de 28/11. Toda API, modelo e ferramenta vai declarada no README. Os jurados rodam o repositório.
- **TutorIA:** entra como **API externa** chamada pelo projeto, sem cópia de código para o repositório (ver D04). Contrato levantado no repositório em 27/11: `POST /redacao/correcao` no servidor do TutorIA, sem autenticação (detalhe na spec 07).
- **Escola parceira:** a premissa de negócio é parceria com escolas e editoras. Na demo existe **uma escola fictícia** com turmas, cronograma e livros cadastrados.
- **WhatsApp via whatsapp-web.js** (não oficial): número de chip reserva, porque pode ser bloqueado.
- **Lei para menores (João: "sempre dentro da lei"; pesquisa em 27/11, não é parecer jurídico):**
  - **LGPD, art. 14:** dados de crianças (até 12 anos incompletos) exigem consentimento específico e destacado de pelo menos um dos pais ou responsável. Para adolescentes, vale o melhor interesse, e o Enunciado CD/ANPD nº 1/2023 permite outras bases legais além do consentimento ([Felsberg](https://www.felsberg.com.br/importante-anpd-publica-enunciado-sobre-o-tratamento-de-dados-pessoais-de-criancas-e-adolescentes/), [Machado Meyer](https://www.machadomeyer.com.br/pt/inteligencia-juridica/publicacoes-ij/direito-digital/nova-regra-de-tratamento-de-dados-de-criancas-e-adolescentes)). **Escolha do produto:** pedir consentimento do responsável para todo menor de 18, que é o caminho mais protetivo.
  - **ECA Digital (Lei 15.211/2025), em vigor desde 17/03/2026:** vale para serviços com acesso provável de menores. Exige verificação de idade confiável (não basta autodeclaração), ferramentas de supervisão parental, privacidade protetiva por padrão, proibição de design que prende o usuário por tempo excessivo e restrição de publicidade. A ANPD fiscaliza, com multas de até R$ 50 milhões ([Machado Meyer](https://www.machadomeyer.com.br/pt/inteligencia-juridica/publicacoes-ij/direito-digital/estatuto-digital-da-crianca-e-do-adolescente-lei-n-15-211-2025-entra-em-vigor-em-17-de-marco-de-2026), [Data Privacy Brasil](https://www.dataprivacybr.org/eca-digital-entra-em-vigor-o-que-a-lei-preve-e-o-que-ainda-falta-regulamentar/), [Agência Gov](https://agenciagov.ebc.com.br/noticias/202608/eca-digital-conheca-as-regras-de-protecao-de-criancas-e-adolescentes-no-ambiente-online)).
  - **Como o produto atende:**
    - **Idade:** vem do cadastro da escola parceira, e não da autodeclaração.
    - **Supervisão parental:** é o site do responsável (spec 08).
    - **Sem publicidade e sem uso dos dados para fins comerciais.**
    - **Sem prender o aluno:** limite de mensagens proativas (spec 02).
    - **Controle dos dados:** retenção definida, e o responsável revoga quando quiser.
  - **Antes de produção:** validar com advogado e acompanhar a regulamentação da ANPD, que ainda está incompleta.
- **Contas a criar:** Recall.ai, ElevenLabs e LiveKit Cloud (a integração com o Recall pressupõe um servidor LiveKit). A conta Google do tutor também precisa existir. As chaves da OpenAI e da Anthropic já estão em `~/.hackathon.env`.
- **URLs públicas:** o Recall precisa alcançar os webhooks e a página do quadro. Na demo, vale deploy ou `ngrok`.
- **Preparação permitida antes das 9h20:** conteúdo em texto, como dados da escola fictícia em tabelas, prompts e `DESIGN.md`, entra em `specs/` como especificação. No dia, vira seed e código.

## 4. Abordagens consideradas (voz na chamada)

| Abordagem | Como funciona | Troca |
| --- | --- | --- |
| A. Realtime da OpenAI puro | Um modelo ouve e fala | Menor atraso; voz menos natural em português; cérebro só GPT |
| B. Cascata no LiveKit | Transcrição → LLM (Claude ou GPT) → ElevenLabs | Voz natural e cérebro livre; mais atraso |
| C. Agente pronto da ElevenLabs | ElevenLabs hospeda tudo | Mais rápido de montar; pouco controle do quadro e do contexto |
| **D. Híbrida (escolhida)** | Realtime da OpenAI ouve e pensa em **texto**; ElevenLabs fala | Quase o atraso de A com a voz de C; o Claude fica fora do caminho da fala |

**Escolhida: D**, pelo João (27/11). Ela é configuração suportada no LiveKit Agents: `RealtimeModel(modalities=["text"])` mais TTS separado ([docs](https://docs.livekit.io/agents/models/realtime/)). A entrada no Meet é pelo Recall.ai com integração direta ao LiveKit ([LiveKit + Recall](https://livekit.com/blog/bring-livekit-agents-into-zoom-google-meet-and-microsoft-teams-with-recall-ai)). O quadro é uma página web enviada como compartilhamento de tela ([Recall Output Media](https://docs.recall.ai/docs/stream-media)). A Media API oficial do Meet não serve, porque só recebe áudio e será desligada em 15/01/2027.

## 5. Arquitetura

```
                ┌────────────── Site (Next.js) ──────────────┐
 Aluno ────────►│ agendar · minhas aulas · conversar com aula │
   │            │ voz→texto · treinar redação                 │
   │            └──────────────┬──────────────────────────────┘
   │ WhatsApp                  │
   └──► Worker WhatsApp ───────┤        (todos falam com o mesmo núcleo)
        (whatsapp-web.js)      ▼
                    ┌──── Núcleo (API + banco Supabase) ────┐
                    │ alunos · escola · cronograma · livros │
                    │ aulas (máquina de estados) · eventos  │
                    └──┬───────────────┬──────────────┬─────┘
       aula agendada   │               │ hora da aula │ aula concluída
                       ▼               ▼              ▼
              Preparador (Claude)   Orquestrador   Pós-aula (Claude)
              plano da aula         da chamada     tópicos · resumo ·
                                       │           exercícios · slides
                                       ▼
                          Recall.ai bot no Google Meet
                       câmera/áudio ◄── Página do mascote (Rive) ◄──► sala LiveKit ◄──► Agente de voz
                                                                         ├─ ouve/pensa: OpenAI Realtime (texto)
                                                                         ├─ fala: ElevenLabs
                                                                         └─ ferramentas → eventos do quadro e estado do mascote
                       compartilhar tela ◄── Página do quadro (assina os eventos)
```

**Peças e responsabilidades**

| Peça | Faz | Spec |
| --- | --- | --- |
| Núcleo de domínio | Dados, máquina de estados da aula, eventos entre peças | `componentes/01-nucleo-e-agendamento.md` |
| Worker WhatsApp | Triagem e agendamento por conversa; avisos | `componentes/02-whatsapp.md` |
| Preparador da aula | Busca o cronograma, o livro e a BNCC e monta o plano da aula | `componentes/03-preparador.md` |
| Chamada e agente de voz | Recall + LiveKit + Realtime + ElevenLabs; ferramentas da aula | `componentes/04-chamada-e-voz.md` |
| Quadro ao vivo | Página que desenha a partir de eventos | `componentes/05-quadro.md` |
| Pós-aula | Transcrição, tópicos, resumo, exercícios, slides | `componentes/06-pos-aula.md` |
| Site | As telas do aluno, a conversa com a aula, a redação, o progresso | `componentes/07-site.md` |
| Responsável | Consentimento, resumo semanal no WhatsApp, acesso às aulas | `componentes/08-responsavel.md` |
| Mascote | Rosto animado do tutor na câmera do Meet e identidade visual do produto | `componentes/09-mascote.md` |

**Decisões transversais**

- **Uma só fonte da verdade:** o banco (Supabase/Postgres). Site, WhatsApp e agentes nunca guardam estado próprio.
- **Eventos entre peças** (Observer): mudar o estado de uma aula publica um evento (`aula.agendada`, `aula.iniciada`, `aula.concluida`). Preparador, orquestrador e pós-aula escutam. Na demo, Supabase Realtime ou uma tabela de eventos lida em laço.
- **Máquina de estados da aula:** transições válidas em um mapa único, e qualquer transição fora dele dá erro (detalhe no spec 01).
- **Adaptadores para todo serviço externo:** IA (Claude, OpenAI e Ollama), Recall, ElevenLabs, TutorIA, WhatsApp e Google Calendar/Meet. Nenhum SDK de terceiros fora do seu adaptador. Toda chamada externa tem retry com backoff e jitter, no máximo 3 tentativas.
- **Modelos:** a conversa ao vivo usa `gpt-realtime-2.1` em modo texto. A preparação, o pós-aula, a triagem e a conversa com a aula usam Claude (`claude-opus-5-5`). A voz é ElevenLabs, em modelo de baixa latência. A transcrição do site usa `gpt-4o-transcribe`.

## 6. Fluxo principal (a aula da Ana)

1. Ana pede reforço de biologia (site ou WhatsApp). A triagem descobre a turma, consulta o cronograma ("meiose, cap. 4, ontem"), confirma o tema e o horário e cria a aula em `agendada`.
2. O evento `aula.agendada` dispara o preparador. Ele monta o **plano da aula** (objetivos, roteiro, perguntas de checagem, desenhos previstos, trechos do livro) e move a aula para `preparada`.
3. Na criação da aula, o núcleo também cria o evento do Meet (Google Calendar), convida o e-mail da Ana e manda o link no WhatsApp.
4. Na hora marcada, o orquestrador cria o bot do Recall no link do Meet, já ligado à sala do LiveKit e à página do quadro. A aula vai para `em_andamento`.
5. O agente de voz conduz a aula com o plano como contexto e usa as ferramentas: desenhar no quadro, consultar o material, registrar uma dúvida, trocar de modo, encerrar.
6. Ao encerrar, a transcrição completa é salva e a aula vai para `concluida`. O pós-aula gera tópicos, resumo, exercícios e slides, a aula vai para `entregue`, e Ana recebe o aviso no WhatsApp.
7. No site, Ana vê a aula, conversa com ela e faz os exercícios.

## 7. O que foi decidido pelo João

- Track Educação, foco só no aluno, **do 6º ano do fundamental ao 3º ano do médio, em todas as matérias** (28/11). O assunto é o que o aluno ou a grade definir; meiose é só exemplo.
- Dois diferenciais: a chamada de vídeo funcionando de verdade e a **forma de ensino**, com adaptação a neurodivergentes sem pedir diagnóstico (spec 10).
- Planos Pro, Max, Ultra e Enterprise para escolas, com personalização por escola e por aluno (spec 11).
- No Meet, alguém admite o tutor na reunião; isso está aceito (28/11).
- Site e chamada são os principais; o WhatsApp é facilitador; o Telegram fica para depois.
- Uma matéria por aula, aulas ilimitadas. Matérias pré-definidas: ciências/biologia, matemática, português, filosofia, sociologia e outras.
- O tutor entra no Google Meet como participante, via Recall.ai. Conta a ser criada pelo time.
- Arquitetura de voz híbrida: OpenAI Realtime em texto, com voz ElevenLabs.
- O tutor vai atrás do material: o aluno só diz o livro ou o professor.
- Modos inspirados no Khanmigo: tutor socrático na chamada e tutor de redação no site, com a API do TutorIA.
- No site: acompanhar aulas, conversar com a transcrição, ver tópicos, falar em vez de digitar, treinar redação e agendar.
- É uma demo: escala e produção não pesam nas decisões.
- O tutor puxa a conversa com o contexto da semana, não só do dia.
- Responsáveis entram no produto: consentimento, resumo semanal e acesso às aulas. A escola também autoriza.
- Falhas: espera de 15 minutos pelo aluno, retomada de onde parou se cair, e sempre um caminho alternativo à chamada.
- **Mascote próprio animado no Rive** (inspirado no conceito do Aidan, da Sable, sem copiá-lo). É a câmera do tutor no Meet, com a boca mexendo pela voz, e a identidade visual do produto.

## 8. Escolhas minhas, para o João conferir

- Redação fica só no site, e não na chamada.
- O cronograma e os livros vêm da escola parceira. Na demo, a escola é fictícia e os dados ficam no banco.
- **Entrada do bot no Meet (pesquisado em 27/11):** a reunião é criada com acesso **"Aberto"** e sem sala de espera. Nesse caso, o Recall verificou que um bot sem login entra sem ninguém admitir ([Recall: skip the waiting room](https://docs.recall.ai/docs/google-meet-skip-the-waiting-room)). O caminho do bot logado foi descartado: exige um Google Workspace pago dedicado ao bot, com SSO legado por SAML ([Recall: signed-in bots](https://docs.recall.ai/docs/google-meet-login-getting-started)).
  - **Testado em 27/11, no app do Meet:** o Gmail pessoal do João tem "Host management" e os controles de participantes, mas **não tem "Meeting access" (Aberto/Confiável/Restrito)**. Pelo Gmail, o bot fica batendo na porta até alguém admitir.
  - **Ordem de preferência para a conta do tutor:**
    1. Uma conta **Google Workspace que já exista** (ex.: a institucional do LAVID/UFPB), se o administrador permitir reunião com acesso "Aberto". Custo zero; o João testa.
    2. Um **Google Workspace Business Starter** próprio, com período de teste. Exige um domínio, e a conta é criada pelo João.
    3. **Só na demo:** a reunião é do Gmail do João, e ele, presente no palco, admite o bot com um toque. Funciona para a banca, mas não representa o produto (o aluno sozinho não admite ninguém).
  - Garantia não existe: o Google pode barrar por verificação de risco. Por isso, a sala própria fica sempre pronta como alternativa.
- O Calendar cria o evento com o Meet e convida o e-mail do aluno.
- Stack: Next.js no site, Python para o agente de voz (LiveKit Agents), Node para o worker do WhatsApp (whatsapp-web.js exige Node) e Supabase como banco e realtime.
- Login do aluno simples na demo, com usuário de teste.
- O caminho alternativo à chamada é uma sala no próprio site, direto no LiveKit, com o mesmo agente e o mesmo quadro. O João disse que "sempre vai ter o fallback"; entendi como esta sala.
- Segurança na chamada: o tutor volta ao assunto se o aluno desviar. Diante de sinal de sofrimento, ele acolhe, indica o CVV (188) e avisa o responsável e a escola. Ele não conversa sobre temas impróprios para a idade.

## 9. Entrega, demora e time

### Onde cada peça roda (decisão do João: tudo publicado, nada de modo só local)

| Peça | Onde roda | Por quê |
| --- | --- | --- |
| Site, rotas de API, webhooks do Recall, página do quadro, tarefas agendadas (Vercel Cron) | **Vercel** | O time já tem conta e o deploy é rápido. Os URLs públicos que o Recall exige saem prontos |
| Banco, realtime do quadro, arquivos | **Supabase** (nuvem) | Um só lugar para todo mundo |
| Agente de voz (Python) | **LiveKit Cloud**, com o deploy de agentes deles | A Vercel não roda processos longos nem áudio em tempo real |
| Worker do WhatsApp (Node + Chromium) | Notebook do time ligado durante a demo, com fallback para um servidor sempre ligado (Railway ou Fly) | O whatsapp-web.js precisa de navegador e sessão contínuos, o que a Vercel não oferece |

O README traz o link público e, para quem quiser rodar, os passos locais.

### Demora (decisão do João: o mínimo possível)

Meta (ajustada na D11 após a medição de 28/11): **menos de 1,5 s P50** entre o aluno parar de falar e a primeira sílaba do tutor na sala própria (~2,5 s pelo Meet), e menos de 500 ms para a voz parar quando o aluno interrompe. "Milissegundos" puros não existem nesse caminho: só detectar que o aluno terminou de falar leva algumas centenas de milissegundos. Por isso, cada salto é medido e otimizado:

1. **Detecção de fim de fala:** a do Realtime, ajustada para português e para silêncio curto.
2. **Primeiro texto:** resposta em streaming; a primeira frase é curta, e o resto vem depois.
3. **Voz:** o modelo mais rápido da ElevenLabs, em streaming por WebSocket, começando na primeira frase.
4. **Rede:** agente e LiveKit na região mais próxima do Recall e do Meet; nada de chamada ao banco no caminho da fala (contexto carregado antes da aula).
5. **Ferramentas:** o desenho é publicado em paralelo com a fala, sem esperar resposta.

O agente registra o tempo de cada salto em todas as falas. O plano tem um ponto de medição cedo: se o híbrido passar da meta, o João vê os números e decide entre otimizar mais ou trocar para a abordagem A, com voz da própria OpenAI. A troca é uma configuração do agente.

### Time (4 pessoas, todas full-stack; João lidera)

Cada frente tem arquivos próprios, para ninguém pisar no código do outro. Os contratos entre elas (eventos do quadro, plano da aula, tabelas) são fechados juntos na primeira meia hora e registrados em `docs/DECISIONS.md`.

| Pessoa | Frente | Specs |
| --- | --- | --- |
| **João** (líder) | Chamada e voz: orquestrador, Recall, agente LiveKit, medição de demora. Também os contratos, as decisões e o pitch | 04 |
| Marcello Siqueira (@marcellospff) | Mascote (personagem e animação no Rive), quadro ao vivo e sala própria (cliente LiveKit no navegador). Também o `DESIGN.md` visual | 09, 05, parte do 07 |
| João Meireles (@joaomeireles1) | Núcleo e banco (Supabase, estados, seed da escola fictícia), WhatsApp e responsável (consentimento, resumo semanal) | 01, 02, 08 |
| Bruno Costa (@brunocostaar) | Site do aluno, preparador e pós-aula (os trabalhos do Claude que alimentam o site) e redação com o TutorIA | 03, 06, 07 |

A atribuição das frentes é uma proposta; o time pode trocar entre si.

O João fica com a peça de maior risco e com a costura entre as frentes.

## 10. Deixado para quem constrói

- A escolha exata das bibliotecas de desenho do quadro (fórmulas, gráficos, diagramas).
- O formato interno do plano da aula, dos eventos e das tabelas, desde que siga os specs dos componentes.
- A voz da ElevenLabs, o prompt do tutor e o vocabulário dos desenhos.
- A ordem de construção e a fatia que aparece na demo do sábado (vai para o plano).
