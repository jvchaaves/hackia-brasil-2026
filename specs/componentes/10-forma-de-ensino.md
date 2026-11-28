# 10 · Forma de ensino (o método do tutor)

**Papel:** definir como o tutor ensina. É o segundo diferencial do produto, junto com a chamada: o tutor dá aula de qualquer matéria, do 6º ano do fundamental ao 3º ano do médio, e se adapta ao jeito que cada aluno aprende.

**Escopo de conteúdo:** todas as matérias da escola nesse intervalo. O assunto é o que o aluno pedir ou o que a grade da escola indicar. Meiose (Biologia, 1º ano do médio) é só o exemplo usado nas specs e na demo.

## O método, igual para toda aula: tutoria guiada

O tutor explica pouco, mostra um exemplo, faz o aluno praticar com ajuda que diminui e só avança quando ele acerta. Cada aula segue seis passos. O preparador (spec 03) monta o plano nesse formato e o agente de voz (spec 04) conduz.

1. **Ponte com recuperação:** liga a aula ao que a turma viu na escola e pede que o aluno conte o que lembra ("ontem sua turma viu meiose no capítulo 4. O que ficou disso para você?"), em vez de o tutor recontar.
2. **Sondagem:** uma ou duas perguntas sobre o pré-requisito do tema. O tutor ajusta o nível a partir da resposta.
3. **Explicação em blocos:** uma ideia por bloco, com desenho no quadro antes da frase que ele acompanha.
4. **Checagem:** ao fim de cada bloco, uma pergunta que o aluno responde com as próprias palavras. O tutor não entrega a resposta antes de o aluno tentar.
5. **Prática com ajuda que diminui:** "eu faço, fazemos juntos, você faz": um exemplo resolvido pelo tutor, um resolvido junto e um que o aluno resolve sozinho, falando o raciocínio.
6. **Fecho:** o aluno resume o que aprendeu sem olhar o quadro; o tutor completa e diz o que vem na próxima aula.

**Escada de dicas:** quando o aluno trava ou erra, o tutor sobe um degrau por vez: (1) uma pista, (2) uma pergunta que estreita o caminho, (3) parte do raciocínio. A resposta só vem depois dos três. Dois erros seguidos no mesmo ponto: o tutor volta um passo e explica de outro jeito.

**Quando o aluno erra:** o tutor não diz só "errado". Ele pergunta como o aluno chegou ali e acha o ponto do engano.

**Evidência por checagem:** cada checagem é registrada como certa, parcial ou errada, com quantas dicas foram usadas (`registrar_duvida`, spec 04). Isso alimenta o "Meu progresso" e o resumo do responsável.

**Revisão espaçada:** dois dias depois da aula, o tutor manda duas perguntas de revisão pelo WhatsApp (spec 02), além dos exercícios do pós-aula.

**Modos:** o padrão é o **guiado** (explica curto e depois pergunta). O socrático, em que o tutor pergunta antes de explicar, fica para quem já tem base no tema; o explicativo, para quem pede.

**Base (conferida em 28/11):** Rosenshine, "Principles of Instruction" (2012): revisão no início, passos pequenos com prática, muitas perguntas, modelos, prática guiada, taxa de acerto alta. VanLehn (2011): tutoria passo a passo com efeito próximo ao da tutoria humana individual (0,76 e 0,79). Bastani et al. (PNAS, 2025): IA que entrega respostas piora a prova sem a ferramenta; tutor que dá dicas evita esse prejuízo. Kestin et al. (Scientific Reports, 2025): tutor de IA estruturado superou aula ativa presencial em física no ensino superior. Nenhum desses estudos mediu este produto: no pitch, dizer "método baseado em evidência", sem prometer os números.

**Ajuste por série:** o plano traz a série do aluno. Para o 6º ao 9º ano, exemplos concretos do dia a dia, blocos mais curtos e vocabulário simples. Para o ensino médio, mais abstração, ligação com vestibular e ENEM e exercícios no formato dessas provas.

## Preferências de aprendizagem (adaptação para neurodivergentes)

O tutor **não pede diagnóstico nem laudo** e não guarda dado de saúde. Diagnóstico de menor é dado sensível na LGPD (arts. 11 e 14). Em vez disso, qualquer aluno ou responsável pode ligar preferências, e a escola pode sugerir um conjunto para um aluno.

| Preferência | O que muda na aula |
| --- | --- |
| `roteiro_visivel` | O roteiro da aula fica fixo no canto do quadro, com o passo atual marcado |
| `um_passo_por_vez` | Blocos menores; o tutor confirma antes de seguir e nunca dá duas instruções na mesma frase |
| `mais_tempo` | O tutor espera mais pela resposta e não preenche o silêncio |
| `linguagem_literal` | Sem ironia, metáfora ou expressão de duplo sentido; se usar uma comparação, avisa que é comparação |
| `pausas` | Pausa curta a cada bloco, com aviso de quanto falta |
| `menos_estimulo` | Mascote sem animação de comemoração, quadro com menos cor e menos elementos por vez |
| `texto_ampliado` | Fonte maior e mais espaçada no quadro e no site; o tutor lê em voz alta o que escreve |
| `avisar_mudancas` | O tutor avisa antes de mudar de assunto ou de atividade |

Conjuntos prontos, para facilitar a escolha, sem nome de diagnóstico: **Foco** (um passo por vez, pausas, roteiro visível), **Previsível** (roteiro visível, avisar mudanças, linguagem literal, menos estímulo) e **Leitura** (texto ampliado, mais tempo).

As preferências entram no contexto inicial do agente e no plano da aula. O aluno pode mudar durante a aula, por voz ("pode ir mais devagar?"); o tutor ajusta na hora e pergunta se deve guardar para as próximas.

## Base legal e normas

- **Lei 12.764/2012:** política de proteção dos direitos da pessoa com TEA; equipara TEA a deficiência.
- **Lei 13.146/2015 (LBI):** direito a recursos de acessibilidade e a adaptações razoáveis na educação.
- **Lei 14.254/2021:** escolas públicas e privadas devem garantir acompanhamento a alunos com dislexia, TDAH ou outro transtorno de aprendizagem.
- **ABNT NBR 17225:2025:** acessibilidade em conteúdo e aplicações web, baseada na WCAG 2.2. O site segue essa norma.
- **LGPD, arts. 11 e 14, e ECA Digital:** já tratados na spec 08.

O tutor não substitui atendimento especializado nem o acompanhante previsto em lei. Ele é um apoio de estudo.

## Pronto quando

- O plano da aula sai nos seis passos, para qualquer matéria e série do intervalo.
- Com `um_passo_por_vez` e `mais_tempo` ligados, dá para ver e ouvir a diferença na mesma aula: blocos menores, confirmação antes de seguir e espera maior.
- Com `roteiro_visivel`, o roteiro aparece no quadro e acompanha o passo atual.
- Em nenhuma tela ou tabela existe campo de diagnóstico.
