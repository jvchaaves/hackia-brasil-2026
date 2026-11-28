# DECISIONS

> Decisões que todo mundo (pessoas e agentes) precisa respeitar. Uma entrada por decisão, a mais recente em cima.
> Formato: **D## · data · quem**: decisão. _Por quê:_ … _Consequência:_ …

**D28 · 28/11 · Bruno via Devin**: a logo é a palavra "sapio", sem a coruja e sem acento (T47 de marca e T51).

- Na navegação, a marca é o lettering de `web/src/components/marca.tsx` (o de `559e08b`, sem o acento; pingo do "i" em urucum). O favicon, o `apple-icon` e os ícones do manifesto são o "s" do lettering em creme sobre tinta com um ponto urucum (`web/app/icon.svg`, `web/public/marca/icon-*.png`).
- O nome se escreve "Sapio" em todo texto visível, inclusive o `bot_name` padrão no Meet e a descrição do evento no Calendar.
- _Substitui_ a parte "coruja como marca" da D26. O cenário do mascote da D26 não muda, e a coruja continua como personagem (home, estados, 404, cartão do resumo, Meet).
- _Por quê:_ pedido do Bruno: a coruja como logo e favicon incomodava.

**D27 · 28/11 · João via Devin-backend**: o Sápio entra sozinho na aula (V20). Ninguém precisa admitir o bot.

- **Meet aberto:** `googleCalendar.criar` (`web/src/nucleo/calendario.ts`) cria o espaço pela Meet REST API (`POST https://meet.googleapis.com/v2/spaces` com `{"config":{"accessType":"OPEN","entryPointAccess":"ALL"}}`, em `web/src/nucleo/meet.ts`). O `meetingUri` vira `aulas.link` e vai no `location` e na `description` do evento, **sem `conferenceData`**. O token OAuth sai de **`GOOGLE_MEET_REFRESH_TOKEN`** (variável nova, escopo `meetings.space.created`), com o mesmo `GOOGLE_CALENDAR_CLIENT_ID/SECRET`. O retry é o `comRetry` da chamada: 3 tentativas em 429/5xx, com backoff e jitter. Sem o token, ou se a API falhar ou devolver uma URL que não é do Meet, o agendamento usa o Meet do Calendar como antes (com sala de espera) e registra um aviso no log. Ao ler um evento que já existe, o link sai primeiro do `location` (se for do Meet) e depois do `hangoutLink`.
- **Bot agendado:** `agendarBotDaAula(aula_id)` em `web/src/nucleo/bot.ts` usa a mesma lógica de `/api/chamada/entrar` (sem HTTP). Ela roda quando o preparador move a aula para `preparada` (`web/src/ia/preparador.ts`) e de novo na remarcação, com `substituir`. Ela exige o estado `preparada`, um link válido do Meet, o fim da aula ainda no futuro e `consentimento_valido`. `join_at` = `horario − 15 s`. Se faltarem menos de 10 min, o bot entra na hora, sem `join_at`. `bot_name` vem de `TUTOR_NOME` (padrão `Sápio`). A URL do mascote recebe `fundo=<cenario_da_disciplina>` (mesmo mapa da D26) além do `t` assinado.
- **Idempotência:** se já existe `recall_bot_id` com bot não final, nenhum bot novo é criado. Se o status não responde (erro diferente de 404), também não. A gravação é condicional (`recall_bot_id` ainda igual ao anterior). Quem perde a corrida tira o próprio bot. `cancelar` tira o bot agendado. Nada disso lança erro: o resultado vai para o log `[bot]`.
- _Consequência:_ a Vercel precisa de `GOOGLE_MEET_REFRESH_TOKEN` (o João passa ao Bruno), além de `RECALL_API_KEY`, `URL_PUBLICA` e `CHAMADA_CHAVE` (confira; sem `RECALL_API_KEY` o bot é simulado e sem `URL_PUBLICA` não é criado). Após confirmar um agendamento, o site (`/api/agendar`) e o WhatsApp (`/api/whatsapp`, N25) disparam o preparador com `after()`. O cron diário fica como recuperação.

**D26 · 28/11 · Marcello/Devin-frontend**: cenário do mascote pela aula e coruja como marca.

- **Evento novo no tópico `mascote`** (por cima da D08/D15): `{"tipo": "cenario", "fundo": "lousa|quadro_branco|projetor|biblioteca|nenhum"}`. `tipo` é obrigatório; o evento de estado `{"estado": ...}` não muda. Tipos e validação em `web/src/mascote/tipos.ts` (`validarEventoCenario`, `FUNDOS`). `/tutor/<aula>` troca o fundo com crossfade de 600 ms (na hora com menos estímulo); `?fundo=` vale até o primeiro evento.
- **Agente:** `cenario_da_disciplina(disciplina)` em `agente/ferramentas.py`: Matemática/Física/Química → `lousa`; Biologia/Ciências → `projetor`; Português/Redação/Literatura/História/Geografia/Filosofia/Sociologia/Inglês → `biblioteca`; outra → `quadro_branco` (sem acento e caixa). Publica (`Canal.cenario`) ao entrar na sala, quando a página do mascote entra/reconecta (0,5 s depois) e em `novo_tema` com outra disciplina. Ferramenta `mudar_cenario(fundo)` para a conversa trocar (redação → biblioteca, slide/gráfico → projetor). A troca vai para o log da aula como `{"evento": "cenario"}` (não vai ao banco).
- **Marca:** a coruja é a logo (círculo + "Sapio" em texto) na nav, no cartão do resumo, no favicon e nos ícones; urucum `#EA6A2F` é cor de destaque. Substitui a parte "coruja é personagem, não logo" de `559e08b` (`web/DESIGN.md`, "Marca").

**D25 · 28/11 · Bruno/Devin-frontend**: cartão de resumo da aula em imagem, para o WhatsApp.

- Página `/aulas/<id>/resumo-imagem`, cartão fixo **1080×1350** no canto 0,0: tema, matéria e data, 3 a 5 tópicos, até 3 miniaturas das folhas mais densas do quadro, a próxima tarefa (enunciado do 1º exercício, sem gabarito; senão o 1º ponto de atenção) e o link do caderno. Sem nome, nota ou acerto.
- Acesso: sessão do aluno (dono + `entregue`, igual ao caderno) **ou** `?t=<assinatura>` com o papel novo `resumo` da `web/src/chamada/assinatura.ts` e a `CHAMADA_CHAVE`. Fórmula: `segredo = HMAC-SHA256(CHAMADA_CHAVE, "pagina-sala")`, `t = <expira>.<base64url(HMAC-SHA256(segredo, "<aula_id>.resumo.<expira>"))>`; `expira` em segundos unix, no máximo agora + 30 min (`assinarResumo`). Com `t` na URL, o cookie não vale; sem `CHAMADA_CHAVE`, `t` nunca vale.
- Worker do WhatsApp (Meireles, não implementado): depois de `aula.entregue`, abre `URL_PUBLICA/aulas/<id>/resumo-imagem?t=...` no Chrome do whatsapp-web.js com viewport 1080×1350, espera o load, confere que existe `[data-cartao-resumo]` (em erro ou recusa a página mostra `[data-cartao-estado]` e não deve ser enviada), tira o screenshot e envia como imagem ao aluno ou ao responsável, conforme o consentimento e a idade (spec 08).
- O aluno baixa o mesmo cartão em JPEG no navegador, pelo botão "Baixar imagem do resumo" (no caderno e no cartão), sem dependência nova (SVG foreignObject → canvas). `?embutido=1` mostra só o cartão para a sessão do aluno, e o caderno usa esse modo num iframe. Sem banco, a página mostra a aula demo de meiose.

**D24 · 28/11 · Meireles**: a triagem do WhatsApp aceita uma resposta como “Pode ser amanhã às 19h” para confirmar uma das opções oferecidas.

- Hora e data são avaliadas no fuso da escola. A confirmação por texto precisa identificar um único horário oferecido. Se faltar precisão, o tutor pede para esclarecer. O número da opção continua disponível como atalho.
- A triagem ignora caixa, acentos e pontuação de conversa ao interpretar respostas. Separadores e sinais de números, datas e horas são preservados para distinguir escolhas válidas de entradas incompletas ou ambíguas.

**D23 · 28/11 · Meireles**: o teste do worker com uma conta pessoal usa modo explícito e backend local.

- O modo de teste exige um número de teste autorizado e um prefixo exclusivo. A fila de avisos fica desativada e o envio de respostas depende de uma flag separada.
- A sessão do teste usa perfil isolado. Ao terminar, remova o aparelho vinculado no celular.

**D22 · 28/11 · Meireles**: a confirmação da transcrição pertence à sessão atual do agente.

- Ao entrar numa sala vinculada a uma aula, o agente registra seu UUID de sessão em `iniciar_sessao_transcricao(p_aula_id, p_sessao_id)`. A RPC devolve o plano e o progresso persistidos. Quando há um último bloco concluído no roteiro, o agente orienta a retomada pelo bloco seguinte.
- Uma nova sessão ou a transição para `interrompida` invalida a confirmação anterior. A RPC `finalizar_transcricao(p_aula_id, p_sessao_id)` aceita só a sessão vigente após o agente esvaziar sua fila de gravação. As falas já persistidas permanecem disponíveis para o pós-aula e a nova sessão continua a sequência de tempos da transcrição.
- A migração precede a atualização do agente. O pós-aula continua exigindo `aula.concluida` e a confirmação vigente.

**D21 · 28/11 · Meireles**: a fila do pós-aula exige `aula.concluida` e confirmação da persistência da transcrição.

- Ao encerrar sua fila de gravação com sucesso, o agente confirma a transcrição no Supabase pela RPC definida na D22. A confirmação grava `aulas.transcricao_finalizada_em` e recupera eventos que haviam esgotado as tentativas por falta de transcrição.
- Com `URL_PUBLICA` e `CRON_SECRET` no agente, ele solicita `POST /api/workers/pos-aula` com `Authorization: Bearer <CRON_SECRET>` e `Prefer: respond-async`. O webhook e o cron também consultam a mesma fila. A confirmação pode chegar antes ou depois da conclusão, e as aulas em espera não gastam tentativas.
- A entrega grava os cinco artefatos e a transição para `entregue` na mesma transação, com consentimento vigente.

**D21 · 28/11 · João**: na demo, a redação do aluno vai ao TutorIA por http (o serviço não tem TLS). Limitação aceita e declarada; o servidor só registra um aviso, sem o texto.
_Consequência:_ a rota `POST /api/aulas/<id>/redacao` não recusa mais `corretor_sem_tls`. Fora da demo, pôr https na frente do TutorIA.

**D20 · 28/11 · João via Claude (código do Devin)**: contrato da prova ou lista enviada durante a aula (V17).
_Por quê:_ o site e o agente de voz se encontram no canal de dados da sala; sem contrato fixo, um quebra o outro.
_Consequência:_

- `POST /api/aulas/<id>/material`, multipart, campo `arquivo` (PDF, PNG, JPEG ou WEBP, até 10 MB, tipo conferido pelos bytes). Responde `{ok, id, titulo, disciplina?, questoes, entregue}`. Só Claude e OpenAI leem anexo; com apenas o Ollama disponível, responde 503. O arquivo não é guardado.
- O adaptador de IA ganhou `anexos` em `gerar()` e `aceitaAnexos` no provedor; o fallback pula quem não lê arquivo.
- O texto extraído vai para `eventos` com tipo `aula.material_enviado` (`dados`: id, titulo, disciplina?, questoes). Nenhum worker consome esse tipo.
- O servidor entrega na sala `aula_<id>` (modo demo: também `aula_demo`) por `sendData`, entrega confiável, tópico `material`, em pacotes JSON de até 12 KB: `{tipo:"material", id, parte, total, titulo, questoes:[{numero, enunciado, alternativas?, tem_figura}]}`. Sala fechada não é erro: `entregue: false`.
- O agente (`agente/material.py`) só aceita pacotes do servidor (sem participante), junta as partes por `id`, avisa o tutor com `generate_reply` e ganha a ferramenta `ver_material(numero?)`. O tutor resolve uma questão por vez com a escada de dicas, sem dar a resposta.

**D19 · 28/11 · Meireles**: a revisão espaçada da spec 10 começa 48 horas após o evento `aula.concluida`. O WhatsApp prepara duas perguntas com a aula disponível, deduplicadas por aula e telefone, com prazo de envio de 24 horas.
_Consequência:_ o envio usa o consentimento vigente e o roteamento por idade da spec 08. O worker reaproveita perguntas do plano e do pós-aula, sem incluir respostas, e usa perguntas abertas sobre o tema quando faltam perguntas específicas.

**D18 · 28/11 · Devin (gerente) via revisor**: comportamento das páginas do bot `/quadro/<aula>` e `/tutor/<aula>` na sala do LiveKit (M3).
_Por quê:_ o agente e o time precisam saber como essas páginas se comportam sem instrução manual.
_Consequência:_

- Só a aula `teste` fica fora do LiveKit (`usaSala` em `web/src/quadro/canal-livekit.ts`); qualquer outra entra sozinha em `aula_<aula>` pelo `useSala`, pedindo o próprio token (D16).
- Depois de erro ou queda, as páginas tentam entrar de novo para sempre: espera de 1 s, 2 s, 4 s… até 30 s (mais até 20% de jitter). O contador só zera após 15 s conectado, então duas abas com a mesma identidade (`quadro-<aula>`/`mascote-<aula>`) desaceleram o ping-pong em vez de girar a ~1 Hz — mas ninguém deve abrir essas páginas fora do bot na demo.
- A cada entrada do participante `quadro` na sala, o agente republica o `estado_completo` (D15) da folha em foco. O caderno aplica essa foto e preserva as outras folhas que já recebeu. O histórico completo vem dos eventos gravados.

**D17 · 28/11 · Meireles**: o contato do responsável cadastrado pela escola recebe um link de uso único pelo WhatsApp para entrar em `/responsavel`. A sessão usa um token aleatório em cookie HttpOnly próprio, com validade de sete dias e somente o hash guardado no Supabase. O servidor confere `responsaveis_alunos` em todas as leituras e alterações.
_Consequência:_ o site registra aceite e revogação no núcleo. A palavra `cancelar` enviada sozinha pelo responsável inicia a confirmação da revogação. O worker de WhatsApp usa `WHATSAPP_SITE_URL` nos links e entrega o resumo de domingo uma vez por vínculo e semana de Brasília.

**D16 · 28/11 · Meireles**: o processo Node de WhatsApp usa `whatsapp-web.js` atrás de `CanalMensagem`. O processo envia mensagens e encaminha entradas para as rotas server-side `/api/whatsapp`, com token de serviço.
_Consequência:_ as rotas chamam o núcleo para agendar e guardam a conversa e os envios no Supabase. O consumo do WhatsApp tem controle próprio e pode coexistir com os workers da D08. Alertas da spec 04 podem publicar `aula.alerta_responsavel` com `aula_id` e `dados.tipo`; o texto da aula fica fora da mensagem.

**D16 · 28/11 · João via Devin**: contratos da chamada e voz depois da implementação (V2 a V7, V9, V12).
_Por quê:_ os agentes implementaram a D08/D11 e apareceram detalhes que outras frentes usam.
_Consequência:_

- **Token (`POST /api/livekit/token`):** `aula_id` segue `^[A-Za-z0-9_-]{1,64}$`; todo token leva `attributes: {papel}`; erros `{erro, mensagem}` com 400, 503 (`livekit_nao_configurado`) e 500. As páginas `/tutor/<aula>` e `/quadro/<aula>` **pedem o próprio token** ao carregar (hook `useSala` em `web/src/sala/`); a URL que vai para o Recall não leva token, porque o bot agendado entraria com token vencido. A rota fica aberta na demo.
- **Quem o agente ouve:** `aluno`, senão `mascote`, nunca `quadro`, pelo atributo `papel`. A sessão não fecha quando esse participante sai.
- **Rotas da chamada:** `POST /api/chamada/entrar {aula_id, meeting_url?, join_at?}` → `{ok, bot_id, status}`; `POST /api/chamada/sair {bot_id | aula_id}`; `GET /api/chamada/status?bot_id=`; protegidas por `x-chamada-chave` quando `CHAMADA_CHAVE` existe. Webhook em `/api/chamada/webhook/recall`: `in_call_*` → `em_andamento` (passando por `aguardando_aluno`), `call_ended`/`done` → `concluida`, `fatal` → `falhou`. O bot é criado sem gravação no Recall (`recording_config.retention: null`).
- **Ferramentas do agente:** `registrar_checagem(pergunta, resultado: certa|parcial|errada, dicas_usadas, nota)` substitui o `registrar_duvida` da spec 04; `mostrar_roteiro(passos, atual)` (atual começa em zero); `mudar_modo(guiado|socratico|explicativo)`; `alertar_responsavel(tipo: sofrimento|autolesao|violencia, trecho)`. `consultar_material` não foi feita. Por enquanto as ferramentas e a transcrição gravam em `agente/logs/` (fora do git), não no banco.
- **Voz:** `ELEVEN_API_KEYS` (lista separada por vírgula) faz rodízio entre contas da ElevenLabs; acabando todas, o tutor fala com `gpt-4o-mini-tts` da OpenAI. `TUTOR_ABORDAGEM=hibrida|openai` troca para a voz do próprio Realtime.
- **Variáveis novas (falta pôr no `.env.example`):** `ELEVEN_API_KEYS`, `ELEVEN_API_KEY`, `TUTOR_ABORDAGEM`, `TUTOR_PLANO`, `TUTOR_PREFERENCIAS`, `TUTOR_VOZ`, `TUTOR_MODO`, `TUTOR_ALUNO`, `URL_PUBLICA`, `RECALL_WEBHOOK_SECRET`, `CHAMADA_CHAVE`, `TUTOR_NOME`, `PRESENCA`.
- **Pendente com o Bruno (preparador):** o plano real gera `desenho_previsto.conteudo` como texto livre e fala em Mermaid; a D15 pede objeto por tipo. O prompt do tutor aceita os dois. Faltam no plano `tema`, `disciplina`, `serie` e `modo`.

**D15 · 28/11 · Marcello (confirmada pelo João via Devin, 28/11)**: detalhe dos eventos do quadro e do mascote, por cima da D08. Implementado e testado em `/quadro/teste` e `/tutor/teste`; tipos em `web/src/quadro/tipos.ts` e `web/src/mascote/tipos.ts`.
- **`area`** (grade 1280×720): `topo` (faixa do título) · células `sup_esq sup_centro sup_dir inf_esq inf_centro inf_dir` · faixas `esquerda centro direita` (coluna inteira) e `superior inferior` (linha inteira). Sem `area`: título vai para `topo`, o resto ocupa a primeira célula livre. Área ocupada: o novo substitui o antigo. Mesmo `id`: substitui. Mais de 6 elementos: some o mais antigo (o título fica). Seta e destaque somem junto com o alvo.
- **`conteudo` por tipo:** `titulo {texto}` · `texto {itens[] | texto}` (até 4 itens curtos) · `formula {tex, legenda?}` · `grafico_funcao {expressao: "x^2 - 4", x?: [min,max], y?: [min,max], pontos?: [{x,y,rotulo?}], rotulo?}` · `diagrama {forma: fluxo|ciclo|mapa, nos: [{id,texto}], ligacoes?: [{de,para,rotulo?}]}` (JSON próprio, sem Mermaid) · `figura {peca: celula|cromossomo|triangulo|atomo|fracao, rotulos?, legenda?, partes?, pintadas?}` · `seta {de, para, rotulo?}` · `destaque {alvo, estilo?: circulo|caixa|sublinhado}`.
- **`destacar`:** `{"tipo":"destacar","id":"<alvo>","estilo"?:...}`.
- **Opcionais novos no tópico `quadro`:** `seq` (o mesmo de `quadro_eventos`; o quadro ignora repetidos), `remover {ids}`, `roteiro {passos, atual}` (preferência `roteiro_visivel`), `preferencias {menos_estimulo?, texto_ampliado?}`, `estado_completo {elementos, roteiro?, preferencias?}` (republicado quando o quadro entra ou reconecta).
- **Mascote:** aceita `{"estado": ...}` da D08. A boca vem da faixa de áudio do agente na própria página.
_Por quê:_ a D08 fixou envelope e canal, mas não os nomes de área nem o conteúdo de cada tipo, e o prompt do agente precisa deles.
_Consequência:_ o João usa estes nomes nas ferramentas `desenhar`/`destacar` (V9). Mudança só com nova entrada aqui.

**D14 · 28/11 · Meireles**: o núcleo da spec 01 fica em `supabase/migrations/` e `web/src/nucleo/`.
_Consequência:_ as relações usam UUIDs e chaves `<entidade>_id`. Consumidores chamam as RPCs do Supabase `transicionar(aula_id, novo)` e `consentimento_valido(aluno_id)` com esses nomes de argumentos. A transição e a inserção de `eventos` são atômicas. Persistimos horários da aula com fuso (`aulas.horario`, `timestamptz`), com janelas de 30 minutos e calendário da turma em `America/Sao_Paulo`. O núcleo usa `aulas.link` e `aulas.calendar_event_id` para o Meet. A rota existente `POST /api/agendar` passa a chamar o núcleo, preservando os formatos de entrada e saída da D13. As operações com dados de alunos passam pelo servidor até que as regras de acesso do site sejam ligadas à autenticação.
- Os workers podem passar `anterior` e `novo_plano` à RPC `transicionar`. Com `anterior`, a RPC retorna sem transicionar se outro processo já mudou o estado. Um plano pode ser gravado junto com a transição para `preparada`.
- O núcleo atualiza o calendário no cancelamento e na remarcação. Após confirmar a atualização no calendário, a remarcação publica `aula.remarcada` com o horário anterior, o novo horário e `recall_bot_id` para o orquestrador da D11.

**D11 · 28/11 · João via Devin**: decisões operacionais da chamada e voz. A D00 fica confirmada (plugins do LiveKit direto no caminho de voz, fora do adaptador de IA de texto).
_Por quê:_ era a última decisão pendente e as demais travavam a V1; João delegou o fechamento.
_Consequência:_

- Agente usa o **plugin OpenAI** com chave própria: `openai.realtime.RealtimeModel(model="gpt-realtime-2.1", modalities=["text"])`. Não usa LiveKit Inference — a V1 roda sem o projeto LiveKit Cloud.
- **Dispatch automático**: o agente entra sem `agent_name`, em toda sala nova; o orquestrador não chama CreateDispatch.
- TTS: `elevenlabs.TTS(model="eleven_flash_v2_5", voice_id=...)`. **A voz é escolha do aluno** (João, 28/11): `alunos.preferencias.voz` ∈ `feminina` (Alice, `Xb7hH8MSUJpSbSDYk0k2`) | `masculina` (Will, `bIHbv24MWmeRgasZH58o`); padrão `feminina`. Sem banco, o agente lê `TUTOR_VOZ`. A chave vai em `ELEVEN_API_KEY` (o plugin lê esse nome); o `.env` guarda também `ELEVENLABS_API_KEY`, com o mesmo valor.
- Turn detection: `semantic_vad` com `eagerness="high"` e `interrupt_response=True`. A preferência `mais_tempo` (spec 10) troca para `eagerness="low"`. `input_audio_transcription` ligado — é ele que alimenta `aula_transcricao` com a fala do aluno.
- Orquestrador cria o bot do Recall **agendado** (`join_at` = horário da aula −15 s) quando a aula vira `preparada`. Aula remarcada → recria o bot. Sem cron nem polling.
- **Aluno sai do Meet:** participant-leave → aula vai para `interrompida` e o agente aguarda; 3 minutos sem volta → `PresencaNaChamada.sair()` e oferta de remarcar no WhatsApp.
- Identidade do aluno na sala: "quem publica a track de mic é o aluno" — no Meet é a página do mascote republicando o áudio da reunião; na sala própria é o navegador do aluno. Mesmo comportamento nos dois caminhos.
- Meta de latência ajustada aos números medidos: **< 1,5 s P50 / < 2 s P90** até a primeira sílaba na sala própria, **< 2,5 s** pelo Meet; parada na interrupção < 0,5 s. Substitui o "< 1 s" do desenho §9 e da D06.

**D08 · 28/11 · João via Devin**: contratos entre frentes, fechados.
_Por quê:_ os contratos eram pré-requisito das frentes se encontrarem sem quebrar; estavam pendentes desde as 9h20.
_Consequência:_

- **Eventos do quadro** (voz ↔ Marcello): canal de dados da sala LiveKit, topic `quadro`, entrega `reliable`. Payloads: `{"tipo":"desenhar","elementos":[{"id","tipo","conteudo","area"}]}` · `{"tipo":"limpar_quadro"}` · `{"tipo":"destacar","id"}`. O `tipo` do elemento é um dos sete da spec 05; `area` é a grade do quadro, não pixel. Persistência assíncrona em `quadro_eventos` (aula_id, seq, payload, criado_em), fora do caminho da fala.
- **Estado do mascote** (voz ↔ Marcello): mesmo canal, topic `mascote`: `{"estado":"parado|ouvindo|pensando|falando|comemorando|cuidado"}`. O agente publica nos eventos de turno: aluno começa a falar → `ouvindo`; aluno termina → `pensando`; tutor começa → `falando`; acerto em checagem → `comemorando`; `alertar_responsavel` → `cuidado`.
- **Plano da aula** (`aulas.plano`, Bruno ↔ João): os campos da spec 03, e por bloco `{bloco_id, passo(1–6), explicacao, desenho_previsto:{tipo,conteudo,area}, checagem:{pergunta,resposta_esperada,erros_comuns}}`; mais `contexto_agente` (string pronta para o prompt) e `preferencias` (lista da spec 10). Campos **opcionais** da tutoria guiada (spec 10, 28/11), que não quebram o preparador já pronto: `checagem.dicas` (três degraus) e `pratica:{resolvido, guiado, sozinho}`; se faltarem, o agente gera na hora.
- **Núcleo ↔ chamada** (Meireles ↔ João): `aula_transcricao` é **uma linha por fala** `{aula_id, quem:aluno|tutor, texto, instante_ms, criado_em}`; `aulas.progresso` = `{bloco_id, instante_s, atualizado_em}`; `transicionar(aula_id, novo)` valida pelo mapa e publica `aula.<novo>`; `consentimento_valido(aluno_id)` é chamada antes de criar o bot; colunas `aulas.recall_bot_id`, `aulas.livekit_room`, `aulas.sala` (`meet`|`propria`).
- **Token LiveKit:** `POST /api/livekit/token` com `{aula_id, papel: mascote|quadro|aluno}` → `{token, url}`. Sala = `aula_<id>`; `canPublish` para mascote e aluno, subscribe-only para o quadro. Dono: backend (`web/app/api/livekit/`).
- **Artefatos e workers** (Bruno ↔ núcleo): `aula_artefatos.tipo` ∈ `topicos | resumo | exercicios | slides | pontos_de_atencao`; preparador consome `aula.agendada`, pós-aula consome `aula.concluida`, ambos da tabela `eventos` com `processado_em`; `CorretorRedacao` segue a D04.
- **Webhook Recall:** `POST /api/chamada/webhook/recall`, um endpoint por ambiente configurado no dashboard (us-west-2). Verifica a assinatura, vincula o evento ao bot atual e persiste a transição antes do 2xx, com meta de resposta em menos de 15 s. Em falha de persistência ou encerramento recebido antes da entrada, devolve 503 para permitir o reenvio do Recall. A geração dos materiais continua assíncrona.

**D13 · 28/11 · Bruno/Devin**: convenções do site base (T15). Sessão demo = cookie httpOnly `aluno_id`, gerenciado por `src/lib/sessao.ts` e `src/lib/acoes.ts` (`exigirAlunoId` → redirect `/entrar`). `POST /api/agendar` é TEMPORÁRIO (insert direto em `aulas` + evento `aula.agendada` best-effort) até existir o `agendar()` do núcleo; sem Calendar/Meet por enquanto (`aulas.link` fica null). Convenção de colunas assumida pelo front: FK `*_id`, `aulas.horario` timestamptz, `aulas.link`, `aulas.origem` ∈ `site|whatsapp|tutor`, `cronograma_itens.data` + `topico`, `consentimentos.aluno_id` + `valido_ate`. "Minhas aulas" fica em `/minhas-aulas`; `/aulas/<id>` é a tela da aula (T16).
_Por quê:_ registrar o que o front assumiu para o seed/núcleo do Meireles convergir nos mesmos nomes.
_Consequência:_ o seed usa estes nomes; divergência vira estado de erro legível na tela (não quebra).

**D10 · 28/11 · João**: escopo fechado. Público: do 6º ano do fundamental ao 3º do médio, todas as matérias; o assunto é o que o aluno ou a grade definir. Diferenciais: a chamada funcionando de verdade e a forma de ensino (spec 10), com preferências de aprendizagem para neurodivergentes, **sem campo de diagnóstico**. Planos Pro, Max, Ultra e Enterprise, com personalização por escola e por aluno (spec 11), sem cobrança integrada. No Meet, alguém admite o tutor.
_Por quê:_ conversa com o mentor; diagnóstico de menor é dado sensível (LGPD arts. 11 e 14).
_Consequência:_ o preparador monta o plano nos seis passos da spec 10; `alunos.preferencias` e `escolas.personalizacao` entram no núcleo; o primeiro teste de código é a voz.

**D09 · 28/11 · João/Claude**: equipe Devin no repositório. `/gerente` (skill em `.devin/skills/gerente/`) transforma a sessão do Devin em gerente: não escreve código, só planeja, reserva em `TASKS.md`, delega, confere e commita o que foi provado. Especialistas em `.devin/agents/`: `voz`, `frontend`, `backend`, `integracoes`, `ia`, `infra`, `qa` (só testes) e `revisor` (só lê e roda). Permissões do projeto em `.devin/config.json`.
_Por quê:_ o time ganhou o Devin Enterprise; um gerente que só delega e confere evita que agentes pisem nos arquivos uns dos outros.
_Consequência:_ especialistas não commitam; o gerente commita por tarefa. Dono nas tarefas: `<pessoa>/Devin-<especialista>`. Deploy, instalação de pacote e `gh` sempre pedem aprovação humana.

**D07 · 27/11 · João**: o tutor tem um mascote próprio, animado no Rive (conceito inspirado no Aidan da Sable, sem copiá-lo). Ele é a câmera do bot no Meet (página `/tutor/<aula>`, boca pelo volume da voz) e a identidade visual do produto. O Marcello desenha.
_Por quê:_ identidade forte e demo marcante, sem custo por minuto nem demora extra, ao contrário dos avatares pagos.
_Consequência:_ a câmera passa a ser uma página nossa ligada à sala do LiveKit (spec 09). Já confirmado na documentação do Recall: o áudio da página vira a voz do bot, e a página recebe o áudio da reunião. Câmera e tela juntas testadas num Meet real em 28/11: funcionam. Rive no runtime Canvas 2D, porque o bot não tem WebGL. O plano pago do Rive para exportar sem marca d'água é decisão do João.

**D06 · 27/11 · João**: tudo publicado: site, APIs, webhooks e quadro na Vercel; banco no Supabase; agente de voz no LiveKit Cloud; worker do WhatsApp num notebook do time (fallback: Railway ou Fly). Demora mínima, com meta de menos de 1 s até a primeira sílaba, medida por salto. Time de 4 dividido por frente (desenho, seção 9).
_Por quê:_ o time já tem conta na Vercel; a Vercel não roda o agente de voz nem o whatsapp-web.js.
_Consequência:_ contas LiveKit Cloud, Recall.ai e ElevenLabs; trocar a voz para a abordagem A só com o João vendo os números.

**D05 · 27/11 · João**: produto = tutor digital de reforço (track Educação). Site + chamada no Google Meet são o centro; WhatsApp (whatsapp-web.js) é facilitador; Telegram fica para depois.
_Por quê:_ funcionário digital que prepara a aula, entra na chamada e acompanha depois, em vez de chatbot.
_Consequência:_ desenho completo em `specs/2026-11-27-tutor-digital-design.md` e specs por peça em `specs/componentes/` (rascunho, aguardando aprovação).

**D04 · 27/11 · João/Claude**: TutorIA entra como API externa declarada no README; nada do código dele é copiado para o repositório.
_Por quê:_ o guia permite APIs declaradas; código privado pré-existente pode ser lido como trapaça.
_Consequência:_ adaptador `CorretorRedacao` com implementação TutorIA e uma simulada. Contrato: `POST $TUTORIA_URL/redacao/correcao` com `{essay_theme, essay_text | image_base64}`, chamado só pelo servidor (spec 07).

**D03 · 27/11 · João**: voz da chamada em arquitetura híbrida: OpenAI Realtime (`gpt-realtime-2.1`, só texto) ouve e pensa, ElevenLabs fala, LiveKit Agents orquestra, Recall.ai coloca o agente no Meet (áudio + quadro como compartilhamento de tela).
_Por quê:_ voz natural com atraso baixo e interrupção; a Media API oficial do Meet só recebe áudio e será desligada.
_Consequência:_ contas novas no Recall.ai e na ElevenLabs; Claude fica fora do caminho da fala (preparação, pós-aula, triagem, conversa com a aula).

**D02 · 27/11 · João**: provedores de IA disponíveis: Anthropic (Claude) e OpenAI, com Ollama local (`gemma4:e2b`, `qwen3:1.7b`) como plano B sem internet. Sem Gemini.
_Por quê:_ as duas chaves foram testadas com chamadas reais; o projeto do Gemini está sem crédito.
_Consequência:_ o adaptador de IA tem essas três implementações, nesta ordem de fallback.

**D01 · 27/11 · João**: nenhum código antes das 9h20 de 28/11; repositório no GitHub criado no dia.
_Por quê:_ regra do evento (a organização pode pedir o histórico de commits).
_Consequência:_ esta pasta fica sem `git init` até lá.

**D12 · 28/11 · Bruno/Devin**: stack consolidada — Next.js (App Router, TypeScript) na Vercel, Supabase (Postgres), Tailwind + shadcn/ui no site, npm como gerenciador.
_Por quê:_ só formaliza o que já estava decidido em D06 (Vercel/Supabase) e na spec 07 (Next.js); o esqueleto (T02) precisa disso para nascer.
_Consequência:_ qualquer lib fora disso exige entrada aqui antes de instalar.

(Os itens de contrato da frente do Bruno — `aula_artefatos.tipo` ∈ `topicos | resumo | exercicios | slides | pontos_de_atencao`, workers consumindo `aula.agendada`/`aula.concluida` da tabela `eventos` com `processado_em`, `CorretorRedacao` pela D04 — foram consolidados na D08 acima.)

**D00 · 27/11 · Claude (confirmada pelo João via D11, 28/11)**: a regra "nenhum SDK de IA fora do adaptador, fallback Claude → OpenAI → Ollama" do AGENTS.md vale para chamadas de texto (triagem, preparador, pós-aula, conversa com a aula). O caminho de voz ao vivo (spec 04) usa os plugins do LiveKit direto; ali o fallback é trocar a abordagem de voz, não cair para Ollama.
_Por quê:_ não existe Ollama em tempo real com interrupção; uma camada extra só atrapalharia a latência.

**D28 · 28/11 · Bruno/Devin**: o preparador volta a usar Claude (`claude-opus-5-5`) em produção. A Anthropic recusava o `PlanoIASchema` com 400 "compiled grammar is too large" (não retentável), então `claude.ts` repete o pedido sem `output_config.format` só nesse erro — o prompt já leva o esquema e o zod valida na saída.
_Por quê:_ sem a exceção, todo plano caía no OpenAI `gpt-5-mini` em silêncio (achado do e2e T43).
_Consequência:_ a geração de plano leva ~45-50 s no Claude; se estourar 120 s/3 tentativas cai no OpenAI. Para fixar OpenAI no pitch, `AI_PROVIDER=openai` na Vercel.
