# 08 · Responsável (pai, mãe ou quem cuida)

**Papel:** dar ao responsável a autorização e a visão do que o filho estuda. Para crianças, ele é também quem conversa com o tutor.

## Consentimento (antes da primeira aula)

1. A escola parceira cadastra o aluno e o número do responsável.
2. O tutor manda ao responsável, no WhatsApp, uma mensagem curta: o que é o serviço, o que é gravado e transcrito, quem vê e por quanto tempo. Junto vai um link para aceitar no site.
3. O aceite grava um registro em `consentimentos` (spec 01): quem, quando e o escopo (uso, gravação, transcrição).
4. **Sem consentimento do responsável (menor de 18) e da escola, nenhuma aula é marcada.** O tutor explica isso ao aluno com gentileza.
5. O responsável pode revogar a qualquer momento pelo site ou mandando "cancelar" no WhatsApp. Aulas futuras são canceladas.

## Resumo semanal (domingo, no WhatsApp)

> "Resumo da semana da Ana: 2 aulas (biologia: meiose · matemática: função do 2º grau). Ela entendeu bem as fases da meiose e ainda trava em calcular o delta. Fez 8 de 10 exercícios certos. As aulas estão aqui: <link>."

- O que foi estudado, quantas aulas, o que o aluno já domina e onde trava, além dos exercícios feitos.
- Como o tutor ajudou: os pontos em que o aluno travou e o que destravou.
- **Comportamento na aula:** participou, ficou em silêncio, faltou (`ausente`). O texto é descritivo, sem julgamento.
- Gerado pelo Claude (`claude-opus-5-5`) a partir de `aulas`, `aula_artefatos`, `aula_duvidas` e `exercicios_respostas`.

## Site do responsável

- Entra com o próprio login, que dá acesso só aos filhos ligados a ele.
- Vê a lista de aulas, os tópicos, o resumo e a transcrição de cada uma, e o "Meu progresso" do filho.
- Vê e revoga o consentimento.
- Não conversa com a aula nem faz exercícios, porque essas telas são do aluno.

## Aluno mais novo

- **Criança (menos de 12 anos, definição do ECA usada pela LGPD):** quem conversa com o tutor no WhatsApp e marca as aulas é o **responsável**, e não a criança. As mensagens proativas também vão para ele. O consentimento precisa ser específico e destacado (LGPD, art. 14, §1º).
- A criança entra na chamada e no site normalmente.

## Alertas

`alertar_responsavel` (spec 04) manda na hora, ao responsável e ao contato da escola: o tipo do alerta, o horário e um pedido para conversar com o aluno. O trecho da aula não vai no WhatsApp: fica no site, marcado para revisão.

## Dados e privacidade (ECA Digital e LGPD)

- A idade vem do cadastro da escola parceira, e não do que o aluno declara.
- O padrão é o mais protetivo: sem publicidade, sem compartilhar dados com terceiros além dos provedores necessários (IA, voz, chamada) e sem usar os dados para outro fim que não o estudo do aluno.
- Retenção: as gravações em texto ficam enquanto houver consentimento. A revogação apaga as transcrições e mantém só o histórico de presença.
- O texto de consentimento lista os provedores que tratam a voz e o texto do aluno (OpenAI, ElevenLabs, Recall, LiveKit, Anthropic e, na redação, o TutorIA) e para quê.
- Antes de produção: validação com advogado.

## Pronto quando

- Uma aula não pode ser marcada sem consentimento, e pode depois do aceite.
- O resumo de domingo chega ao responsável com dados reais das aulas da semana.
- O responsável vê as aulas do filho e não vê as de outro aluno.
