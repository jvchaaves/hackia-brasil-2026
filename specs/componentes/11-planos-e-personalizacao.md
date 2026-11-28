# 11 · Planos e personalização

**Papel:** definir quem contrata o tutor e o que cada um pode personalizar.

## Planos

| Plano | Quem contrata | O que inclui |
| --- | --- | --- |
| **Pro** | Família ou aluno | Um número de aulas por mês, pós-aula completo, preferências de aprendizagem |
| **Max** | Família ou aluno | Mais aulas, redação com correção, resumo semanal ao responsável |
| **Ultra** | Família ou aluno | Aulas sem limite, tutor que puxa conversa durante a semana, prioridade de horário |
| **Enterprise** | Escola | Todos os alunos da escola, embutido na mensalidade; personalização da escola; painel da coordenação |

Os limites exatos de cada plano são decisão de negócio e ficam em aberto. No sistema, o plano é um campo com limites configuráveis; **não há cobrança integrada nesta versão**.

## Personalização em dois níveis

**Escola (Enterprise):**
- material adotado, grade e calendário de provas (já no seed, spec 01);
- tom e regras do tutor: como tratar o aluno, o que não comentar, método preferido;
- nome e aparência: cores da escola no site e no quadro;
- matérias e séries liberadas.

**Aluno (plano individual ou dentro da escola):**
- preferências de aprendizagem (spec 10);
- modo preferido, socrático ou explicativo, e ritmo;
- voz do tutor: feminina ou masculina (D11);
- interesses, para o tutor usar em exemplos (futebol, música, jogos);
- no plano individual, o aluno ou o responsável informa a escola, a série e o livro, ou envia o material.

**Ordem de precedência:** regras de segurança e da lei > regras da escola > preferências do aluno. A escola não consegue desligar uma preferência de aprendizagem do aluno.

## Dados

- `escolas.personalizacao` (tom, regras, cores, matérias liberadas).
- `alunos.preferencias` (lista de preferências da spec 10, modo, interesses).
- `assinaturas` (quem contrata, plano, limites, vigência).

## Pronto quando

- O tutor da escola fictícia do seed usa o tom e o material dela, e outro perfil de escola muda o comportamento sem mudar código.
- A página de planos mostra os quatro planos.
- As preferências do aluno aparecem no plano da aula e no contexto do agente de voz.
