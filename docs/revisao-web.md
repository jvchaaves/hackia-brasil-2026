# Revisão adversária do `web/` (T22)

> Bruno/Claude · 28/11 · só leitura. Base: HEAD `ae3279c` (já inclui o N01) e a árvore de trabalho desse momento.
> A T21 (modo demo) e a T23 (UI) estavam **sem commit e em edição** durante a revisão. Os achados que dependem delas estão marcados com *(T21 WIP)*.
> Legenda: 🔴 quebra a demo · 🟡 bug real · 🔵 melhoria.

## Já corrigido no N01 (encontrei, mas o HEAD resolveu)
- `/api/agendar` inseria `estado='agendada'`, mas o trigger exige `solicitada`. Isso dava 500 em todo agendamento. Agora usa `reservar_aula` + Calendar via `src/nucleo/agendamento.ts`.
- `transicionarProvisorio` publicava `aula.<novo>` à mão e o trigger publicava de novo, gerando eventos duplicados. Agora usa a RPC `transicionar(aula_id, novo, anterior, novo_plano)`.
- `datetime-local` sem fuso era lido no fuso do servidor (UTC na Vercel). Agora `horarioComoInstante` aplica `-03:00`.

## 🔴 Quebra a demo

1. **Ninguém dispara os workers.** `web/app/api/workers/preparador/route.ts:8` e `web/app/api/workers/pos-aula/route.ts:8` existem, mas não há cron (`vercel.json` não existe), nenhum chamador no `web/` ou no `agente/`, nem gatilho no banco. Na prática a aula fica em `agendada` sem plano, e o agente de voz entra sem roteiro. A aula também fica `concluida` sem material: "Material em preparo" para sempre.
   *Correção:* chamar `processarFilaPreparador()` em fire-and-forget logo após o `agendar()` (e o pós-aula onde a aula vira `concluida`), mais um `vercel.json` com cron de 1 min como rede de segurança.

2. **Marcar aula depende do Google Calendar.** `web/src/nucleo/calendario.ts:43`: sem `GOOGLE_CALENDAR_CLIENT_ID/SECRET/REFRESH_TOKEN`, `agendar()` lança `calendario` sem retry, a reserva vira `falhou` e a tela mostra "inserir". A migration também exige `link` para ir a `agendada` (`20261128125300_nucleo.sql`, `link_aula_obrigatorio`). Sem essas três chaves no `.env` da demo e da Vercel, não dá para marcar aula.
   *Correção:* confirmar as chaves no `~/.hackathon.env` agora; se faltarem, usar uma `SalaDeAula` simulada (link fixo do Meet da demo) escolhida por variável de ambiente.

3. **O seed não tem nenhuma aula.** `supabase/seed.sql` não insere nada em `aulas`, `aula_transcricao`, `aula_artefatos`, `aula_duvidas` nem `exercicios_respostas`. Com o banco real, Minhas aulas, a tela da aula, a conversa, os exercícios e o progresso ficam vazios até uma aula real acontecer. O dataset local da T21 (`AULA_MEIOSE`) só vale **sem** banco.
   *Correção:* pôr no `seed.sql` a mesma aula `entregue` de meiose da T21 (com `plano`, falas, 5 artefatos e dúvidas), inserindo já em `entregue` com `session_replication_role = replica` para pular o trigger.

4. **Modo demo cobre as telas, mas não as rotas de IA** *(T21 WIP)*. `web/app/api/aulas/[id]/conversa/route.ts:78` e `web/app/api/aulas/[id]/exercicios/route.ts:102` leem direto do `supabaseServer()`. Sem banco, a tela da aula de meiose aparece (via `demo.*`), mas o chat responde "Ainda não tenho essa aula" e o exercício responde 404 `sem_exercicios`. Justamente a parte em que a IA é o centro.
   *Correção:* nas duas rotas, `if (demoSemBanco())` carregar aula, transcrição, plano, dúvidas e artefatos de `@/src/lib/demo`.

5. **A árvore de trabalho não compila agora** *(T21 WIP)*. `web/src/lib/demo/index.ts:7` importa `ARTEFATOS` de `./dados`, que não exporta isso. Todas as páginas dão 500 no `next dev` (porta 3000). O `tsc` e o build passaram minutos antes, então é uma edição pela metade.
   *Correção:* terminar a T21 e rodar `npx tsc --noEmit && npm run build` antes do commit.

## 🟡 Bugs reais

6. **Conversa e exercícios respondem sem sessão** (vazamento entre alunos). `conversa/route.ts:138-139` e `exercicios/route.ts:89-96` só barram quando **há** um aluno e ele é diferente do dono. Sem cookie, qualquer um com o id da aula lê a transcrição pelo chat (e gasta IA). O `?aluno_id=` (linhas 63 e 59) ainda permite se passar por qualquer aluno.
   *Correção:* exigir `alunoIdAtual()` (401 sem ele), tirar o fallback `?aluno_id=` e exigir `aula.aluno_id === aluno`.

7. **Redação mostra e grava como outro aluno.** `web/app/redacao/page.tsx:34` aceita `?aluno=<id>` e lista as redações daquele aluno. `src/redacao/supabase.ts:17` aceita `aluno_id` no body de `/api/redacao/correcao`. Sem cookie, cai no "primeiro aluno do banco" (`:12`, `:28`), então redações anônimas vão para a Ana. A página não chama `exigirAlunoId()`.
   *Correção:* usar só o cookie (`exigirAlunoId()` na página, 401 na rota) e remover o parâmetro explícito e o fallback do primeiro aluno.

8. **Histórico de redações filtrado no código depois de `limit(50)` sem ordenação.** `src/redacao/supabase.ts:103`: com mais de 50 linhas no total, as redações do aluno podem sumir. A migration já tem `aluno_id` e `criado_em`, e o índice `redacoes_por_aluno` existe.
   *Correção:* `.eq("aluno_id", alunoId).order("criado_em", { ascending: false }).limit(20)` e remover as tentativas com `aluno` e `created_at`.

9. **Pós-aula consome o evento mesmo quando não gerou nada.** `src/ia/pos-aula.ts:161` e `:166-171` devolvem `falhou_ia`. `src/ia/workers.ts:151` marca `processado_em` sempre que `tratar` não lança. Se a transcrição chegar depois do `aula.concluida`, ou se a IA cair uma vez, a aula fica `concluida` para sempre e ninguém tenta de novo.
   *Correção:* para `falhou_ia`, não marcar `processado_em` (ou criar um `aula.concluida` novo com atraso), com limite de tentativas em `eventos.dados`.

10. **Evento venenoso fica pendente para sempre.** `src/ia/workers.ts:155-158`: se `tratar` lança por erro permanente (ex.: `plano_obrigatorio`, FK), o evento nunca é marcado e é reprocessado a cada chamada, com nova geração de IA.
    *Correção:* contar tentativas em `eventos.dados.tentativas` e marcar `processado_em` com `dados.erro` depois de 3.

11. **Workers sem autenticação.** As rotas `workers/*/route.ts:8` são `POST` abertos: qualquer um na URL pública dispara geração de IA (custo) e corrida com o cron.
    *Correção:* exigir o header `authorization: Bearer $CRON_SECRET` (o padrão do Vercel Cron).

## 🔵 Melhorias

12. **Preparador consulta uma tabela que não existe.** `src/ia/preparador.ts:112` lê `bncc_habilidades`, ausente nas migrations: uma ida ao banco perdida e um aviso no log a cada aula.
    *Correção:* remover, ou registrar a tabela na D14 se for entrar.

13. **Plano mínimo com `roteiro: []`.** `src/ia/preparador.ts` (`planoMinimo`): quando a IA cai, o agente recebe um plano sem nenhum bloco.
    *Correção:* gerar 4 blocos genéricos dos passos da spec 10 a partir do tema, para o agente nunca ficar sem roteiro.

14. **Id de aula inválido vira "erro de banco".** `/aulas/nao-uuid` e `exercicios` com id inválido: o Postgres devolve `22P02` e `src/components/aula/dados.ts:48` transforma isso em `falha`. A tela mostra "Não foi possível carregar a aula" e a rota responde 500 `banco`, em vez de 404.
    *Correção:* tratar o código `22P02` como `ok(null)`.

15. **Exercícios gravam uma linha por tentativa.** `exercicios/route.ts:183` faz `insert` a cada clique, e `app/progresso/page.tsx:103` conta todas: errar 3 vezes e acertar na 4ª conta 3 erros.
    *Correção:* no progresso, considerar só a última resposta por `(aula_id, questao)`, ou fazer upsert.

16. **Transcrição de voz sem sessão.** `app/api/transcricao/route.ts:30` aceita qualquer áudio (até 25 MB) sem cookie: custo aberto da OpenAI.
    *Correção:* exigir `alunoIdAtual()`.

17. **Código de servidor no bundle do cliente.** `app/redacao/treinar-redacao.tsx:15` (`"use client"`) importa `@/src/redacao`, cujo `index.ts` puxa `tutoria.ts` e `simulada.ts`. Não vaza chave (o `process.env` fica `undefined` no navegador), mas leva o corretor inteiro para o bundle.
    *Correção:* importar só de `@/src/redacao/tipos`.

18. **Modo cru na tela da aula.** `app/aulas/[id]/page.tsx` mostra "modo socratico", sem acento.
    *Correção:* mapear para "socrático" ou "explicativo".

19. **Falta a tela "Sala própria".** A spec 07 pede `/aula/<id>/sala`: hoje dá 404, e o T19 está bloqueado. Sem ela não há plano B quando o Meet falha.
    *Correção:* manter o T19 no radar. Se não sair até as 15h, tirar o plano B do pitch.

## Contratos: colunas lidas × migration (um por um)
Todas batem com `20261128125300_nucleo.sql` e a migration de remarcação:
- `alunos(id, nome, email, turma_id, preferencias)`
- `disciplinas(id, nome)`
- `turmas(serie, escola_id)`
- `livros(disciplina_id, escola_id)`
- `cronograma_itens(id, turma_id, disciplina_id, data, topico)`
- `aulas(id, aluno_id, disciplina_id, tema, horario, estado, link, modo, sala, origem, plano)`
- `aula_transcricao(quem, texto, instante_ms)`
- `aula_artefatos(aula_id, tipo, conteudo)`, com os 5 tipos do check
- `aula_duvidas(aula_id, topico, nota)`
- `exercicios_respostas(aula_id, aluno_id, questao, resposta, correta, feedback)`: a FK composta `(aula_id, aluno_id)` bate com a checagem da rota
- `redacoes(aluno_id, tema, texto, correcao, criado_em)`
- `quadro_eventos(seq, payload)`
- `eventos(tipo, aula_id, dados, processado_em)`

Divergências: só `bncc_habilidades` (item 12) e os nomes alternativos `aluno` e `created_at` na redação (item 8, inofensivos).

## Máquina de estados
- Insert só em `solicitada`, via `reservar_aula`. `solicitada→agendada` com `link`, `agendada→preparada` com `plano` objeto, `concluida→entregue`: todas pela RPC com `anterior`, então não há transição inválida nem corrida. ✅
- Os eventos são publicados só pelo trigger, de forma atômica. ✅ Os workers marcam `processado_em`. ✅ As ressalvas estão nos itens 9 e 10.
- `preparada` sem plano: impossível. O trigger barra (`plano_obrigatorio`), e o plano mínimo é sempre um objeto. ✅
