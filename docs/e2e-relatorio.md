# Relatório E2E (T43): app publicado

- **Alvo:** https://tutor-digital-hackia.vercel.app (banco Supabase e IA reais)
- **Quando:** 28/11/2026, 13:55 às 14:15 (horário local)
- **Como:** Chromium real dirigido pelo protocolo DevTools (desktop 1440×900 e celular 390×844) e `curl` nas APIs. Banco lido pelo REST com a service role.
- **Personas:** Ana Lima só leitura; Caio Souza para o que grava; Prof. Rita no portal do professor.
- **Evidências:** capturas e logs em `/tmp/hackia-e2e/` (`shots/*.png`, `*.log`). É uma pasta temporária: copie o que quiser guardar.
- **Atenção:** a produção está atrás do `main`. Às 14:14 o `/entrar` ainda mostrava "Tutor digital" e o `/marcar` ainda tinha os campos de texto `dia` e `hora`; o repositório já tem "Sápio" (`404e41c`) e o calendário da T45 (`ede4aa5`). Tudo abaixo vale para o que estava no ar.

## 1. Placar

| | Quantidade |
| --- | --- |
| Jornadas testadas | 34 |
| Passaram | 26 (7 com ressalva, ver seção 3) |
| Falharam | 6 |
| Não puderam ser testadas | 2 |

**Não testadas**

1. **Responder exercícios com o Caio:** o Caio não tem nenhuma aula no banco, então não há exercícios para ele.
2. **Marcar aula com o Caio, ver `agendada → preparada`, conferir os 6 blocos e cancelar:** o agendamento do Caio é recusado com `/marcar?erro=consentimento`. Ele é menor e só tem o consentimento da escola; `consentimento_valido` devolve `false` para ele e `true` para a Ana. Não criei consentimento para contornar. Nenhuma aula e nenhum evento no Calendar foram criados.
   - Evidência indireta, só leitura, nas aulas da Ana: as duas últimas foram de `aula.agendada` para `aula.preparada` em 60 s e 69 s (tabela `eventos`), e têm 6 blocos `b1` a `b6`. A terceira foge do contrato (ver riscos).
   - **Cancelamento:** não existe ação de cancelar acessível ao aluno no site. `cancelar()` (`web/src/nucleo/agendamento.ts:172`) só é chamado pela triagem do WhatsApp e pela revogação de consentimento do responsável. Em produção `POST /api/whatsapp` responde 503 `whatsapp_indisponivel`, então hoje só a revogação cancela. A mensagem de erro do `/marcar` manda "Cancele uma em Minhas aulas", mas essa opção não existe na tela.

## 2. Falhas, por impacto na demo de hoje

### F1. Exercício 2 da Meiose aparece com duas alternativas verdes, e "Meiose II" é aceita como certa
- **O que quebra:** na aula de Meiose da Ana, a questão 2 está marcada "Errada", mas "Meiose I" e "Meiose II" aparecem ambas em verde. Nenhuma fica vermelha, ao contrário da questão 3.
- **Reproduzir:** entrar como Ana → `/aulas/90000000-0000-4000-8000-000000000001` → seção Exercícios.
- **Evidência:** `shots/A11-aula-exercicios.png`.
- **Causa:** `web/src/components/aula/artefatos.ts:287`. O teste `alt.includes(g)` considera certa qualquer alternativa que contenha o gabarito, e "meiose ii" contém "meiose i". A rota do servidor usa a mesma função (`web/app/api/aulas/[id]/exercicios/route.ts:126`).
- **Confirmado fora da produção:** uma cópia fiel da função devolve `true` para "Meiose II" (`/tmp/hackia-e2e/gab.mjs`). Não cliquei na alternativa em produção porque gravaria resposta na Ana.
- **Agravante de dados:** a resposta gravada no seed é "Na meiose II", que não é igual a nenhuma alternativa; por isso nada fica vermelho.

### F2. No celular, a página da aula abre rolada até o fim
- **O que quebra:** em 390×844 a aula abre no chat, no fim da página (`scrollY` 5321 de 6415), pulando tópicos, resumo e slides. No desktop fica no topo.
- **Reproduzir:** celular ou emulação 390×844 → entrar como Ana → abrir a aula de Meiose → esperar 3 s.
- **Evidência:** `shots/I40-celular-aula-ao-abrir.png`, `shots/I03-m-aula.png`.
- **Causa:** `web/src/components/conversa/conversa.tsx:75`. O `scrollIntoView` do fim da conversa roda na montagem, e no celular o chat fica no fim da página.

### F3. Erro no "Marcar aula" devolve ao passo 1 e perde matéria e tema
- **O que quebra:** qualquer erro do envio redireciona para `/marcar?erro=...` sem `disciplina` nem `tema`. O aluno refaz os três passos.
- **Reproduzir:** como Caio → `/marcar` → Matemática → tema livre → dia `31/02/2027`, hora `10:00` → Confirmar.
- **Resultados por entrada:**

| Entrada | O que o usuário vê |
| --- | --- |
| `31/02/2027 10:00` | Volta ao passo 1 com "Escolha um horário no futuro." (mensagem errada: a data não existe) |
| `01/01/2020 10:00` | Volta ao passo 1 com "Escolha um horário no futuro." (mensagem certa) |
| `25:00` | Bloqueado pelo navegador (validação do campo), fica no passo 3 |
| `1/1/2027 9:00` | Bloqueado pelo navegador, fica no passo 3 |
| Data válida, Caio | Volta ao passo 1 com "Sem consentimento válido registrado — a aula não pode ser marcada.", sem dizer o que fazer |

- **Evidência:** `shots/C06-marcar-31-02.png`, `shots/C09-marcar-passado.png`, `shots/C11-apos-agendar.png`.
- **Causa:** `web/app/api/agendar/route.ts:69` (redireciona sem os parâmetros). A data inexistente cai no mesmo código `horario` em `web/src/nucleo/agendamento.ts:48`.
- **Observação:** a T45 troca os campos por calendário, mas o redirecionamento continua igual.

### F4. Painel do professor estoura a largura no celular
- **O que quebra:** em 390 px a página fica com 437 px de largura (rolagem horizontal); o cartão "Por aluno" passa da borda.
- **Reproduzir:** celular → Prof. Rita → `/professor/painel?turma=20000000-0000-4000-8000-000000000001`.
- **Evidência:** `shots/I23-m-painel-cheia.png`.
- **Causa provável:** `web/app/professor/painel/page.tsx:256-258` (item de grid sem `min-w-0`; a linha com `truncate` em `:292-297` empurra a largura).

### F5. Sala própria quebrada no celular
- **O que quebra:** em `/aulas/<id>/sala` a 390 px, o cartão "Pronto para começar?" fica cortado à esquerda e o botão "Entrar na sala" começa fora da tela (x de −26 a 103). O quadro vira uma coluna de cerca de 120 px.
- **Evidência:** `shots/I11-m-sala.png`. Em 820 px (`shots/I41-sala-tablet.png`) não estoura.
- **Causa provável:** `web/app/aulas/[id]/sala/sala-aluno.tsx:152` e `:201` (linha flex com a lateral fixa `w-56 shrink-0`).

### F6. Não existe página 404 própria
- **O que quebra:** `/naoexiste`, `/aulas/xyz` e `/aulas/00000000-0000-0000-0000-000000000000` mostram o 404 padrão do Next, em inglês ("This page could not be found."), sem menu nem link de volta.
- **Evidência:** `shots/G01-404.png`, `shots/G02-aula-xyz.png`.
- **Causa:** não há `web/app/not-found.tsx`.
- **Contraste:** `/aulas/xyz/caderno` e `/aulas/xyz/sala` mostram "Aula não encontrada" com o link "Ver minhas aulas".

### Defeitos menores, também reproduzidos
- **Acertos diferentes para o mesmo aluno:** o painel do professor mostra `2/5` para a Ana; a aula mostra "3 de 5 respondidas · 1 certa" e o progresso "1 de 3 certas". O painel conta todas as linhas de `exercicios_respostas`, inclusive as três tentativas da questão 1 (`web/app/professor/painel/dados.ts:275-283`); o progresso usa a última por questão.
- **"Você ensinou" para matéria de outro professor:** com "Todas as disciplinas", a Prof. Rita lê "Você ensinou em 28/11 · Matemática" (`web/app/professor/painel/page.tsx:178`).
- **"Aulas com o tutor" conta aulas que ainda não aconteceram:** "4 aulas com o tutor · última hoje" inclui três aulas apenas preparadas (`web/app/professor/painel/dados.ts:281`).
- **`/aulas/<id>/material` mostra "Entrar" no menu mesmo com a Ana logada** (`web/app/aulas/[id]/material/page.tsx:29`), e abre para aula já entregue se a URL for digitada.
- **`/responsavel/entrar` sem token** diz "Este link expirou ou já foi usado" a quem nunca teve link (`web/app/responsavel/entrar/page.tsx:20`).
- **`/minhas-aulas?agendada=1`** mostra "Aula agendada!" a qualquer um que abra ou recarregue a URL, mesmo sem aula.
- **Corpo não-JSON em `/api/professor/cronograma`** devolve o texto interno do validador ("Invalid input: expected string, received undefined").

## 3. Riscos para a apresentação

**Tutor na chamada**
- **O bot não entra sozinho na aula.** A aula "Gráfico da parábola" da Ana (hoje, 14:00) seguia `preparada`, com `recall_bot_id` nulo, às 14:13. As outras duas preparadas também não têm bot. Nenhum código em `web/` chama `/api/chamada/entrar` nem consome `aula.preparada`, embora `docs/DECISIONS.md:105` preveja o bot agendado. Não testei a entrada do bot. Se a demo depende do tutor no Meet, alguém precisa disparar à mão.
- **O início da Ana ainda anuncia "Próxima aula: Hoje, 14:00 · Preparada · Entrar no Meet"** depois do horário.
- **O plano dessa aula foge do contrato:** 7 blocos (`b1` a `b5`, `b5a`, `b6`), passos repetidos (3, 3, 5, 5) e a frase "o que o Prof. André fez em 30/11/2026", que é data futura.
- **Os três planos preparados vieram de `openai / gpt-5-mini`**, não do Claude. Não sei se é escolha ou fallback.

**Dados da demo**
- **Registros de teste de outras pessoas no cronograma do 2º EM:** "equação 2 grau — tudo de cabo a rabo" (professor "jacialdo"), "teorema de pitágoras" e "Genética — leis de Mendel" (professor "Rita"). Aparecem no painel, nas sugestões do passo 2 do "Marcar aula" da Ana e alimentam o tutor. Não apaguei: não são meus.
- **O caderno da Meiose está vazio** ("Nada foi desenhado no quadro nesta aula"), e "Caderno da aula" é o botão principal da página (`shots/A12-caderno.png`). `quadro_eventos` tem zero linhas.
- **O Caio não consegue marcar aula** (consentimento). Se alguém entrar como Caio na demo, o fluxo falha no último passo.
- **Exercícios da Ana:** a questão 1 tem três respostas gravadas e a 3 foi respondida hoje às 11:09. Estado herdado de testes anteriores.

**Coisas que funcionam mas confundem**
- **Marca misturada em produção:** `/entrar` e a área do responsável dizem "Tutor digital"; o menu diz "sápio".
- **Responsável sem caminho de entrada em produção:** a tela manda pedir "acesso" pelo WhatsApp, mas `/api/whatsapp` responde 503. Um jurado não consegue entrar.
- **A sala própria é órfã:** nenhum link do site leva a `/aulas/<id>/sala`. Na aula já entregue ela mostra "Pronto para começar? · Entrar na sala" e o selo "no Meet agora". Não cliquei em "Entrar na sala".
- **Aula futura mostra "Material em preparo — ele aparece aqui alguns minutos depois da aula"** em quatro seções.
- **O slide 4 (crossing-over) usa o mesmo desenho do slide 2** (par de homólogos, sem troca de pedaços).
- **A conversa cita os instantes em texto** ("Aos 1min36, eu disse: …"), não como links clicáveis.

**Tempos medidos**
| Ação | Tempo |
| --- | --- |
| Conversa, pergunta 1: primeiro texto / fim | 4,6 s / 7,3 s |
| Conversa, pergunta 2: primeiro texto / fim | 2,2 s / 5,6 s |
| Correção de redação (TutorIA real) | 24,7 s |
| Carga das páginas (inclui cerca de 1,3 s de espera do próprio teste) | 1,4 s a 3,7 s |

- **Nota da redação generosa:** 800/1000 para um texto de 116 palavras e 14 linhas.

**Limites e segurança**
- **O limite do registro do professor é por IP** (20 por dia, `web/src/lib/ratelimit.ts:21`). Numa rede compartilhada todos dividem a cota. Gastei 6 dela.
- **O limite da conversa funciona:** a 31ª chamada do Caio devolveu 429 com `Retry-After`. A contagem é por instância, como o código avisa. O Caio fica sem conversa até cerca de 15:12 nessa instância (ele não tem aulas).
- **Cookies de sessão sem a flag `Secure`** (`aluno_id` e `professor_id`).
- **`/teste-sala` está público em produção.**

## 4. O que passou

- **Login:** aluno e professor pela UI (clique no nome), cookie assinado `httpOnly`, sair apaga o cookie e o botão voltar não reabre a sessão.
- **Aluno (Ana):** início, minhas aulas, progresso, redação, os 3 passos do marcar (recarregar mantém o passo; voltar retrocede um passo por vez).
- **Aula de Meiose:** tópicos, resumo, 6 slides com desenhos e fórmula, transcrição com 18 falas, dúvidas, resumo em imagem.
- **Conversa com a aula:** streaming, cita trechos literais e instantes, mantém o contexto na segunda pergunta.
- **Redação (Caio):** botão bloqueado com texto curto, correção real, resultado por competência, histórico atualizado.
- **Professor:** sem sessão vai para `/professor/entrar`; tela inicial com nome e disciplina fixa; turma → registrar → "últimos registros" → painel; filtro "Todas as disciplinas"; recarregar depois do envio não duplica.
- **Segurança do professor:** `disciplina_id` e `professor` injetados no formulário foram ignorados (gravou Biologia e "Prof. Rita"); cookie de aluno como `professor_id` → 401; cookie forjado ou id cru → 401; turma inexistente → 403; turma malformada, tópico vazio e data `31/02` → 400. Só existe uma escola no banco, então "outra escola" foi testada com turma inexistente.
- **Segurança do aluno:** sem sessão ou com cookie forjado → 401 em agendar, conversa, exercícios, redação, OCR, transcrição, material e token do LiveKit. Caio na aula da Ana → 403 nas APIs e "Essa aula é de outro aluno" nas páginas.
- **Workers e chamada sem credencial:** 401.
- **Páginas do bot:** `/quadro/teste?exemplo=0` desenha a sequência da meiose e `/tutor/teste` mostra a coruja, ambos sem erro de console.
- **Console e rede:** nenhuma exceção, erro de console ou requisição ≥ 400 em nenhuma página visitada, fora o 404 esperado de `/naoexiste`.
- **Celular sem quebra:** início, minhas aulas, marcar (3 passos), progresso, redação, caderno, resumo em imagem, portal do professor e telas de entrada.

## 5. Limpeza

| Criado | Onde | Situação |
| --- | --- | --- |
| Item "E2E-TESTE célula animal e vegetal" (`c3ca23ab-9d79-4c80-9ac1-b4c92ece648b`) | `cronograma_itens`, turma 6º EF | Apagado cerca de 2 min depois |
| Redação "E2E-TESTE O uso do celular na sala de aula" (`53350d60-6575-44e7-b7b1-07f4f66c7fc5`) | `redacoes`, Caio | Apagada |
| Aula | — | Nenhuma criada (recusada antes de reservar) |
| Evento no Google Calendar | — | Nenhum criado |
| Respostas de exercício, convites, consentimentos | — | Nenhum criado |

- Registrei o assunto na turma do 6º EF, e não na da Ana, para o item nunca entrar no material do tutor dela.
- **Prova:** as buscas por `E2E-TESTE` devolveram `[]` em `aulas.tema`, `cronograma_itens.topico/professor`, `redacoes.tema/texto`, `exercicios_respostas.resposta`, `aula_duvidas`, `whatsapp_envios.corpo` e `aula_transcricao.texto`. Exemplo:
  `GET /rest/v1/cronograma_itens?select=id&or=(topico.ilike.*E2E-TESTE*,professor.ilike.*E2E-TESTE*)` → `[]`
- **Comparação com a fotografia tirada antes dos testes** (12 tabelas, linha a linha): zero linhas novas e zero removidas. Contagens: `aulas` 4, `cronograma_itens` 17, `redacoes` 1, `exercicios_respostas` 5, `eventos` 12, `aula_artefatos` 5, `aula_duvidas` 2, `consentimentos` 3, e 0 em `whatsapp_envios`, `whatsapp_conversas`, `responsavel_acessos` e `quadro_eventos`.
- **O que não dá para desfazer:** contadores de limite em memória (Caio: conversa esgotada por cerca de 1 h, 2 de 5 agendamentos, 1 de 15 correções; IP desta máquina: 6 de 20 registros de professor) e uma correção real consumida no TutorIA.
- **Não fiz:** nenhum comando de git que altere o repositório, nenhuma escrita com a Ana, nenhum acesso a `/quadro/<id real>` ou `/tutor/<id real>`, nenhum clique em "Entrar na sala".
