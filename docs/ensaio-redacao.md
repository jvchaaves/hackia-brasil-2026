# Ensaio de integração: redação revisada no Meet (V19)

Ensaio **local e reproduzível**, com conteúdo fictício e sem nenhum serviço real: sem chave, sem `.env`, sem Recall, sem LiveKit Cloud, sem TutorIA de verdade, sem custo. Cobre o caminho que a demo usa: aula cadastrada + cookie do aluno → `POST /api/aulas/<id>/redacao {tema,texto}` → correção → persistência → aviso à sala → leitura interna do agente → pós-aula (página de envio e caderno).

Arquivos (todos em `web/tests/e2e-redacao/`, nenhum casa com `tests/**/*.test.mjs`, então `node --test` não os roda sozinho):

| Arquivo | Para quê |
| --- | --- |
| `ensaio.mjs` | Orquestrador. Sobe os serviços falsos e o Next, roda o cenário, imprime PASS/FAIL e sai com código. |
| `stubs.mjs` | Banco falso (PostgREST em memória), TutorIA falso (modos `ok`, `erro`, `lento`) e LiveKit falso (Twirp). |
| `fixtures.mjs` | Dados fictícios: Ana e Caio, quatro aulas, a redação sobre leitura entre jovens, o grifo literal. |
| `verificar-stubs.mjs` | Prova que os stubs falam o dialeto do `supabase-js` do projeto (rodar antes, leva 1 s). |

## Como rodar

Da pasta `web/` (a worktree precisa ter `node_modules`, mesmo que por symlink):

```sh
node tests/e2e-redacao/verificar-stubs.mjs   # 1 s, só os stubs
node tests/e2e-redacao/ensaio.mjs            # ~1 min; a primeira visita a cada rota compila no modo dev
```

Códigos de saída do `ensaio.mjs`: `0` tudo certo · `1` alguma falha · `2` só bloqueios (rota do V19 ainda inexistente). O log do `next dev` fica em `$TMPDIR/ensaio-redacao-next-<pid>.log`; a porta pode ser fixada com `ENSAIO_PORTA=3999`.

Como o ensaio isola o ambiente:

- O `next dev --webpack` roda numa **cópia temporária** de `web/` (sem `node_modules`, `.next`, `tests` e qualquer `.env*`), com o `node_modules` por symlink. Motivos: o Next trava um `next dev` por pasta (`web/.next/dev/lock`), então não briga com o servidor de quem está trabalhando na worktree; e nenhum `.env` real chega ao processo. Cada execução vê o código do momento e apaga a cópia no fim.
- `--webpack` porque o `node_modules` é symlink para fora da raiz do projeto, o que o Turbopack recusa.
- O processo do Next recebe um ambiente **mínimo e explícito** (`PATH`, `HOME`, `TMPDIR` e as variáveis dos stubs). Não herda o ambiente do shell. `AI_PROVIDER=ollama` aponta para uma porta fechada, então qualquer chamada de IA de texto falha na hora em vez de gastar.
- Nada é instalado.

## O que o ensaio cobre

0. **Linha de base** (`POST /api/redacao/correcao`, rota antiga T18/T25): prova que cookie, TutorIA falso e banco falso funcionam.
1. **Pré-voo:** as três rotas do V19 existem (senão o ensaio marca `BLOQUEADO`, não `FAIL`).
2. **Recusas do POST**, sempre sem chamar o TutorIA e sem persistir: sem cookie 401, aluno errado 403, aula inexistente e id não-UUID 404, aula `entregue` 409, `aluno_id` forjado no corpo ignorado, corpo inválido 400 (sem tema, tema em branco, sem texto, texto em branco, JSON quebrado).
3. **Caminho feliz:** `201 {id, entregue, fonte:"tutoria"}`; o TutorIA recebe `{essay_theme, essay_text}` com os parágrafos (`\n\n`) intactos; evento privado `aula.redacao_corrigida` `{id,tema,texto,correcao}` e linha em `redacoes` com o mesmo id e o dono certo; `SendData` na sala `aula_<id>`, tópico `redacao`, payload só `{id}` (sem texto, tema nem nota).
4. **GET interno** `/api/chamada/redacao`: com `x-chamada-chave` devolve `{id,tema,texto,correcao}`; sem chave 401, chave errada 401, cookie do aluno sem chave 401; **recusa cruzada** (id da Ana com a aula do Caio 404; redação do Caio pedida com a aula da Ana 404 sem vazar o texto dele; controle: pela aula certa abre); sem `aula_id` 400; `id` malformado 400/404; **sem `id`** devolve a redação mais recente da aula pedida (nunca a de outra aula) e 404 se a aula não tem nenhuma.
5. **Falhas que a demo aguenta:** dois envios simultâneos (um 201, um 409, TutorIA chamado 1 vez); TutorIA lento (2 s, segue `tutoria`); TutorIA fora (500 → 3 tentativas → `simulada_fallback`, persistida com essa fonte, e o GET interno devolve a fonte); LiveKit fora (`entregue:false`, a correção fica salva); limite de 5 correções por aula por hora (6º dá 429 sem chamar o TutorIA); `POST /api/chamada/redacao` (link no chat) recusa sem chave, recusa com Recall simulado (503) e `aula_id` ruim (400).
6. **Pós-aula:** `/aulas/<id>/redacao` mostra o formulário (`textarea`) à dona e não mostra a Caio nem a anônimo. Depois a aula vira `entregue` e o ensaio confere o **caderno** com os eventos que o envio real gravou: seção da redação, `<mark>` só em trecho literal e único, competência, tentativas do aluno em ordem sem sobrescrever o original, nenhuma nota na página, correção simulada rotulada sem comentário de competência, marcas inválidas (trecho inventado, repetido, `redacao_id` de outro aluno, ambíguo, `texto` divergente) sem nenhum grifo, e Caio/anônimo sem acesso.

## Resultado da última execução (27 PASS · 1 FAIL · 5 PULADO)

```
==== resumo: 27 PASS · 1 FAIL · 0 BLOQUEADO · 5 PULADO ====
FAIL  caderno: redação enviada na chamada aparece com o texto original completo, em parágrafos, ainda sem grifo
      o caderno deveria ter a seção da redação revisada na aula (data-redacoes)
SKIP  (5 passos do caderno dependem da seção acima: grifo, nota, tentativas, marcas inválidas, simulada)
```

Tudo de 0 a 5 e o acesso do pós-aula passam. O que falta está num único ponto, descrito a seguir.

## Achado (bug, não corrigido: fora dos arquivos reservados)

**O caderno privado não mostra a redação revisada.**

- Entrada: aula da Ana `entregue`, com a redação enviada na chamada gravada em `eventos` (`aula.redacao_corrigida`) e um pedido de grifo em `quadro_eventos` (`desenhar` → `texto` com `{redacao_id, paragrafo, texto, grifo, competencia:"3", revisao}`). `GET /aulas/<id>/caderno` com o cookie da Ana.
- Esperado: seção "Redação revisada na aula" (`data-redacoes`) com o texto original em parágrafos, o trecho em `<mark>`, "Competência 3 · …" e "Tentativa 1: …".
- Obtido: a página abre (200, título e folhas do quadro), mas o texto "Texto original do aluno" da seção não existe no HTML.
- Onde: `web/app/aulas/[id]/caderno/page.tsx` não importa nem renderiza `RedacoesDoCaderno` (de `web/app/aulas/[id]/caderno/redacoes.tsx`, que já existe e lê `eventos` com posse e estado conferidos). Dono: V19/V18.
- Efeito colateral: enquanto isso não estiver ligado, os 5 passos seguintes do caderno ficam `PULADO` (de propósito: passar "nenhum grifo" numa página sem seção seria passar vazio). Eles já estão escritos e rodam sozinhos quando a seção aparecer.

Observação relacionada, **não testada aqui**: `web/src/quadro/Quadro.tsx` ainda não usa `TrechoRedacao` (o grifo ao vivo no quadro do Meet). Hoje um elemento `texto` com `grifo` passa na validação de `estado.ts`, mas o quadro o desenha como um texto comum. O ensaio é só de servidor/HTML; o grifo ao vivo precisa de um teste de navegador.

## Contrato observado (para o gerente conferir)

- `POST /api/aulas/<id>/redacao` responde **201** (não 200), corpo `{id, entregue, fonte}`; erros são `{erro:"<código>"}`: `sem_sessao` 401, `outro_aluno` 403, `aula_nao_encontrada` 404, `aula_fora_da_chamada` 409 (só `aguardando_aluno`, `em_andamento`, `interrompida`), `correcao_em_andamento` 409, `limite_de_correcoes` 429, `redacao_requer_banco` 503. `docs/plano-caderno.md` não diz o status de sucesso.
- O POST grava **duas** coisas: linha em `redacoes` e o evento `aula.redacao_corrigida`; o `id` devolvido é o de `redacoes` e é o mesmo `dados.id` do evento.
- `GET /api/chamada/redacao`: `id` é **opcional** (sem ele, a redação mais recente da `aula_id`); `aula_id` é obrigatório. Isso mudou durante o ensaio (antes `id` era obrigatório) e o ensaio acompanha o código atual.
- Rotas internas `/api/chamada/redacao` exigem `CHAMADA_CHAVE` também em desenvolvimento (sem a variável: 503). Diferente de `entrar/sair/status`, que abrem em dev com a presença simulada.

## O que o ensaio não prova

- **Chat do Meet pelo Recall:** `RECALL_BASE` é fixo em `https://us-west-2.recall.ai/api/v1`, então o sucesso de `POST /api/chamada/redacao` não dá para ensaiar sem o Recall real. Só as recusas locais são testadas.
- **LiveKit real:** o stub guarda o `SendData`, mas não prova que o agente Python o recebe na sala nem que fala com a aluna.
- **Agente de voz** (`agente/redacao_aula.py`): fora do escopo deste ensaio; é Python e tem os próprios testes.
- **TutorIA real e seu tempo:** o timeout de 120 s do adaptador não é exercitado (o "lento" é de 2 s). A forma real da resposta do TutorIA continua sendo a suposição do adaptador.
- **Envio por foto/PDF** (`/api/aulas/<id>/redacao/extrair`): não coberto.
- **Navegador:** nada de hidratação, animação do grifo, impressão para PDF ou "primeira fala útil".
- O banco falso imita o PostgREST no que o código usa hoje (filtros, `->>`, `count` com `HEAD`, `range`, `22P02`). Não imita RLS, triggers (`validar_estado_aula`) nem chaves estrangeiras: bug que dependa disso passa despercebido.
