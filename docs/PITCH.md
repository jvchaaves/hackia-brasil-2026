# PITCH: roteiro dos 3 min + 2 min de perguntas

> Hack IA Brasil 2026 · Track Educação · 28/11, 16h30. Estrutura da `specs/04-demo-e-pitch.md`.
> **Bruno fala o tempo todo. O Clicador (definir no ensaio) só clica**, seguindo a coluna "Tela". Ninguém lê o slide; a demo é o slide.
> Links: site https://tutor-digital-hackia.vercel.app · aula de meiose `/aulas/90000000-0000-4000-8000-000000000001`

## Resumo de 1 linha
Um funcionário digital de reforço: marca a aula, estuda o material da escola, entra no Google Meet e ensina por voz desenhando no quadro. Depois, a aula vira material e conversa.

---

## 1. Problema (0:00 – 0:30)

| Tela | Fala (Bruno) |
| --- | --- |
| Tela inicial do site, logada como Ana | "Essa é a Ana, do 2º ano do médio. Ontem a turma dela viu meiose, capítulo 4, com a professora Rita, e ela não entendeu. Hoje à noite ela está sozinha com o livro." |
| (parada) | "Um chatbot de IA não resolve, porque exige duas coisas que ela não tem: saber o que perguntar e ter vontade de abrir o app. E aula particular custa caro e não sabe o que a turma viu ontem." |
| (parada) | "A gente não fez um chatbot. A gente fez um tutor que vai até ela." |

> [PENDENTE] Se até o ensaio houver um **número de impacto com fonte**, ele entra no lugar da 2ª fala. Sem fonte, fica só a história da Ana. Não inventar número.

## 2. Demo (0:30 – 2:00) · 90 s

Ordem: **aula entregue → aula ao vivo → o que sobra depois**. As abas já estão abertas na ordem (ver checklist).

| # | Tempo | Tela / ação do Clicador | Fala (Bruno) |
| --- | --- | --- | --- |
| 1 | 0:30 – 0:55 | **Aba 1:** aula de Meiose entregue. Rolar devagar pelos tópicos (cada um com o minuto da fala). No chat ao lado, digitar **"o que é crossing-over?"** e enviar. | "Essa é uma aula que a Ana já teve. O tutor transformou a conversa em tópicos com o minuto exato, resumo, exercícios e slides. E ela pode conversar com a aula. Olha: ele responde com o que foi dito *na aula dela* e cita o minuto: 1:36." |
| 2 | 0:55 – 1:35 | **Aba 2:** Google Meet com a aula ao vivo já em andamento (tutor admitido antes de subir). Aumentar o volume. Bruno fala com o tutor; o quadro desenha. | "Agora ao vivo. O tutor entrou no Meet sozinho, na hora marcada. Antes, leu o cronograma da turma e o livro e montou um plano em 6 passos. A câmera dele é o mascote e a tela dele é o quadro." *(para o tutor)* **"Por que irmãos não são iguais?"** *(deixar o tutor responder ~10 s; interromper uma vez)* "Ele aceita interrupção e não entrega a resposta: dá uma pista primeiro." |
| 3 | 1:35 – 2:00 | **Aba 1 de novo:** slides com os desenhos do quadro e exercícios. Depois **Aba 3** (ou o celular no projetor): WhatsApp com a revisão espaçada da Ana e o resumo do responsável. | "Quando a aula acaba, isso vira os slides com os mesmos desenhos e os exercícios. Dois dias depois, o tutor manda duas perguntas de revisão no WhatsApp da Ana. O pai recebe o resumo da semana: o que ela estudou e onde travou." |

### Plano B (decidir em 3 s, sem explicar ao júri)

| Falhou | Faz | Fala |
| --- | --- | --- |
| Meet não abre, o tutor não foi admitido ou a internet caiu na etapa 2 | Ir para a **Aba 4: vídeo da demo (T09)** a partir da cena da chamada | "Isso aqui é a mesma aula gravada hoje à tarde." *(sem pedir desculpa)* |
| Meet ou Recall falhou, mas a internet funciona | **Aba 5: sala própria** `/aulas/<id>/sala`, o mesmo agente sem o Meet | "Se o Meet barrar o bot, a aula segue na nossa própria sala, com o mesmo tutor." |
| Chat da etapa 1 lento (mais de 5 s) | Seguir falando por cima e voltar ao chat no fim da etapa | Nenhuma |
| Site fora do ar | Vídeo (Aba 4) do início | "Vou mostrar pela gravação." |
| WhatsApp não chegou | Print salvo na Aba 3 | Mesma fala |

## 3. Como funciona (2:00 – 2:30)

| Tela | Fala (Bruno) |
| --- | --- |
| Voltar para a Aba 1 (ou o diagrama do README, se houver) | "A IA está em cada etapa; sem ela, sobra uma agenda. O Claude prepara o plano com o material da escola e, depois, transforma a aula em material. Na chamada, o OpenAI Realtime ouve e decide, e a ElevenLabs dá a voz. O Recall.ai coloca o tutor no Meet." |
| (parada) | "E a IA pode falhar sem derrubar a aula: até três tentativas e troca de provedor, Claude, OpenAI e um modelo local. Se tudo cair, o tutor entra com um plano mínimo, nunca sem roteiro." |

## 4. Próximos passos (2:30 – 3:00)

| Tela | Fala (Bruno) |
| --- | --- |
| Tela do responsável ou de planos | "Quem usa: alunos do 6º ano ao 3º do médio. Quem paga: a família, nos planos individuais, ou a escola, no plano Enterprise, que já entrega o material e o cronograma de cada turma. É assim que o tutor chega sabendo o que a turma viu ontem." |
| (parada) | "Próximo passo: um piloto com uma escola, ligar a cobrança e o painel da coordenação. O site está no ar, e o código roda com três comandos. Obrigado." |

---

## Respostas prontas (2 min de perguntas)

**Por que é melhor do que o que existe?**
Os tutores de IA de hoje esperam o aluno perguntar. O nosso marca a aula, se prepara com o material daquela escola e aparece no Meet na hora marcada: o aluno não precisa saber o que perguntar. Ele também não é "máquina de cola": segue tutoria guiada com escada de dicas (pista, depois uma pergunta que estreita o caminho, depois parte do raciocínio) e só mostra a resposta depois dos três degraus. O método vem de estudos que comparam tutor que dá dicas com IA que entrega respostas (Bastani et al., PNAS 2025) e de princípios de instrução (Rosenshine, 2012). É baseado em evidência, mas não prometemos os números desses estudos, que não mediram o nosso produto. E a aula não morre no fim: vira tópicos com o minuto, exercícios, slides e uma conversa que cita o trecho.

**Quem usaria?**
O aluno do 6º ano do fundamental ao 3º do médio que estuda sozinho e trava. Quem paga é a família (planos Pro, Max e Ultra) ou a escola (Enterprise, para todos os alunos, embutido na mensalidade). A escola é o canal: ela fornece o livro e o cronograma, que são o diferencial, e o consentimento do responsável. O responsável acompanha pelo WhatsApp e pelo site. Há também quem precise de ajuste de ritmo: o aluno ou o responsável liga preferências como "um passo por vez", "mais tempo" ou "roteiro visível", sem nenhum diagnóstico guardado.

**O que acontece quando a IA erra?**
Em três camadas:
1. **Na pedagogia (spec 10):** o tutor checa a compreensão o tempo todo, com perguntas e com os erros comuns previstos no plano. O plano nunca inventa página ou capítulo do livro; quando não acha, escreve "não encontrado".
2. **Na infraestrutura:** cada chamada tem até 3 tentativas com troca de provedor (Claude → OpenAI → modelo local). Se o plano não puder ser gerado, o tutor entra com um plano mínimo (tema, objetivos e roteiro). Se o Meet barrar o bot, a aula segue na sala própria.
3. **Na proteção:** se o aluno mostrar sinal de sofrimento, o tutor acolhe, indica o CVV (188) e chama `alertar_responsavel`. Isso grava um evento real no banco, e o aviso ao responsável e à escola leva só a categoria e o horário, sem o conteúdo da conversa. O responsável vê todas as aulas e pode revogar o consentimento a qualquer momento.

**Quanto custa rodar?**
Estimativa para uma aula de 20 min, a partir dos preços públicos de 28/11/2026. Não foi medido em produção.

| Peça | Preço público | Aula de 20 min |
| --- | --- | --- |
| Recall.ai (bot no Meet) | US$ 0,50/hora | ~US$ 0,17 |
| ElevenLabs Flash v2.5 (voz do tutor) | US$ 0,04 por 1.000 caracteres (~1 min de fala) | ~10 min de fala ≈ US$ 0,40 |
| OpenAI `gpt-realtime-2.1` em modo texto (ouve o aluno) | áudio de entrada US$ 32/M tokens (~600 tokens/min); contexto em cache US$ 0,40/M | ~US$ 0,20 a 0,40 |
| Claude `claude-opus-5-5` (preparador + pós-aula) | US$ 4 / 20 por M tokens (entrada / saída) | ~US$ 0,50 |
| Supabase, Vercel, LiveKit | plano gratuito na demo | 0 |
| **Total** | | **~US$ 1,30 a 1,50 por aula** |

Fala curta: "Pouco mais de um dólar por aula de 20 minutos, e a maior parte é a voz. Em escala, dá para baixar trocando por modelos menores: o `gpt-realtime-2.1-mini` custa um terço."

---

## Checklist do palco

Até **16h15**, com o cronômetro do ensaio:

- [ ] **Demo aberta em abas próprias, com dados carregados**, numa janela só, nesta ordem:
  - [ ] Aba 1: `https://tutor-digital-hackia.vercel.app/aulas/90000000-0000-4000-8000-000000000001`, logada como **Ana Lima**, chat visível. Testar "o que é crossing-over?" uma vez antes e conferir se cita 1:36.
  - [ ] Aba 2: Google Meet da aula ao vivo. Marcar a aula pelo site com folga (o preparador leva de 1 a 1,5 min), **admitir o tutor antes de subir** e conferir o áudio e o quadro na tela dele.
  - [ ] Aba 3: WhatsApp Web do chip reserva com a revisão e o resumo do responsável, ou o print, se o chip não estiver validado.
  - [ ] Aba 4: **vídeo da demo (T09)**, pausado no início da cena da chamada.
  - [ ] Aba 5: sala própria `/aulas/<id>/sala` da aula ao vivo.
- [ ] Ninguém abre `/quadro/<aula>` ou `/tutor/<aula>` da aula ao vivo no notebook da demo: o LiveKit derruba o bot (identidade duplicada). No projetor, só o Meet ou a sala própria.
- [ ] Notebook na tomada, notificações desligadas, zoom do navegador em 125%.
- [ ] Internet testada no palco, com hotspot do celular como reserva.
- [ ] Áudio do notebook saindo pelo som da sala. Testar a voz do tutor com o microfone do Bruno.
- [ ] **Quem fala:** Bruno. **Quem clica:** [definir no ensaio].
- [ ] Ensaio cronometrado: 3:00 no total, com a demo em até 1:30. [PENDENTE: tempo real do ensaio]
- [ ] Repositório público e README com os 3 comandos conferidos (os jurados rodam).
