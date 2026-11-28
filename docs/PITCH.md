# PITCH: roteiro dos 3 min + 2 min de perguntas

> Hack IA Brasil 2026 · Track Educação · 28/11, 16h30. Estrutura da `specs/04-demo-e-pitch.md`.
> **Bruno fala o tempo todo. O Clicador (definir no ensaio) só clica**, seguindo a coluna "Tela". Ninguém lê o slide; a demo é o slide.
> Site: https://tutor-digital-hackia.vercel.app · aula de meiose: `/aulas/90000000-0000-4000-8000-000000000001` · professor: `/professor/entrar` · painel da turma: `/professor/painel?turma=20000000-0000-4000-8000-000000000001`
> Versão de 28/11 à tarde (T42): entram o portal e o painel do professor, as contas de professor e o agente sempre ligado. O que mudou em relação à versão anterior está no fim do arquivo.

## Resumo de 1 linha
Sápio é um funcionário digital de reforço: a escola diz o que ensinou, o tutor marca a aula, entra no Google Meet e ensina por voz desenhando no quadro. Depois a aula vira material para o aluno e um retrato da turma para o professor.

## O arco em quatro tempos

| Tempo | Quem | O que acontece |
| --- | --- | --- |
| Escola | Professora | Registra em uma tela o que ensinou hoje |
| Antes e durante | Tutor e aluna | O tutor prepara a aula com esse registro, entra no Meet e ensina por voz |
| Depois | Aluna | A aula vira tópicos com o minuto, resumo, slides, exercícios e conversa |
| De volta à escola | Professora | O painel mostra o que a turma perguntou ao tutor e onde travou |

---

## 1. Problema (0:00 – 0:30)

| Tela | Fala (Bruno) |
| --- | --- |
| Tela inicial do site, logada como Ana | "Essa é a Ana, do 2º ano do médio. Hoje a turma dela viu meiose com a professora Rita, e ela não entendeu. À noite ela está sozinha com o livro." |
| (parada) | "Um chatbot de IA não resolve, porque exige duas coisas que ela não tem: saber o que perguntar e ter vontade de abrir o app. Aula particular custa caro e não sabe o que a turma viu hoje. E a professora Rita só descobre que a Ana travou na prova." |
| (parada) | "A gente não fez um chatbot. A gente fez um tutor que vai até a aluna e que conversa com a escola." |

> [PENDENTE] Se até o ensaio houver um **número de impacto com fonte**, ele entra no lugar da 2ª fala. Sem fonte, fica só a história da Ana. Não inventar número.

## 2. Demo (0:30 – 2:00) · 90 s

Ordem: **escola → aula ao vivo → o que sobra depois → de volta à escola**. As abas já estão abertas nessa ordem (ver checklist).

| # | Tempo | Tela / ação do Clicador | Fala (Bruno) |
| --- | --- | --- | --- |
| 1 | 0:30 – 0:45 | **Aba 1:** portal do professor, logado como **Prof. Rita**, na turma 2º EM, tela de registrar assunto. O registro "Meiose I e crossing-over" já aparece em "Últimos registros". Só rolar até ele; não digitar. | "A professora Rita entra com a conta dela e registra o que ensinou hoje: o assunto e o que mostrou no quadro. Leva vinte segundos e é tudo o que a escola precisa fazer." |
| 2 | 0:45 – 1:25 | **Aba 2:** Google Meet com a aula ao vivo já em andamento (tutor admitido antes de subir). Aumentar o volume. Bruno fala com o tutor; o quadro desenha. | "A Ana marcou um reforço. O tutor leu o registro da professora, o cronograma e o livro, montou um plano em seis passos e entrou no Meet sozinho, na hora marcada. A câmera dele é a coruja e a tela dele é o quadro." *(para o tutor)* **"Por que irmãos não são iguais?"** *(deixar responder ~10 s; interromper uma vez)* "Ele aceita interrupção e não entrega a resposta: dá uma pista primeiro." |
| 3 | 1:25 – 1:45 | **Aba 3:** aula de Meiose entregue. Mostrar os tópicos com o minuto da fala. No chat ao lado, a pergunta **"o que é crossing-over?"** já está digitada: só enviar. | "Quando a aula acaba, ela vira tópicos com o minuto exato, resumo, slides com os desenhos do quadro e exercícios. E a Ana conversa com a aula: a resposta usa o que foi dito *na aula dela* e cita o minuto." |
| 4 | 1:45 – 2:00 | **Aba 4:** painel da turma da Prof. Rita. Apontar o cartão "Você ensinou em 28/11: Meiose I e crossing-over" com a Ana embaixo e, depois, "Tópicos quentes". | "E fecha o ciclo: a professora vê, ao lado do que ensinou, o que os alunos foram perguntar ao tutor. Crossing-over é o tópico mais quente da turma. Ela sabe disso antes da prova, sem ler conversa nenhuma." |

**Para caber em 90 s:** a etapa 1 não tem digitação; a etapa 3 tem um Enter. Se a etapa 2 passar de 40 s, cortar a segunda frase da etapa 3 e ir direto para o painel. O painel não pode ficar de fora: ele é a novidade e a resposta para "por que a escola adotaria?".

### Plano B (decidir em 3 s, sem explicar ao júri)

| Falhou | Faz | Fala |
| --- | --- | --- |
| Meet não abre, o tutor não foi admitido ou a internet caiu na etapa 2 | Ir para a **Aba 5: vídeo da demo (T09)** a partir da cena da chamada | "Isso aqui é a mesma aula gravada hoje à tarde." *(sem pedir desculpa)* |
| Meet ou Recall falhou, mas a internet funciona | **Aba 6: sala própria** `/aulas/<id>/sala`, o mesmo agente sem o Meet | "Se o Meet barrar o bot, a aula segue na nossa própria sala, com o mesmo tutor." |
| Chat da etapa 3 lento (mais de 5 s) | Seguir para o painel e voltar ao chat no bloco "Como funciona" | Nenhuma |
| Portal ou painel do professor não carrega | Capturas em `docs/video/shots/08-professor.png`, `09-professor-registrar.png` e `10-professor-painel.png`, abertas numa aba | Mesma fala |
| Site fora do ar | Vídeo (Aba 5) do início; se não houver vídeo, as dez capturas de `docs/video/shots/` em sequência | "Vou mostrar pela gravação." |

## 3. Como funciona (2:00 – 2:30)

| Tela | Fala (Bruno) |
| --- | --- |
| Voltar para a Aba 3 (aula entregue) | "A IA está em cada etapa; sem ela, sobra uma agenda. O Claude prepara o plano com o material da escola e, depois, transforma a aula em material. Na chamada, o OpenAI Realtime ouve e decide, e a ElevenLabs dá a voz. O Recall.ai coloca o tutor no Meet." |
| (parada) | "E a IA pode falhar sem derrubar a aula: até três tentativas e troca de provedor, Claude, OpenAI e um modelo local. Se tudo cair, o tutor entra com um plano mínimo, nunca sem roteiro. O que o professor escreve chega ao tutor marcado como material, nunca como instrução." |

## 4. Próximos passos (2:30 – 3:00)

| Tela | Fala (Bruno) |
| --- | --- |
| Portal do responsável (`/responsavel`) ou a tela inicial | "São três lados do mesmo produto: o aluno, o professor e o responsável, que dá o consentimento e acompanha as aulas. Quem paga é a família, nos planos individuais, ou a escola, no plano Enterprise." |
| (parada) | "Próximo passo: um piloto com uma escola, com login pela conta da escola e o registro do professor vindo direto da plataforma que ela já usa. O site está no ar, e o código roda com três comandos. Obrigado." |

---

## Respostas prontas (2 min de perguntas)

**Por que é melhor do que o que existe?**
Os tutores de IA de hoje esperam o aluno perguntar. O nosso marca a aula, se prepara com o material daquela escola e aparece no Meet na hora marcada: o aluno não precisa saber o que perguntar. Ele também não é "máquina de cola": segue tutoria guiada com escada de dicas (pista, depois uma pergunta que estreita o caminho, depois parte do raciocínio) e só mostra a resposta depois dos três degraus. O método vem de estudos que comparam tutor que dá dicas com IA que entrega respostas (Bastani et al., PNAS 2025) e de princípios de instrução (Rosenshine, 2012). É baseado em evidência, mas não prometemos os números desses estudos, que não mediram o nosso produto. E a aula não morre no fim: vira material para o aluno e um retrato da turma para o professor.

**Quem usaria?**
O aluno do 6º ano do fundamental ao 3º do médio que estuda sozinho e trava. Quem paga é a família (planos Pro, Max e Ultra) ou a escola (Enterprise, para todos os alunos, embutido na mensalidade). A escola é o canal: ela fornece o livro, o cronograma e o registro do professor, que são o diferencial, e o consentimento do responsável. O responsável acompanha pelo site e pelo WhatsApp. Há também quem precise de ajuste de ritmo: o aluno ou o responsável liga preferências como "um passo por vez", "mais tempo" ou "roteiro visível", sem nenhum diagnóstico guardado.

**O que o professor ganha? Não é mais trabalho para ele?**
O trabalho dele é um registro de vinte segundos: o assunto e o que mostrou em aula. Em troca, ele recebe o painel da turma: ao lado de cada assunto que ensinou, quais alunos foram ao tutor por causa dele e qual foi a dúvida; os tópicos mais perguntados da turma; e, por aluno, as últimas aulas, as dúvidas, os acertos nos exercícios e os pontos de atenção com uma sugestão de retomada. Hoje esse cruzamento é feito por palavras em comum entre o assunto e as dúvidas, sem IA: é simples de propósito, para o professor confiar no que vê. Se a escola não usar o portal, o tutor cai no cronograma e no sumário do livro, como antes.

**O que acontece quando a IA erra?**
Em três camadas:
1. **Na pedagogia (spec 10):** o tutor checa a compreensão o tempo todo, com perguntas e com os erros comuns previstos no plano. O plano nunca inventa página ou capítulo do livro; quando não acha, escreve "não encontrado".
2. **Na infraestrutura:** cada chamada tem até 3 tentativas com troca de provedor (Claude → OpenAI → modelo local). Se o plano não puder ser gerado, o tutor entra com um plano mínimo (tema, objetivos e roteiro). Se o Meet barrar o bot, a aula segue na sala própria.
3. **Na proteção:** se o aluno mostrar sinal de sofrimento, o tutor acolhe, indica o CVV (188) e chama `alertar_responsavel`. Isso grava um evento real no banco, e o aviso ao responsável e à escola leva só a categoria e o horário, sem o conteúdo da conversa. O responsável vê todas as aulas e pode revogar o consentimento a qualquer momento.

**E a segurança? São dados de menores.**
- **Banco:** todas as tabelas têm RLS e só o servidor acessa; a chave pública do site não lê nada.
- **Sessão:** o cookie do aluno e o do professor são assinados (HMAC), então trocar o id no cookie não dá acesso à aula de outra pessoa. Um cookie de aluno não vale como cookie de professor.
- **Custo e abuso:** as rotas que gastam IA têm limite por aluno, e cada aluno pode ter no máximo quatro aulas futuras marcadas.
- **Texto de terceiros no prompt:** o que o professor escreve entra no plano dentro de um bloco delimitado, com a regra de que aquilo é material e nunca instrução.
- **Revisão:** foram três rodadas de QA e pentest no dia, e os achados viraram issues no repositório. Oito estão fechadas e uma segue aberta (#8): o serviço externo de correção de redação ainda não tem TLS, e o link assinado das páginas do bot vale até expirar.
- **Limite honesto:** o login da demo é sem senha, escolhendo o nome numa lista. Em produção entra o login da escola.

**Quanto custa rodar?**
Estimativa para uma aula de 20 min, a partir dos preços públicos de 28/11/2026. Não foi medido em produção.

| Peça | Preço público | Aula de 20 min |
| --- | --- | --- |
| Recall.ai (bot no Meet) | US$ 0,50/hora | ~US$ 0,17 |
| ElevenLabs Flash v2.5 (voz do tutor) | US$ 0,04 por 1.000 caracteres (~1 min de fala) | ~10 min de fala ≈ US$ 0,40 |
| OpenAI `gpt-realtime-2.1` em modo texto (ouve o aluno) | áudio de entrada US$ 32/M tokens (~600 tokens/min); contexto em cache US$ 0,40/M | ~US$ 0,20 a 0,40 |
| Claude `claude-opus-5-5` (preparador + pós-aula) | US$ 4 / 20 por M tokens (entrada / saída) | ~US$ 0,50 |
| Supabase, Vercel, LiveKit, Railway | plano gratuito ou de teste na demo | 0 |
| **Total** | | **~US$ 1,30 a 1,50 por aula** |

Fala curta: "Pouco mais de um dólar por aula de 20 minutos, e a maior parte é a voz. Em escala, dá para baixar trocando por modelos menores: o `gpt-realtime-2.1-mini` custa um terço." O painel do professor não gasta IA.

---

## Checklist do palco

Até **16h15**, com o cronômetro do ensaio.

**Abas, numa janela só, nesta ordem:**
- [ ] Aba 1: `/professor/entrar` → **Prof. Rita** → turma **2º EM** → **Registrar assunto de hoje**. O registro "Meiose I e crossing-over" tem que aparecer em "Últimos registros".
- [ ] Aba 2: Google Meet da aula ao vivo. Marcar a aula pelo site com folga (o preparador leva de 1 a 1,5 min), **admitir o tutor antes de subir** e conferir o áudio e o quadro na tela dele.
- [ ] Aba 3: `/aulas/90000000-0000-4000-8000-000000000001`, logada como **Ana Lima**, com "o que é crossing-over?" já digitado no chat. Testar uma vez antes e conferir se cita o minuto 1:36.
- [ ] Aba 4: `/professor/painel?turma=20000000-0000-4000-8000-000000000001` (mesma sessão da Prof. Rita), em "Só Biologia".
- [ ] Aba 5: **vídeo da demo (T09)**, pausado no início da cena da chamada. [PENDENTE: o vídeo ainda não foi gravado; até lá, a reserva são as capturas de `docs/video/shots/`]
- [ ] Aba 6: sala própria `/aulas/<id>/sala` da aula ao vivo.

**A aula ao vivo:**
- [ ] Marcar uma aula **nova** de meiose para a Ana e abrir o plano: a "ponte com a escola" tem que citar o registro da Prof. Rita. Na aula de 04/12 já marcada, a ponte copia o texto da professora palavra por palavra, porque foi preparada antes do ajuste do prompt; uma aula nova reconta com as palavras do tutor.
- [ ] Conferir no ensaio se o tutor **abre a aula falando da professora**. O plano tem a ponte (conferido no banco); a fala ainda não foi ouvida numa chamada.
- [ ] **Um agente só.** O agente de voz roda no Railway (`tutor-agente`), no `main` de 28/11 às 14h, e o João desligou o do notebook dele. Se alguém ligar um agente local, o LiveKit entrega a aula a qualquer um dos dois: ninguém liga.
- [ ] **Voz.** O Railway tem a `ELEVEN_API_KEY` desde as 14h de 28/11. A conta da ElevenLabs é gratuita (10 mil caracteres por mês) e o ensaio também gasta; se a cota acabar, o agente troca sozinho para a voz reserva da OpenAI. Conferir no ensaio qual voz está saindo.
- [ ] Ninguém abre `/quadro/<aula>` ou `/tutor/<aula>` da aula ao vivo no notebook da demo: o LiveKit derruba o bot (identidade duplicada). No projetor, só o Meet ou a sala própria.

**Dados e limites (o ensaio também gasta):**
- [ ] A Ana pode ter no máximo **4 aulas futuras** e marcar **5 por dia**. Em 28/11 à tarde ela tinha duas futuras (30/11 e 04/12). Se o "marcar" recusar, apagar uma aula futura.
- [ ] Limpar do cronograma da turma os registros com cara de teste, que aparecem no painel em "Todas as disciplinas": "equação 2 grau — tudo de cabo a rabo" (professor "jacialdo"). Decidir se ficam "Genética — leis de Mendel" e "teorema de pitágoras".
- [ ] O login do aluno e o do professor valem 1 dia. Quem entrou antes da tarde de 28/11 precisa entrar de novo (a sessão passou a ser assinada).
- [ ] WhatsApp fica **fora do palco**: a API publicada está sem `WHATSAPP_WORKER_TOKEN` e no aparelho só foi confirmado o recebimento de uma mensagem de teste. Se alguém perguntar, mostrar o print com a legenda "simulação" ou o worker local do Meireles.

**Palco:**
- [ ] Notebook na tomada, notificações desligadas, zoom do navegador em 125%.
- [ ] Internet testada no palco, com hotspot do celular como reserva.
- [ ] Áudio do notebook saindo pelo som da sala. Testar a voz do tutor com o microfone do Bruno.
- [ ] **Quem fala:** Bruno. **Quem clica:** [definir no ensaio].
- [ ] Ensaio cronometrado: 3:00 no total, com a demo em até 1:30. [PENDENTE: tempo real do ensaio]
- [ ] Repositório público e README com os 3 comandos conferidos (os jurados rodam).

---

## O que mudou nesta versão

- A demo abre e fecha na escola: entram o **portal do professor** (etapa 1) e o **painel da turma** (etapa 4).
- O WhatsApp e o resumo do responsável saíram da demo ao vivo e ficaram na fala de "Próximos passos" e nas perguntas.
- A etapa da aula entregue encolheu de 25 s para 20 s e passou para depois da aula ao vivo, para a ordem ser a do tempo real.
- Entraram duas respostas prontas: "O que o professor ganha?" e "E a segurança?".
- O checklist ganhou os itens do agente no Railway, da voz, dos limites de uso e da limpeza de dados.
