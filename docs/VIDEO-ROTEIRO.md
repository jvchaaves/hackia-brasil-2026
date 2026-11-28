# Roteiro do vídeo de reserva da demo (T09)

> Plano B do pitch: se o Meet, o Recall ou a internet falharem às 16h30, este vídeo toca no lugar da demo ao vivo.
> Duração alvo: **~90 s** (o bloco "Demo" da spec 04). Mesmo arco da demo ao vivo: **antes → durante → depois**.
> Persona: **Ana Lima, 2º EM**. A turma viu meiose ontem com a Prof. Rita (cap. 4) e ela não entendeu.

## 1. Shot list

Base: `https://tutor-digital-hackia.vercel.app` (ou `http://localhost:3000`). Ids fixos do seed:

- Ana (`aluno_id`): `30000000-0000-4000-8000-000000000001`
- Aula de Meiose entregue: `90000000-0000-4000-8000-000000000001`

O login da demo é só um cookie `aluno_id`. O shot 1 cria esse cookie ao clicar em "Ana Lima"; nada a configurar à mão.

| # | Tempo | Tela / rota | Ação | O que aparece | Narração |
| --- | --- | --- | --- | --- | --- |
| 1 | 0:00–0:05 (5 s) | `/entrar` | Clicar no botão **Ana Lima** | Lista de alunos de teste → abre o início da Ana | "Essa é a Ana, do segundo ano. Ontem a turma dela viu meiose, e ela não entendeu." |
| 2 | 0:05–0:15 (10 s) | `/marcar` | **Biologia** → clicar na sugestão "meiose" do cronograma → **Usar este tema** → escolher dia/hora → **Confirmar aula** | Passo a passo em 3 telas; o tema vem do cronograma da turma | "Ela marca um reforço. O tutor já sugere o tema, porque conhece o cronograma da escola." |
| 3 | 0:15–0:22 (7 s) | `/minhas-aulas?agendada=1` (redireciona sozinho) | Esperar o aviso; recarregar (F5) até o selo virar **Preparada** | "Aula agendada!", depois selo **Preparada** e **link do Meet** | "Na hora, o tutor cria o Meet e prepara a aula com o livro e o cronograma da turma." |
| 4 | 0:22–0:28 (6 s) | Supabase → Table editor → `aulas` → coluna `plano` da aula nova (ou `curl` do shot 3 no terminal) | Abrir o JSON do plano, rolar pelos blocos | `roteiro` com 6 passos, `desenhos_previstos`, `perguntas_checagem`, "ponte com a escola" | "O plano tem ponte com a escola, explicação em blocos, desenho previsto e pergunta de checagem." |
| 5 | 0:28–0:43 (15 s) | `/quadro/teste?limpo=1&exemplo=0` em tela cheia (F11) | Só abrir; o quadro se desenha sozinho | Quadro de caderno: célula com núcleo, cromossomo, fluxo prófase→telófase, roteiro com o passo atual em destaque | "Durante a aula, o tutor entra no Meet, fala por voz e desenha neste quadro, no ritmo da fala. O aluno pode interromper a qualquer momento." |
| 6 | 0:43–0:55 (12 s) | `/aulas/90000000-0000-4000-8000-000000000001` | Mostrar o topo (selo **Material disponível**) e rolar devagar por Tópicos (com o instante de cada fala) e Resumo | 4 tópicos com instante e fala citada; resumo em uma página | "Depois da aula, chega o material: tópicos com o momento exato da fala, resumo ligado ao capítulo do livro…" |
| 7 | 0:55–1:05 (10 s) | Mesma página, seção **Slides de revisão** | Rolar até os slides; arrastar o carrossel para o lado (Shift + roda do mouse) do slide 2 até o 5 | Slides com os desenhos do quadro: cromossomo, fluxo Célula 2n → n, fórmula 2n = 46 ⇒ n = 23 | "…slides com os mesmos desenhos do quadro…" |
| 8 | 1:05–1:20 (15 s) | Mesma página, painel **Conversar com a aula** (à direita) | Digitar `o que é crossing-over?` → **Perguntar** | Resposta em streaming citando o trecho e o instante da aula | "…e ela conversa com a aula. O tutor responde com o que foi dito, e mostra quando foi dito." |
| 9 | 1:20–1:27 (7 s) | `/responsavel/30000000-0000-4000-8000-000000000001` (já com sessão de responsável, ver §4) | Mostrar o painel e rolar até "Dificuldades registradas" | Nome da Ana, aulas, dificuldades das aulas recentes | "O responsável acompanha tudo, sem diagnóstico e com consentimento." |
| 10 *(opcional)* | 1:27–1:33 (6 s) | WhatsApp Web do chip reserva (ou print do celular) | Mostrar a conversa | Duas perguntas de revisão espaçada sobre meiose, 48 h depois da aula | "Dois dias depois, o tutor volta pelo WhatsApp com perguntas de revisão." |
| 11 | 1:27–1:30 (3 s) | Cartão final (slide ou `/` do site) | Nada | Logo + "Tutor digital · um funcionário digital, não um chatbot" | "Não é um chatbot: é um tutor que trabalha antes, durante e depois da aula." |

Sem o shot 10, o vídeo dá ~1:30. Com ele, cortar 3 s do shot 8 e 3 s do shot 5.

**Se marcar ao vivo falhar na gravação** (Calendar ou preparador): pule os shots 2 a 4 e grave só `/minhas-aulas` com uma aula **Preparada** que já exista, com a narração do shot 3. O arco antes → durante → depois continua de pé.

### Ordem de gravação (diferente da ordem de montagem)

Grave em clipes separados e monte na ordem da tabela. Assim um erro não obriga a refazer tudo:

1. Clipe A: shots 6, 7 e 8 (aula de Meiose; só leitura, sempre funciona).
2. Clipe B: shot 5 (quadro). Recarregue a página para o desenho recomeçar.
3. Clipe C: shots 1 a 4 (login e marcar). Fica por último porque grava dados no banco.
4. Clipe D: shot 9 (responsável) e, se der, o 10.

## 2. Captura

- **Ferramenta:** OBS Studio (cena "Janela" do navegador; Linux, macOS e Windows). Sem OBS: GNOME `Ctrl+Shift+Alt+R` (grava WebM), macOS `Cmd+Shift+5`, Windows `Win+Alt+R`.
- **Resolução:** 1920×1080, 30 fps, MP4 (H.264). No OBS: Configurações → Saída → Formato `mp4`; Vídeo → Base e Saída 1920×1080.
- **Navegador:** Chrome numa janela limpa (perfil sem extensões e sem favoritos na barra). **Zoom 125%** (`Ctrl` + `+` duas vezes a partir de 100% dá 110% → 125%). O quadro (shot 5) em **100%** e **F11**: ele tem 1280×720 fixos.
- **Barra de URL:** esconder com **F11** em todos os shots, menos 1 e 2, onde a rota ajuda a contar a história. Em vez de digitar URL ao vivo, deixe as abas abertas na ordem dos clipes e troque com `Ctrl+Tab`.
- **Cursor:** visível e grande. GNOME: Configurações → Acessibilidade → Tamanho do cursor; macOS: Acessibilidade → Tela → Ponteiro. No OBS, "Capturar cursor" ligado. Mova devagar e pare o cursor em cima do que a narração cita.
- **Legibilidade:** rolagem lenta (roda do mouse, nunca arrastar a barra). Antes de clicar, pause 1 s. Feche notificações (modo Não perturbe) e oculte o selo "N" do Next: grave no site publicado, não no `npm run dev`.
- **Áudio:** narre depois, por cima do vídeo montado (microfone de headset, sala silenciosa). Mais fácil do que acertar fala e clique juntos. Sem trilha sonora.
- **Montagem:** qualquer editor (Kdenlive, Shotcut, CapCut, iMovie). Cortes secos, sem transições. Legendas embutidas com a narração: o vídeo precisa funcionar **sem som** no palco.

## 3. Estado necessário antes de gravar

- [ ] **Site publicado** (`https://tutor-digital-hackia.vercel.app`) respondendo com banco e IA reais, e com o último deploy, que já inclui os slides com desenhos (T31). Sem deploy: `npm run dev` em `web/` com `.env` real, aceitando o selo "N" do Next no canto.
- [ ] **Aula de Meiose da Ana** `90000000-…-0001` em **Material disponível**: tópicos, resumo, slides, exercícios e transcrição. Confira com `node docs/video/capturar-shots.mjs` (ver §6).
- [ ] **Limpar as aulas de teste da Ana** no banco, porque aparecem em `/minhas-aulas` no shot 3: "T30 teste gatilho inline - frações", "Mitose (T28 smoke)" e uma "meiose" em **Falhou** (vistas em 28/11). Apague essas linhas ou mude o `aluno_id` delas no Supabase. Mantenha "Fotossíntese" e "Gráfico da parábola" se quiser a lista cheia.
- [ ] **Marcar aula funcionando** (shots 2–4): `GOOGLE_CALENDAR_*` no ambiente do site e o gatilho do preparador (T30) ativo. Faça um teste antes de gravar: a aula precisa chegar a **Preparada** com link do Meet em menos de 1 min. Se ficar em **Agendada**, rode o preparador na mão: `curl -X POST https://tutor-digital-hackia.vercel.app/api/workers/preparador -H "authorization: Bearer $CRON_SECRET"` (em `npm run dev` não precisa do cabeçalho).
- [ ] **Chave de IA** ativa no site, para a conversa com a aula (shot 8) responder em streaming. Faça a pergunta uma vez antes, para aquecer.
- [ ] **Sessão de responsável** para o shot 9: do número do responsável cadastrado (o seed usa números fictícios; troque pelo chip reserva do time), envie **acesso** ao WhatsApp do tutor, abra o link recebido e clique **Entrar**. O link vale 24 h e é de uso único: faça isso logo antes de gravar o clipe D.
- [ ] *(Opcional, shot 10)* WhatsApp worker rodando (`npm start --prefix whatsapp`) e uma revisão espaçada já enviada. Ela só sai 48 h depois de uma aula concluída, então hoje só dá forçando no banco (fila `whatsapp_envios`) ou com um print montado da conversa. **Se for print montado, a legenda diz "simulação".**

## 4. Onde salvar

- **Arquivo final:** `docs/video/demo-reserva.mp4` (local, **fora do git**: vídeo pesado não vai para o repositório). Cópia no Google Drive do time com "qualquer pessoa com o link pode ver" e um link não listado no YouTube.
- **Link:** colar no `docs/SUBMISSAO.md`, seção 8 ("Vídeo de reserva", hoje [PENDENTE]) e no `README.md`.
- **Prints de apoio:** `docs/video/shots/*.png` (gerados pelo script do §6). Servem de plano C se até o vídeo falhar.

## 5. Uso no palco

- Antes das 16h30: o vídeo **baixado no notebook** (não depender do Drive nem do YouTube com a internet do evento), aberto numa aba própria do navegador ou no VLC, **parado no primeiro quadro**. Ordem das abas: demo ao vivo → vídeo → slides.
- **Quando trocar:** se o tutor não entrar no Meet em ~15 s ou a voz não responder, quem clica diz "vamos mostrar a gravação da mesma aula" e dá play. Não tente depurar no palco.
- **Tela cheia** (F no VLC; duplo clique no player do navegador). **Som baixo ou mudo:** quem apresenta narra por cima ao vivo, e as legendas cobrem o resto. O áudio gravado é reserva se a sala tiver caixa de som boa.
- O vídeo tem 90 s, o mesmo tempo da demo ao vivo: o resto do pitch não muda.

## 6. Captura automática dos prints (opcional)

`docs/video/capturar-shots.mjs` abre o Chromium que o Playwright já deixou em `~/.cache/ms-playwright`, entra como a Ana (cookie) e salva PNGs 1920×1080 (zoom 125%) em `docs/video/shots/`. Não instala nada: usa o protocolo DevTools com o `WebSocket` do Node 22.

```bash
node docs/video/capturar-shots.mjs                                                   # site local
BASE=https://tutor-digital-hackia.vercel.app node docs/video/capturar-shots.mjs     # site publicado
CHROME=/usr/bin/google-chrome node docs/video/capturar-shots.mjs                    # outro navegador
```

Telas: `01-entrar`, `02-aula-topo`, `03-aula-slides`, `04-marcar`, `05-minhas-aulas`, `06-quadro-meiose`, `07-progresso`. Use o script para conferir o estado antes de gravar (aula completa, slides com desenhos, sem aulas de teste na lista). Os passos com digitação e IA (shots 2, 3, 8) e o responsável continuam sendo gravados à mão.
