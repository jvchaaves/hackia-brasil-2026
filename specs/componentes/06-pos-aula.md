# 06 · Pós-aula

**Papel:** transformar a chamada em material de estudo. Escuta `aula.concluida`, gera os artefatos e move a aula para `entregue`.

## Entradas

Transcrição completa, plano da aula, elementos desenhados no quadro e dúvidas registradas.

## Artefatos (em `aula_artefatos`)

| Artefato | Conteúdo |
| --- | --- |
| `topicos` | 3–6 tópicos principais, cada um com o instante da aula em que apareceu |
| `resumo` | uma página, na linguagem do aluno, ligada ao capítulo do livro |
| `exercicios` | 5 questões (múltipla escolha e abertas), com gabarito e explicação, focadas nas dúvidas registradas |
| `slides` | 5–8 slides montados com os desenhos do quadro mais o resumo (formato livre: HTML ou PDF) |
| `pontos_de_atencao` | o que o aluno ainda não dominou, para a próxima aula (alimenta o preparador) |

**Modelo:** Claude `claude-opus-5-5`, com saída estruturada.

## Depois de gerar

- Move a aula para `entregue`, o que dispara o aviso no WhatsApp (spec 02).
- Falha: 3 tentativas. Depois, a aula fica `concluida` com a transcrição disponível no site, e os artefatos aparecem como "em preparo".

## Pronto quando

- Em até cerca de 2 minutos depois do fim da aula, os cinco artefatos estão no site.
- Os exercícios cobrem pelo menos uma dúvida registrada na chamada.
