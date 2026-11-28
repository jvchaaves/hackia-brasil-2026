# Revisão de produto e UI/UX (T44)

> Revisão feita em 28/11, entre 13h55 e 14h15, olhando **o site publicado** (https://tutor-digital-hackia.vercel.app) como Ana Lima (aluna) e como Prof. Rita, em desktop (1536×864 a 125%, o mesmo zoom do telão) e celular (390×844). Nada foi gravado no banco; foi feita uma única pergunta no chat da aula.
> Capturas: `/tmp/hackia-ux/shots/` (sufixo `-d` = desktop, `-m` = celular, `-n` = notebook 1366×768 a 125%, `-t` = tablet; `-pN` = pedaço N da página inteira). Texto de cada tela: `/tmp/hackia-ux/txt/`. Script: `/tmp/hackia-ux/cap.mjs`.
> **Atenção:** a produção estava atrás da `main` durante a revisão (ver item 2 da primeira tabela). O calendário novo do Marcar aula (T45) e a troca de "Tutor digital" por "Sápio" em `/entrar` e `/responsavel` **não estavam no ar**; não foram vistos, só lidos no código.
> As telas internas do responsável (depois do convite) **não foram vistas**: os comentários sobre elas vêm da leitura de `web/app/responsavel/`.

## 1. Veredito

- **Forte:** a aula entregue (`/aulas/<meiose>`) sustenta o pitch sozinha: tópicos com o minuto e a fala literal, exercícios que dizem "cobre a dúvida que você teve na aula", e um chat que responde citando o minuto e as palavras da própria Ana. O quadro manuscrito e a coruja têm acabamento de produto.
- **Forte:** o painel do professor tem a frase certa no título ("O que seus alunos estão perguntando ao tutor") e fecha o ciclo escola → tutor → escola.
- **O que mais prejudica hoje:** dados de teste aparecendo exatamente nas duas telas do professor que abrem e fecham a demo ("Genética … mostrei a 1a lei com ervilhas", "equação 2 grau — tudo de cabo a rabo", professor "jacialdo").
- **Segundo problema:** a tela da aula **abre rolada** (no notebook a 125% o título "Meiose" fica cortado; no celular abre no fim da página) e a resposta do chat mostra asteriscos crus. As duas coisas acontecem na aba 3 do roteiro.
- **Terceiro:** quem abre o site sozinho (jurado) cai em `/entrar`, que diz só "Tutor digital · Demo: escolha um aluno de teste". Em 10 segundos não dá para saber o que é o produto nem por que não é um chatbot; o "antes" (o plano que o tutor preparou) não aparece em tela nenhuma.

## 2. Fazer antes do pitch

Ordenado por impacto dividido por esforço. P = até 15 min, M = até 1 h.

| # | Problema | Onde | Por que importa para o jurado | Correção sugerida | Esforço | Risco |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Registros de teste no cronograma aparecem no portal e no painel do professor e nas sugestões do Marcar aula | `/professor?turma=…&registrar=1`, `/professor/painel`, `/marcar` passo 2. Capturas `14-prof-registrar-d-p1.png`, `15-prof-painel-d-p1.png`, `15d-painel-todas-d-p1.png`, `04-marcar-2-d.png` | São as abas 1 e 4 do roteiro. O cartão "Genética" ainda liga a Ana a uma aula que não tem relação ("aula: Meiose e variabilidade genética") | Apagar as 3 linhas de `cronograma_itens` listadas na seção 5. Manter "Meiose I e crossing-over" | P | Nenhum no código; conferir as duas abas depois |
| 2 | Produção atrás da `main`: `/entrar` e `/responsavel` ainda dizem "Tutor digital"; o passo 3 do Marcar ainda é o campo de texto `dd/mm/aaaa` | Site publicado. `01-entrar-d.png`, `16-resp-d.png`, `04c-marcar-3-agora-d.png` (tirada às ~14h10; commits `404e41c` de 13h49 e `ede4aa5` de 13h55 não estavam no ar) | Os jurados abrem o site. Marca diferente em cada área parece descuido | Publicar a `main` e repassar as 4 abas do roteiro no site publicado | P | Médio: todo deploy perto do pitch pede uma passada nas abas |
| 3 | A tela da aula rola sozinha ao abrir e a cada pedaço da resposta do chat | `web/src/components/conversa/conversa.tsx:74-76` (`scrollIntoView` no fim da conversa roda já na montagem). `06c-aula-notebook125-n.png` (abre com `scrollY=153`, título cortado atrás do menu), `06-aula-m.png` (celular abre em `scrollY=5091`, na conversa), `06q-chat-d-fim.png` (rolou durante a resposta) | Aba 3: a primeira coisa que o telão mostra é uma capa cortada; depois de enviar a pergunta a página anda sozinha | Só rolar quando `mensagens.length > 0`, e rolar a caixa de mensagens (`scrollTop = scrollHeight`), não a página | P | Baixo |
| 4 | Resposta do chat mostra `*"…"*` e `- ` crus | `conversa.tsx:25-31` só entende `**negrito**` e `_itálico_`; o modelo usa `*itálico*` e lista com hífen. `06q-chat-d-fim.png` | É a resposta que o Bruno lê em voz alta ("cita o minuto") | Aceitar `*…*` no `renderInline` e transformar linhas `- ` em marcador; ou, mais rápido, trocar a linha 50 de `web/src/prompts/conversa.ts` para "sem itálico e sem listas; só **negrito**" | P | Baixo |
| 5 | `/entrar` não diz o que é o produto e não leva ao responsável | `web/app/entrar/page.tsx:27-31`. `01-entrar-d.png`, `01-entrar-m.png` | É a primeira tela de quem abre o link do README. Hoje: título, "Demo: escolha um aluno de teste" e dois nomes | Pôr a coruja, uma frase ("O tutor que marca a aula, estuda o material da sua escola e entra no Meet para ensinar") e três linhas "Antes · Durante · Depois"; dizer quem é a Ana ("2º EM, tem uma aula de Meiose pronta"); adicionar "Sou responsável" ao lado de "Sou professor" | P a M | Baixo (só texto e imagem que já existe em `web/public/mascote/`) |
| 6 | O painel conta aula marcada como aula dada e como "o que travou" | `web/app/professor/painel/dados.ts:254` (motivo `aula: <tema>` para qualquer estado) e `:281` (`totalAulas`). `15-prof-painel-d-p1.png`: "aula: Meiose e variabilidade genética" é de 04/12; "2 aulas com o tutor" | Aba 4: o Bruno aponta esse cartão. Um jurado atento pergunta "ela travou numa aula que ainda não aconteceu?" | Considerar só aulas `concluida` ou `entregue` nos dois pontos; no cartão, trocar o prefixo "aula:" por "revisou:" | P | Baixo; conferir o cartão depois |
| 7 | Nome de estado e de modo vazando: "Preparada" e "Modo Socratico" (sem acento) | `web/src/lib/tipos.ts:54`; `web/app/aulas/[id]/page.tsx:211-213`. `02-inicio-d-p1.png`, `05-minhas-aulas-d.png`, `06-aula-d.png`, `15-prof-painel-d-p1.png` | "Preparada" não diz nada ao aluno e esconde o diferencial; "Socratico" é erro de português na capa da aba 3 | "Preparada" → "Tutor pronto" (ou "Plano pronto"). Tirar o selo de modo ou mapear para "Tutoria guiada" | P | Baixo (nenhum teste usa o rótulo) |
| 8 | Exercício 2 aparece "Errada" com **duas** alternativas verdes | `web/src/components/aula/artefatos.ts:287`: `alt.includes(g)` faz "Meiose II" casar com o gabarito "Meiose I". A resposta gravada no seed é "Na meiose II", que não é igual a nenhuma alternativa, então nada fica vermelho. `06-aula-d-p2.png` | Aba 3, ao rolar os exercícios. É justamente a questão citada em "Pontos de atenção" | Só usar o `includes` quando nenhuma alternativa for igual ao gabarito; no banco, trocar a resposta da questão 2 para "Meiose II" | P | Baixo; rodar `node --test "web/tests/**/*.test.mjs"` |
| 9 | O botão principal da aula entregue ("Caderno da aula") abre uma página vazia | `/aulas/<meiose>/caderno`: "Nada foi desenhado no quadro nesta aula" (`quadro_eventos` não tem linhas dessa aula). `07-caderno-d.png`, botão em `06-aula-d.png` | É o botão branco, o mais chamativo da aba 3. Um clique por engano mostra tela vazia | Esconder o botão quando não há eventos do quadro (ou deixar "Perguntar à aula" como principal). Para o palco: o Clicador não clica nele | P | Baixo |
| 10 | "Tópicos quentes" tem um aluno só e dois itens com "1 vez" e barra cheia | `/professor/painel`. `15-prof-painel-d-p1.png` | A fala da aba 4 é "crossing-over é o tópico mais quente da turma"; na tela há empate 1×1 e uma turma de uma aluna | Opção de dados (M): cadastrar 2 ou 3 alunos fictícios no 2º EM com uma aula entregue e dúvidas, para dar "3 vezes · Ana, Bia, João". Opção de fala (P): dizer "crossing-over aparece no topo" e mostrar o cartão de cima | M ou P | Dados: médio (alunos novos aparecem em `/entrar`). Fala: nenhum |

## 3. Melhorias de UI/UX (o resto, por persona)

### Aluno

| Tela | Achado | Captura | Mudança concreta |
| --- | --- | --- | --- |
| Rota inexistente e aula inexistente | 404 padrão do Next, em inglês, fundo branco, sem menu ("This page could not be found") | `20-404-d.png`, `21-aula-inexistente-d.png` | Criar `web/app/not-found.tsx` com a coruja, "Não achei essa página" e botão "Voltar ao início". P, dá para fazer hoje |
| Início | "Aulas recentes" lista aulas futuras ("em 6 dias") antes da única aula feita; a aula de hoje às 14h seguia como "Próxima aula · Preparada" às 14h10 (ela só sai da capa 15 min depois da hora, `web/src/lib/tipos.ts:127`, e continua "Preparada" em Minhas aulas) | `02-inicio-d-p1.png`, `02b-inicio-depois-das-14h-d.png` | Separar "Próximas" e "Já feitas"; para aula de hoje, trocar o selo por contagem ("começa em 20 min") |
| Início e Minhas aulas (celular) | O estado da aula vira só uma bolinha colorida (azul ou verde), sem texto | `02-inicio-m-p1.png`, `05-minhas-aulas-m.png` | Manter um rótulo curto ("Pronta", "Material") ao lado da bolinha: cor não pode ser o único sinal |
| Minhas aulas | Ordem da mais distante para a mais antiga: a aula de hoje fica em 3º. O subtítulo diz "toque numa aula para ver o material" mesmo para aulas sem material. No celular, "link do Meet" corta em "link d…", "li…" | `05-minhas-aulas-d.png`, `05-minhas-aulas-m.png` | Dois blocos: "Próximas" (a mais próxima em cima) e "Anteriores". No celular, trocar o texto do link por um ícone de câmera |
| Marcar, passo 2 | A sugestão mostra o assunto colado com a anotação do professor em primeira pessoa ("Meiose I e crossing-over — Mostrei no quadro o desenho…"), e isso vira o tema da aula | `04-marcar-2-d.png`, `04-marcar-2-m-p1.png` | Separar pelo `SEPARADOR_RESUMO` (`web/app/professor/dados.ts:31`): título em negrito, anotação em cinza embaixo ("a professora mostrou: …"); mandar só o título como tema |
| Marcar, passo 2 | A prova de 01/12 aparece como mais uma sugestão, sem destaque; datas com ano; "← trocar matéria" minúsculo e "← Trocar tema" maiúsculo | `04-marcar-2-d.png`, `04-marcar-3-d.png` | Selo "Prova" (o campo `prova` já existe em `cronograma_itens`); datas como "sex, 27/11"; mesma caixa nos dois links |
| Marcar, passo 2 (celular) | O campo "Ou escreva outro tema" fica achatado, com uns 14 px de altura | `04-marcar-2-m-p1.png`; `web/app/marcar/page.tsx:316` (`flex-1` dentro de coluna anula o `h-11`) | Trocar por `sm:flex-1` ou `min-h-11` |
| Aula antes de acontecer | Quatro caixas iguais "Material em preparo — ele aparece aqui alguns minutos depois da aula", chat "Conversar com a aula" oferecendo "Onde eu travei durante a aula?", índice marcando "Conversar", quatro botões na capa. O plano que o tutor preparou não aparece | `22-aula-preparada-d-p1.png` | Antes da aula, mostrar um bloco só: "O tutor já se preparou" com os passos do plano e o capítulo do livro (ver seção 4); esconder chat e seções vazias até a entrega |
| Aula entregue, capa | A capa ocupa metade da primeira dobra; no notebook a 125% os tópicos nem aparecem | `06-aula-d.png`, `06c-aula-notebook125-n.png` | Capa em uma linha (ícone, título, selos) e botões menores; ganha uns 120 px para os tópicos |
| Aula entregue, slides | Fila horizontal sem setas: o 2º slide aparece cortado e não há pista de como avançar com mouse | `06-aula-d-p2.png`, `06s-slides-d-s2.png` | Botões "‹ ›" sobre a fila ou grade de 2 colunas no desktop. A aba 3 pede "slides com os desenhos": hoje o Clicador precisa rolar de lado |
| Aula entregue, slide 3 | A seta de "Célula 2n" atravessa a caixa do meio e risca o texto "Célula n" | `06s-slides-d-s3.png` | Corrigir o desenho do seed (duas setas saindo de 2n, uma para cada célula n) ou o roteamento da seta no fluxo de 3 nós |
| Aula entregue, slides 4 e 5 | Slide "Crossing-over" repete o mesmo desenho do slide "Homólogos" (não mostra troca nenhuma). Fórmula "2n = 46 ⇒ n = 23" encosta nas duas bordas | `06s-slides-d-s4.png`, `06s-slides-d-s5.png` | No seed, trocar o desenho do slide 4 por um com trechos trocados; reduzir a escala da fórmula |
| Aula entregue, chat | Os minutos citados ("aos 1min36") são texto, em formato diferente do selo dos tópicos ("01:36"), e não levam à fala | `06q-chat-d-fim.png` | Transformar "aos XminYY" em selo clicável para `#ms-<instante>` (a âncora já existe na transcrição), no mesmo formato `01:36` |
| Aula entregue (celular) | O botão flutuante "Perguntar" cobre as sugestões do próprio chat; a barra de abas cobre o fim do conteúdo; título do tópico quebra embaixo do número | `06-aula-m.png`, `06t-aula-topo-m-topo.png` | Esconder o flutuante quando `#conversa` está visível; `padding-bottom` extra no fim |
| Resumo em imagem | Buraco em branco no meio do cartão; rodapé com endereço e uuid; "Próxima tarefa" é só o enunciado da questão 1 | `08-resumo-imagem-d-p1.png`, `08-resumo-imagem-m.png` | Preencher o meio com as 2 dúvidas da aula; rodapé "sápio · tutor-digital-hackia.vercel.app" |
| Sala própria (celular) | Layout quebrado: cabeçalho em colunas estreitas, quadro espremido, diálogo "Pronto para começar?" cortado à esquerda | `09-sala-m.png` | No celular, empilhar: título, coruja pequena, quadro em largura total, diálogo centrado. No desktop está bom (`09-sala-d.png`) |
| Progresso | "Já domina: Acertou parte dos exercícios; ainda não fechou um tema" se contradiz; gráfico "Evolução do acerto" com um ponto só; "Ana Lima · painel"; tópicos em minúscula | `10-progresso-d-p1.png`, `10-progresso-m-p2.png`; `web/app/progresso/page.tsx:671` | Trocar o rótulo para "Em construção" quando não houver tema fechado; com menos de 2 aulas, mostrar o número grande em vez do gráfico; tirar "· painel" |
| Progresso × painel | A aluna vê "1 de 3 certas (33%)"; a professora vê "2/5" sem legenda | `10-progresso-d-p1.png`, `15-prof-painel-d-p1.png` | Mesma conta nos dois (última resposta por questão) e legenda "2 de 5 exercícios certos" |
| Redação | A folha de 30 linhas empurra "Corrigir redação" e o histórico para duas telas abaixo | `11-redacao-d-p1.png`, `11-redacao-d-p2.png` | Folha com altura máxima e rolagem interna, ou botão fixo no rodapé do cartão |
| Mandar prova ou lista | Menu mostra "Entrar" com a Ana logada | `23-material-d.png` | Passar `alunoNome` para a `<Nav>` em `web/app/aulas/[id]/material/page.tsx` |
| Mensagens de erro (só lido no código) | Texto de desenvolvedor: "O seed da demo ainda não rodou", "a tabela `aulas` existe?", "a migração de professores foi aplicada?" | `web/app/entrar/page.tsx:63,67`; `web/app/marcar/page.tsx:38,205`; `web/app/professor/entrar/page.tsx:55,58` | "Não conseguimos carregar agora. Tente de novo em instantes." e o detalhe técnico recolhido (o componente `Erro` já faz isso) |
| Legibilidade no telão | Textos de 11 a 12 px em cinza: citação em itálico dos tópicos, "Cobre a dúvida que você teve na aula", rótulos da barra de abas | `06-aula-d.png`, `06-aula-d-p2.png` | Subir para `text-sm` a citação e a linha "Cobre a dúvida…": são as duas frases que provam o diferencial |

### Professor

| Tela | Achado | Captura | Mudança concreta |
| --- | --- | --- | --- |
| Portal e painel | Sem logo, sem menu, sem coruja: só "← Início" e "Sair". Não parece o mesmo produto do aluno | `13-prof-d.png`, `15-prof-painel-d-p1.png` | Reaproveitar a barra do aluno com a marca e dois itens ("Registrar", "Painel da turma") |
| Portal, passo 1 | O indicador "1. Turma · 2. Assunto" sugere que só existe registrar; o painel só aparece depois de escolher a turma | `13-prof-d.png`, `13-prof-turma-d-p1.png` | Tirar o indicador e pôr em cada turma dois atalhos: "Registrar" e "Ver painel" |
| Registrar | "Últimos registros" mistura o que foi dado com o que vai acontecer (a prova de 01/12 aparece em cima, como registro) | `14-prof-registrar-d-p1.png` | Selo "Prova" e bloco separado "Próximos" |
| Painel, "Todas as disciplinas" | Diz "Você ensinou" para assuntos de outros professores (Matemática, para a Prof. Rita) | `15d-painel-todas-d-p1.png`; `web/app/professor/painel/page.tsx:178` | "Prof. André ensinou em 28/11" quando a disciplina não é a do professor logado |
| Painel, "Por aluno" | Um cartão só ocupa metade da largura; no celular o cartão estoura a tela (página com 437 px num aparelho de 390) | `15-prof-painel-d-p1.png`, `15-prof-painel-m-p1.png`; `page.tsx:258` e `:295` | `min-w-0` no `<li>` do cartão e no `<span>` do tema; com um aluno só, cartão em largura total |
| Painel, tópicos | "crossing-over", "redução cromossômica" em minúscula; barras iguais quando tudo é "1 vez" | `15-prof-painel-d-p1.png` | Primeira letra maiúscula; esconder a barra quando o máximo é 1 |
| Entrar como professor | "Demo: escolha um professor de teste" | `12-prof-entrar-d.png` | "Demonstração: escolha uma conta de professor" |

### Responsável

| Tela | Achado | Captura | Mudança concreta |
| --- | --- | --- | --- |
| `/responsavel` | Beco sem saída: uma frase ("Envie **acesso** ao tutor no WhatsApp…"), sem número, sem botão, sem explicar o que o responsável vê | `16-resp-d.png` | Botão "Pedir acesso pelo WhatsApp" (`wa.me/<número>?text=acesso`) e três linhas do que há lá dentro: autorização, resumo da semana, dificuldades |
| `/responsavel/entrar` sem convite | Diz "Este link expirou ou já foi usado" para quem só digitou o endereço | `17-resp-entrar-d.png` | Sem `token`: "Você precisa de um convite" e o mesmo botão do WhatsApp |
| Painel do filho (só lido no código) | Estado cru na tela: `aula.estado.replaceAll("_", " ")` mostra "preparada", "aguardando aluno" | `web/app/responsavel/[alunoId]/page.tsx:108`, `[aulaId]/page.tsx:31` | Usar `rotuloEstado` de `web/src/lib/tipos.ts` |
| Aula vista pelo responsável (só lido no código) | Tópicos como `{titulo} {descricao}` colados; sem minuto, sem slides, sem exercícios | `web/app/responsavel/[alunoId]/[aulaId]/page.tsx:36` | Reusar o componente de tópicos do aluno |
| Termo de autorização (só lido no código) | Ainda diz "O Tutor digital usa IA"; um parágrafo lista seis fornecedores | `web/app/responsavel/[alunoId]/consentimento.tsx:14` | "O Sápio usa IA…"; fornecedores numa lista recolhida "Quem processa os dados" |
| Área toda | Sem menu, sem coruja, títulos em `font-semibold` (o resto do site usa `font-bold`), carregamento em texto puro ("Buscando cadastro…") | `16-resp-d.png` e código | Mesmo cabeçalho do professor; usar `<Carregando>` de `web/src/components/estado.tsx` |

## 4. Melhorias de produto

| Ideia | O que resolve | Quando |
| --- | --- | --- |
| Mostrar o plano na aula marcada: "O tutor já se preparou: 6 passos · capítulo 4 de Biologia em contexto · ponte com a aula da Prof. Rita" | O "antes" é o que separa o Sápio de um chatbot e hoje não aparece em tela nenhuma (a aula marcada só diz "Preparada"). O plano já está gravado na aula | **Hoje** (M): bloco de leitura em `web/app/aulas/[id]/page.tsx` para estados antes da aula |
| Aviso de prova no Início: "Sua turma tem prova de divisão celular na terça, 01/12. Quer revisar com o tutor?" | Prova de que o tutor "não espera o aluno perguntar". O dado existe (`cronograma_itens.prova = true`) | **Hoje** (M) ou só **fala** no pitch |
| Faixa "Antes · Durante · Depois" em `/entrar` e no Início | Jurado entende em 10 s | **Hoje** (item 5 da primeira tabela) |
| Minuto clicável no chat e nos tópicos | "Cita o trecho" vira algo que se clica e se vê | **Hoje** (P a M) |
| Turma com mais de uma aluna no painel | O painel vira retrato de turma, não ficha de uma aluna | **Hoje** (item 10) |
| Caderno da aula de Meiose com as folhas do quadro | O caderno existe e está vazio na aula da demo | **Hoje** só se alguém semear `quadro_eventos`; senão, esconder |
| Preferências de aprendizagem no site ("um passo por vez", "mais tempo", "roteiro visível") | A resposta pronta do pitch diz que "o aluno ou o responsável liga preferências", mas não há tela para isso em `web/app` (só o painel de teste do quadro) | **Roadmap**. No pitch, dizer "o tutor já respeita; a tela de ajuste é o próximo passo" |
| Revisão espaçada visível no site ("2 perguntas chegam no seu WhatsApp no domingo") | Hoje o WhatsApp é invisível para quem só vê o site | **Roadmap** (um cartão no Início) |
| Responsável: "como ajudar em casa" e próxima aula no resumo da semana | O painel do responsável mostra números, não o que fazer | **Roadmap** |
| Painel da coordenação (todas as turmas, tópicos quentes por série) | Resposta a "por que a escola paga?" | **Roadmap**, já citado no pitch |
| Áudio da aula sincronizado com tópicos e caderno | Clicar em 01:36 e ouvir o tutor | **Roadmap** |
| Sequência de estudo e metas leves no Progresso | Motivo para voltar, sem virar joguinho | **Roadmap** |

O que pode sair da tela: o selo de modo na capa da aula; o subtítulo "Ana Lima · painel" no Progresso; o botão "Meu progresso" repetido na capa da aula (já está no menu); o chat e as seções vazias na aula que ainda não aconteceu.

## 5. Limpeza de dados da demo

Conferido no banco às ~14h05 (leitura). Tudo do Supabase da demo.

**Apagar de `cronograma_itens`** (aparecem em `/marcar` passo 2, `/professor?…&registrar=1` e `/professor/painel`):

| id | Texto | "Professor" gravado | Onde aparece |
| --- | --- | --- | --- |
| `d4cf543c-9349-4978-bf7c-875456b9a683` | "Genética — leis de Mendel — mostrei a 1a lei com ervilhas no quadro" | "Rita (portal do professor)", sem "Prof." | Biologia, 2º EM: abas 1 e 4 do roteiro |
| `39ff13d6-5fec-44bc-b1db-8d75b34b1dc8` | "equação 2 grau — tudo de cabo a rabo" | "jacialdo (portal do professor)" | Matemática: Marcar e painel em "Todas as disciplinas" |
| `d3fbfe9b-3f6c-4860-97df-6618b89aed5f` | "teorema de pitágoras — como funciona e como se relaciona com quadrados" | "Prof. André (portal do professor)" | Matemática: idem |

Manter `b205a181-6e75-4c60-9b69-f082f4195fb2` ("Meiose I e crossing-over — Mostrei no quadro…"): é o registro do roteiro.

**Respostas de exercício da aula de Meiose** (`exercicios_respostas`): há 5 linhas; 3 são de teste de hoje (questão 1 com resposta "b", errada, às 10h44; questão 1 com "23" às 10h45; questão 3 com "A duplicação do DNA" às 11h09). Elas fazem o Progresso mostrar "33%" e o painel "2/5". Apagar as três e, na linha do seed da questão 2, trocar a resposta "Na meiose II" por "Meiose II" (assim a alternativa marcada fica vermelha).

**Aulas da Ana** (`aulas`):
- `84c1c81b-1eef-4081-9325-dfec00332d9c` "Gráfico da parábola", hoje às 14h, estado `preparada`: já passou da hora e continua como "Preparada" em Minhas aulas e no painel. Apagar ou cancelar, se não for a aula ao vivo do pitch.
- `d8e97a2e-…` "Meiose e variabilidade genética", 04/12 às 17h: fica depois da prova de 01/12 e é a origem do selo errado no painel. Remarcar para antes da prova ou apagar.
- Não há aula "Falhou" nem aula de teste na lista (o achado antigo do T09 já foi limpo).

**Redação de teste** (`redacoes`): `53350d60-6575-44e7-b7b1-07f4f66c7fc5`, do Caio, tema "E2E-TESTE O uso do celular na sala de aula" (criada às 14h03, provavelmente pelo teste de ponta a ponta em andamento). Aparece no histórico de `/redacao` do Caio. Apagar quando o teste terminar.

**Caderno:** `quadro_eventos` está vazio; por isso o caderno da aula de Meiose abre vazio (item 9).

## 6. Pontos fortes para destacar no pitch

| O que mostrar | Onde | Por que merece tempo de palco |
| --- | --- | --- |
| A resposta do chat | `/aulas/<meiose>`, `06q-chat-d-fim.png` | Cita três minutos (1min36, 2 min, 2min20), a fala do tutor e **a frase da própria Ana** ("Então é por isso que irmãos não são iguais!"), e termina com uma pergunta em vez da resposta pronta. É a melhor prova de "não é um chatbot" |
| Tópicos com minuto e citação literal | `06-aula-d.png` | Em uma olhada se vê que a aula aconteceu e virou material |
| "Cobre a dúvida que você teve na aula: redução cromossômica" em cada exercício | `06-aula-d-p2.png` | Exercício feito para aquela aluna, não uma lista genérica. Vale apontar com o cursor |
| Selo "Ligado ao livro: Capítulo 4 · Meiose (Biologia em contexto)" no resumo | `06-aula-d-p2.png` (topo) | Mostra o material da escola dentro do produto |
| "Dúvidas que ficaram na aula" com "Próxima aula: retomar com um diagrama lado a lado" | `06-aula-d-p4.png`, `10-progresso-d-p1.png` | O tutor já planeja a próxima aula; liga com o "antes" |
| Título e primeiro cartão do painel do professor | `15-prof-painel-d-p1.png` | "O que seus alunos estão perguntando ao tutor" + "Você ensinou em 28/11 … Ana Lima · dúvida: crossing-over" conta a história inteira em uma tela (depois da limpeza do item 1) |
| Quadro manuscrito e coruja | `18-quadro-teste-d-p1.png`, `19-tutor-teste-d-p1.png` | Acabamento visual raro em hackathon; se o Meet falhar, vale mostrar `/quadro/teste?exemplo=0` |
| Folha de redação do ENEM com nota 840 por competência | `11-redacao-d-p1.png`, `11-redacao-d-p2.png` | Segundo uso do mesmo tutor, bom para a pergunta "serve para mais o quê?" |
| Capa do Início com a próxima aula e a coruja | `02-inicio-d-p1.png` | Boa tela de abertura enquanto o Bruno apresenta a Ana |

## O que não foi testado

- Nenhum envio de formulário (marcar, registrar assunto, redação, exercício, material).
- Área interna do responsável, WhatsApp, aula ao vivo no Meet e sala própria conectada.
- O calendário novo do Marcar aula (T45), que não estava publicado.
- Leitor de tela e navegação só por teclado (o link "Pular para o conteúdo" existe; o foco visível não foi conferido tela a tela).
