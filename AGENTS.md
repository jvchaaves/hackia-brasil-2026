# AGENTS.md: Hack IA Brasil 2026

Regras do projeto para **qualquer agente** (Claude Code, Cursor, Codex, Devin) e para qualquer pessoa do time. O Claude Code lê este arquivo via `CLAUDE.md`. O Cursor lê direto e também via `.cursor/rules/`. O Devin lê direto; a equipe dele (gerente em `/gerente` e especialistas) fica em `.devin/` (ver D09).

## Contexto

Hackathon presencial, sábado 28/11/2026, das 8h às 18h, no Medway (João Pessoa). São cerca de 7 horas de construção.
O código começa às **9h20**. A submissão fecha às **16h00**. O pitch é às 16h30: 3 min de apresentação + 2 min de perguntas.
Os jurados **abrem o repositório e rodam o projeto**. A IA precisa ser o centro da solução.

Specs: `specs/` (o que construir). Estado vivo: `docs/` (o que está acontecendo).

## Protocolo de sincronização (obrigatório para todo agente)

Várias pessoas e ferramentas mexem no mesmo repositório ao mesmo tempo. O git é o meio de transporte, e três arquivos são a memória compartilhada:

| Arquivo | Para quê | Quem atualiza |
| --- | --- | --- |
| `docs/STATUS.md` | Estado atual: o que funciona, o que está em andamento, bloqueios | Quem terminar ou travar qualquer tarefa |
| `docs/TASKS.md` | Quadro de tarefas com dono e arquivos reservados | Quem pega, termina ou larga uma tarefa |
| `docs/DECISIONS.md` | Decisões que outros precisam respeitar (stack, contrato de API, nomes) | Quem decidir |

### Ao começar qualquer tarefa
1. `git pull --rebase --autostash`
2. Ler `docs/STATUS.md`, `docs/TASKS.md` e `docs/DECISIONS.md`.
3. Reservar a tarefa em `docs/TASKS.md`: preencher **dono** (pessoa/ferramenta) e **arquivos**, mudar para `em andamento`, commitar e dar push **antes** de codar:
   `git commit -m "tasks: T03 com João/Claude" && git push`
4. Não editar arquivos reservados por outra tarefa em andamento. Se precisar, avise no `STATUS.md` em "Bloqueios" e combine.

### Ao terminar (ou travar)
1. Atualizar `docs/TASKS.md` (feito / bloqueado) e `docs/STATUS.md` (uma linha em "Histórico" + ajustar "Funciona agora").
2. Decisão nova que afeta outros? Registrar em `docs/DECISIONS.md`.
3. Commitar o código e os docs juntos, em commits pequenos, e dar push na hora.

### Regras de convivência
- Commits pequenos e frequentes. Nada de "commit gigante às 15h".
- Mensagens: `feat: …`, `fix: …`, `docs: …`, `tasks: …`. **Sem atribuição a assistente** (sem Co-Authored-By, sem "Generated with").
- Contrato antes de implementação: se duas tarefas se encontram numa interface (rota de API, tipo, schema), a interface vai primeiro para `DECISIONS.md`.
- Conflito no merge: resolver mantendo o que os dois fizeram; nunca `--force`.

## Regras do hackathon (não negociáveis)

- **Nenhuma linha de código do projeto antes das 9h20 de sábado.** Antes disso só specs, pesquisa e configuração. O repositório no GitHub e o primeiro commit nascem no dia.
- Dados fictícios são permitidos; a demo precisa rodar de verdade.
- Todo modelo, API e ferramenta usada (inclusive Claude Code e Cursor) vai declarado no `README.md` e no documento de submissão.
- `.env` nunca vai para o git. As chaves ficam em `~/.hackathon.env`; no dia, rode `cp ~/.hackathon.env .env`. O `.env.example` lista só os nomes.
- O `README.md` precisa permitir que um jurado rode o projeto em até 3 comandos.

## Prioridades de engenharia (ordem)

1. O fluxo da demo funcionando de ponta a ponta, mesmo feio.
2. Resiliência na demo: a IA falhar não pode derrubar a apresentação.
3. Polimento visual só depois das 15h, com as funcionalidades já congeladas.

Padrões que valem a pena aqui (e só esses):
- **Adapter + Strategy no provedor de IA:** uma interface interna (`gerar(...)`), com implementações Claude, OpenAI e Ollama (offline), escolhidas por variável de ambiente. Nenhum SDK de IA fora do adaptador. **Exceção:** o agente de voz ao vivo (`specs/componentes/04-chamada-e-voz.md`) usa os plugins do LiveKit direto; não "corrija" isso (ver `docs/DECISIONS.md`, D00).
- **Retry com backoff e fallback:** no máximo 3 tentativas com backoff exponencial e jitter; se o provedor principal cair, usar o próximo da lista.
- Resto: o mais simples que funcione. Não crie camadas "para o futuro".

## Stack

Ver `docs/DECISIONS.md`. Enquanto não houver decisão, não instale nada novo sem registrar lá.
