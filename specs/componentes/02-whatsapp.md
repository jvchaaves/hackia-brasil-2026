# 02 · WhatsApp (facilitador)

**Papel:** o atalho do aluno. Pelo WhatsApp ele marca aula, recebe o link e os avisos e recebe o resumo depois. O WhatsApp não é onde a aula acontece.

## Peça

Worker Node com **whatsapp-web.js**, logado por QR code num chip reserva. Ele fica atrás de uma interface `CanalMensagem` (`enviar`, `aoReceber`), para trocar depois pela API oficial ou pelo Telegram.

## Conversa de triagem

Um agente (Claude `claude-opus-5-5`, esforço baixo) com ferramentas que chamam o núcleo (spec 01):

| Ferramenta | Usa |
| --- | --- |
| `identificar_aluno(telefone)` | busca o aluno pelo número |
| `listar_disciplinas()` | — |
| `contexto_recente(disciplina)` | cronograma da turma |
| `horarios_livres(data)` | — |
| `agendar(disciplina, tema, horario, modo)` | cria a aula |
| `cancelar(aula)` / `remarcar(aula, horario)` | — |

**Comportamento esperado:**
1. Ana: "quero reforço de biologia". O tutor responde com o contexto: "sua turma viu meiose ontem (cap. 4). É isso ou outro assunto?"
2. O aluno pode escolher outro assunto ("na verdade travei no capítulo 1").
3. O tutor propõe 2 ou 3 horários, confirma e manda o link do Meet.
4. Uma matéria por aula. Para outra matéria, ele marca outra aula, sem limite.
5. Número desconhecido: o tutor explica que o serviço é para alunos de escolas parceiras e pede o código da escola (na demo, existe um código).

## O tutor puxa a conversa

O tutor não espera o aluno. Com `contexto_da_semana(aluno)` (spec 01), ele oferece revisão:

> "Oi, Ana! Esta semana sua turma viu meiose em biologia e função do 2º grau em matemática. Quer revisar alguma delas? Tenho horário amanhã às 19h."

- **Quando:** no fim do dia de aula da escola (demo: horário configurável) e no domingo à tarde, com o resumo da semana.
- **O que priorizar:** os temas com prova próxima no cronograma, depois os ligados a dúvidas antigas (`pontos_de_atencao`, spec 06).
- **Limite:** no máximo uma mensagem por dia sem resposta. Se o aluno ignorar três seguidas, o tutor espaça para uma por semana.
- **Aluno mais novo:** se a idade estiver abaixo do limite definido pela escola, a mensagem vai para o responsável, e não para a criança (ver spec 08).

## Mensagens que o sistema envia sozinho (eventos)

| Evento | Mensagem |
| --- | --- |
| `aula.agendada` | confirmação com dia, hora, tema e link do Meet |
| 10 min antes | lembrete com o link |
| `aula.entregue` | "sua aula está no site": tópicos em 3 linhas + link |
| `aula.falhou` | desculpa + oferta de remarcar |
| `aula.ausente` | "te esperei 15 min, quer remarcar?" (ao aluno e ao responsável) |

## Pronto quando

- Uma conversa do zero termina com a aula no banco e o link do Meet no WhatsApp, em até cerca de 6 mensagens do aluno.
- O tutor cita o que a turma viu, puxado do cronograma, sem o aluno contar.
- Os avisos de evento chegam sem ação manual.
