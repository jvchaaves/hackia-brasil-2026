# 03 · Preparador da aula

**Papel:** o trabalho de "professor que se prepara". Ele escuta `aula.agendada`, monta o plano da aula e move a aula para `preparada`.

## Entradas

- Aula: disciplina, tema, modo, aluno e turma.
- Cronograma da turma (spec 01): o que veio antes e depois do tema.
- Livro adotado: o sumário e o capítulo e seção do tema.
- Habilidades da BNCC ligadas ao tema.
- Dúvidas registradas em aulas anteriores do mesmo aluno (`aula_duvidas`).

## Busca do material

- **Na demo:** o sumário e os trechos do livro vêm do banco da escola parceira fictícia. A BNCC vem de uma tabela pequena com as habilidades das disciplinas da demo.
- **No produto:** o agente pesquisa sozinho (busca na web, catálogo da editora parceira) quando o livro não está cadastrado. Ele registra a fonte de cada informação no plano.
- O agente nunca inventa número de página ou capítulo. Se não achar, o plano diz "não encontrado".

## Saída: o plano da aula (JSON em `aulas.plano`)

| Campo | Conteúdo |
| --- | --- |
| `objetivos` | 2–3 coisas que o aluno deve saber explicar ao fim |
| `ponte_com_a_escola` | o que a turma viu, quando e em que capítulo |
| `roteiro` | 4–6 blocos: explicação curta, desenho previsto, pergunta de checagem |
| `desenhos_previstos` | por bloco, o que desenhar (ex.: "célula com 4 cromossomos se dividindo") |
| `perguntas_checagem` | perguntas socráticas com a resposta esperada e os erros comuns |
| `glossario` | termos do livro, com a definição usada pela escola |
| `fontes` | de onde veio cada item |
| `duvidas_anteriores` | o que o aluno já travou antes nesse assunto |

**Modelo:** Claude `claude-opus-5-5`, com saída estruturada validada por schema.

## Pronto quando

- Para a aula de meiose da Ana, o plano sai em menos de 2 minutos depois do agendamento e cita o capítulo 4 do livro da escola.
- O roteiro cabe em uma aula de cerca de 20 minutos.
- Falha na geração: 3 tentativas, depois a aula segue com um plano mínimo (tema e objetivos) e um aviso no log, sem bloquear a chamada.
