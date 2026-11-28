# 01 · Núcleo de domínio e agendamento

**Papel:** ser a única fonte da verdade. Site, WhatsApp e agentes leem e escrevem aqui, e não guardam estado próprio.

## Entidades (Supabase/Postgres)

| Entidade | Campos principais |
| --- | --- |
| `escolas` | nome, cidade (demo: 1 escola fictícia) |
| `turmas` | escola, série (ex.: 2º EM), turno |
| `alunos` | nome, data de nascimento, telefone WhatsApp, e-mail (convite do Meet), turma |
| `responsaveis` | nome, telefone WhatsApp, e-mail, alunos ligados |
| `consentimentos` | aluno, quem autorizou (responsável ou escola), escopo (uso, gravação, transcrição), data, válido até |
| `disciplinas` | nome (ciências/biologia, matemática, português, filosofia, sociologia…) |
| `livros` | escola, disciplina, título, editora, **sumário** (capítulos e seções em JSON) |
| `cronograma_itens` | turma, disciplina, data, tópico, capítulo/seção do livro, professor |
| `aulas` | aluno, disciplina, tema, horário, **estado**, modo (socrático/explicativo), sala (meet ou sala própria), link, id do evento do Calendar, id do bot do Recall, `plano` (JSON), **`progresso`** (bloco atual do roteiro e último instante), origem (site/whatsapp/tutor) |
| `exercicios_respostas` | aula, aluno, questão, resposta, correta, feedback |
| `aula_transcricao` | aula, falas (quem, texto, instante) |
| `aula_artefatos` | aula, tipo (tópicos/resumo/exercícios/slides), conteúdo |
| `aula_duvidas` | aula, tópico, nota (registradas pelo agente durante a aula) |
| `redacoes` | aluno, tema, texto, correção (resposta do TutorIA) |
| `eventos` | tipo, aula, dados, criado_em, processado_em |

## Máquina de estados da aula

```
solicitada → agendada → preparada → aguardando_aluno → em_andamento ⇄ interrompida
     │           │           │              │                │             │
     └───────────┴───────────┴─► cancelada  └─► ausente      ▼             └─► falhou
                                                         concluida → entregue
```

- `aguardando_aluno`: o tutor está na chamada esperando. Se o aluno não entrar em **15 minutos**, a aula vai para `ausente`, o tutor sai e o aluno e o responsável recebem a oferta de remarcar.
- `interrompida`: a conexão caiu no meio. O orquestrador tenta reconectar (ver spec 04). Ao voltar, a aula retorna a `em_andamento` e o tutor retoma do `progresso` salvo. Sem volta em 10 minutos, vai para `concluida` com o que houve, e o pós-aula marca a aula como incompleta.
- O mapa de transições fica em um só lugar (`TRANSICOES[estado] = [próximos válidos]`). A função `transicionar(aula, novo)` valida e grava, e uma transição inválida lança erro.
- Cada transição publica um evento `aula.<novo_estado>` na tabela `eventos` (Observer). Os consumidores marcam `processado_em`.
- `preparada` só depois de o plano existir. `em_andamento` só quando o bot entrou na chamada.

## Agendamento (usado pelo site e pelo WhatsApp)

Funções do núcleo, iguais para os dois canais:

- `listar_disciplinas()`
- `contexto_recente(aluno, disciplina)`: os itens do cronograma da turma nos últimos 14 dias e nos próximos 7.
- `horarios_livres(aluno, data)`: na demo, qualquer horário de 30 min sem conflito com outra aula do aluno.
- `contexto_da_semana(aluno)`: por matéria, o que a turma viu de segunda até hoje (usado pelo tutor para puxar conversa, spec 02).
- `agendar(aluno, disciplina, tema, horario, modo)`: **recusa se não houver consentimento válido** (responsável, para menor de 18, e escola). Cria a aula `agendada`, cria o evento no Calendar com o Meet e convida o e-mail do aluno.
- `cancelar(aula)`, `remarcar(aula, horario)`.

**Adaptador Google Calendar:** cria o evento com o Meet (`conferenceData`) na conta Google do tutor e devolve o link e o id. Ele fica atrás de uma interface `SalaDeAula` (`criar`, `cancelar`), para que trocar o Meet por outra plataforma não mexa no resto.

## Dados da demo (seed)

Uma escola fictícia, duas turmas, dois a três alunos de teste (um deles é o número e o e-mail do time), livros com sumário e cronograma das últimas duas semanas em biologia, matemática e português.

## Pronto quando

- Uma aula criada pelo site e outra pelo WhatsApp aparecem iguais no banco.
- Transição inválida (ex.: `agendada → concluida`) é recusada com erro.
- O evento do Calendar existe, com link do Meet, e o aluno de teste recebe o convite.
