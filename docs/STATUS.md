# STATUS

> Leia antes de começar. Atualize ao terminar ou travar. Uma linha por evento no histórico, a mais recente em cima.

**Fase atual:** construção (código desde as 9h20 de 28/11)
**Track:** Educação
**Ideia em uma frase:** tutor digital de reforço que marca a aula, se prepara com o material da escola e entra no Google Meet para ensinar por voz, desenhando no quadro.

## Funciona agora
- Agente de voz no console (`cd agente && uv run agent.py console`): ouve pelo microfone e responde em português com a voz da ElevenLabs (V1).
- `web/` sobe com `npm run dev`; build e lint verdes
- `/quadro/teste` (visual de caderno manuscrito) e `/tutor/teste` funcionam isoladas, com eventos locais (BroadcastChannel). Testes da lógica: `node --test "web/tests/**/*.test.mjs"`
- `/quadro/<aula>` e `/tutor/<aula>` (aula ≠ `teste`) entram sozinhas na sala `aula_<aula>` do LiveKit (M3): o quadro assina o tópico `quadro`, o mascote publica o microfone e usa `estadoMascote`/`medirBoca` do `useSala`. Sem chaves ou sem rede, carregam sem erro na área 1280×720 e retentam em backoff. Ainda sem prova com sala real.
- Schema e dados fictícios do núcleo validados em Postgres 17. O seed inclui a aula entregue de meiose da Ana, com plano D08, transcrição, cinco artefatos, dúvidas e respostas.
- Supabase da demo com cinco migrações e seed aplicados pelo SQL Editor. As 20 tabelas têm RLS e a aula de meiose da Ana continua com 18 falas, cinco artefatos e duas dúvidas. As cinco versões constam no histórico da CLI e `supabase db push --dry-run` confirmou que o banco está em dia.
- `POST /api/agendar` usa o núcleo. Consentimento, conflito de horários, reenvio, cancelamento, remarcação e transições dos workers foram verificados com Postgres 17, PostgREST e Google Calendar simulado.
- A triagem de WhatsApp usa o cronograma e o agendamento do núcleo. A conversa e a fila de avisos passaram pelo teste da API com Postgres e Calendar simulado.
- A fila do WhatsApp prepara duas perguntas de revisão 48 horas após a aula. A API foi verificada com Postgres e PostgREST locais, incluindo deduplicação por aula e telefone, destinatário por idade e revogação de consentimento.
- O portal `/responsavel` usa convite de uso único e permite ver os filhos vinculados, progresso e materiais, dar consentimento e revogar. Os convites e resumos semanais foram verificados pela API do worker em Postgres e PostgREST locais.
- O agente publica `aula.alerta_responsavel`. O teste local com PostgREST confirmou que a fila de WhatsApp seleciona o responsável vinculado e a escola, envia apenas categoria e horário com a identificação do aluno e retira o aviso da fila após confirmação.

- **Site no ar: https://tutor-digital-hackia.vercel.app** (Vercel Hobby, projeto `tutor-digital-hackia`, banco e IA reais). Conferido em produção: login da Ana, aula de Meiose, conversa com a aula, token LiveKit; workers e `/api/chamada/*` devolvem 401 sem credencial.

## Em andamento
- T12+T13 workers preparador/pós-aula (Bruno/Claude)  · banco/seed do Meireles é pré-requisito das telas mostrarem dados

- **Banco real ATIVO** (28/11 ~13h40): migration+seed aplicados; `/entrar` lista Ana Lima/Caio Souza reais; LiveKit Cloud e Recall com chaves configuradas em `web/.env`. Faltam `GOOGLE_CALENDAR_*`.

- **QA/pentest T26** (28/11 ~14h): relatório em `docs/qa-pentest.md`. Achados 🔴 nas rotas do João (`/api/livekit/token` e `/api/chamada/*` abertas sem credencial, `/api/transcricao` e `/api/redacao/ocr` sem sessão) e `alertar_responsavel` não publica evento. Correções nossas em T29; as do João sinalizadas abaixo.

## Bloqueios / precisa de alguém
- Reconexão do quadro (João/voz): a D15 prevê o agente republicar `estado_completo` quando o participante `quadro` entra na sala, mas o agente ainda não envia esse evento. Sem ele, eventos publicados enquanto o quadro estava fora se perdem.
- Demo: ninguém deve abrir `/quadro/<aula>` ou `/tutor/<aula>` da aula da demo fora do bot — a identidade é fixa e o LiveKit derruba a conexão anterior (a M3 desacelera o ping-pong para ~30 s, não elimina). Para mostrar no projetor, usar `/aulas/<id>/sala`.
- Rive `.riv` do mascote pendente: só sai do editor do Rive (ferramenta visual), com o Marcello. As exportações SVG/PNG da M4 usam a reserva em SVG+CSS.
- **Deploy (T07):** `CHAMADA_CHAVE` e `CRON_SECRET` agora existem em produção, então quem chama `/api/chamada/*` no site publicado precisa do cabeçalho `x-chamada-chave` (valor com o Bruno). Falta `RECALL_WEBHOOK_SECRET` na Vercel: sem ele o webhook do Recall recusa. O cron do Hobby roda uma vez por dia; preparador e pós-aula precisam de gatilho na hora (T30, livre) ou de POST manual com `CRON_SECRET`. Redeploy é manual: `vercel deploy --prod` em `web/`.
- WhatsApp real da demo: vincular o chip reserva por QR Code, cadastrar números controlados pelo time e testar os envios no aparelho.
- Agendamento real da demo (N05): o OAuth do Calendar já foi validado fora do site e o e-mail de teste do time foi indicado. Falta confirmar as variáveis `GOOGLE_CALENDAR_*` no deploy da Vercel.
- Voz híbrida: falta `ELEVEN_API_KEY` (atenção: a opção 6 do `salvar-chave.sh` grava `ELEVENLABS_API_KEY`, que o plugin não lê) + `voice_id` escolhido + `brew install livekit-cli`. Sem a chave a V1 não fala. LiveKit Cloud só trava a partir da V6.
- (Resolvido 28/11) Meet: alguém admite o tutor na reunião.

## Próximo passo
- V1 (agente no console com voz) assim que `ELEVEN_API_KEY`, `voice_id` e `livekit-cli` existirem. Contratos já fechados na D08 e decisões da voz na D11.
- Criar conta LiveKit Cloud (opções 7 e 8) até a V6; URL pública (ngrok ou deploy) para as páginas e o webhook do Recall até a V7. Chip reserva para o WhatsApp.

## Histórico
- 28/11 · Meireles/Devin · N06 feita: duas perguntas de revisão por WhatsApp, com janela de 48 a 72 horas após a conclusão. Testes locais cobriram a fila da API, consultas simultâneas, o vínculo do responsável e a revogação. Recebimento no aparelho aguarda a validação do chip.
- 28/11 · Bruno/Devin-ui · T32 feita: site do aluno com abas fixas embaixo no celular (topo com item ativo no desktop), estados com esqueleto/ícone e detalhe técnico recolhido, capa com mascote na home, cartões de aula por matéria, passos visuais no marcar, tela da aula com capa em gradiente, índice fixo que segue a rolagem e chat ao lado no desktop (botão "Perguntar" flutuante no celular), progresso com números e barra de acerto, redação com nav e histórico com nota. Horários formatados em America/Sao_Paulo (no servidor UTC a aula das 15h aparecia 18:00). Conferido no Playwright em 390 e 1440 px; build, lint e 63 testes verdes.
- 28/11 · Meireles · N03-UI integrada ao portal: aceite, confirmação com escola pendente, resumo da semana e revogação. Build e ensaio HTTP com PostgREST simulado passaram. A validação no chip segue pendente.
- 28/11 · Meireles/Devin · N05: o site publicado respondeu e apresentou os alunos da demo. A validação do agendamento aguarda acesso à configuração da Vercel e um destinatário de teste.
- 28/11 · Bruno/Claude · T31 feita: slides de revisão renderizam em React (sem iframe, HTML da IA por allowlist sem atributos) e cada `data-desenho` usa o `<Quadro>` real recortado na área do elemento. Conferido em `/aulas/9000…0001` no banco real: título, 2 cromossomos, fluxo, fórmula TeX e texto. Conteúdo em texto livre continua como cartão. Pós-aula passa o conteúdo D15 adiante e ganhou `desenhos_novos` (mesmo schema/normalizador do preparador). tsc, build e 63 testes verdes.
- 28/11 · Meireles/Devin · Schema da demo comparado com Postgres 17 limpo. As cinco migrações já aplicadas foram registradas com `supabase migration repair --status applied`. Alerta da V16 verificado do agente até a fila local do WhatsApp.
- 28/11 · Marcello/Devin-frontend · M3 feita: `/quadro/<aula>` e `/tutor/<aula>` entram sozinhas em `aula_<aula>` pelo `useSala` (quadro só assina; mascote publica o mic, estado por `estadoMascote`, boca por `medirBoca`). Reentrada com backoff 1→30 s que só zera após 15 s estável (anti-ping-pong de identidade duplicada, achado do revisor). Teste novo da ponte LiveKit→redutor; 45 testes, build e lint verdes; sem prova com sala real nesta máquina. Pendente no agente: republicar `estado_completo` (D15).
- 28/11 · Marcello/Devin-frontend · M4 feita: seção "Mascote e quadro" no `web/DESIGN.md` (paleta com hex, tipografia, tabela dos 6 estados com gatilhos D08, legibilidade no Meet, faça/não faça) + `web/scripts/exportar-mascote.mjs` gerando 6 SVG (CSS embutido) e 3 PNG em `web/public/mascote/` sem pacote novo, offline e determinístico. Rive `.riv` pendente: Marcello no editor. Reexportar depois do M6 (`node web/scripts/exportar-mascote.mjs`) e conferir os hex do DESIGN.md.
- 28/11 · Meireles/Devin · N03 aplicada no Supabase da demo. Testes locais confirmaram isolamento por vínculo, aceite pelo site, revogação via WhatsApp com cancelamento de aulas futuras e remoção de materiais, e deduplicação do resumo de domingo.
- 28/11 · João/Devin · Google Calendar resolvido: cliente OAuth e refresh token da conta do João em `~/.hackathon.env` (`GOOGLE_CALENDAR_*`). Testado fora do site: renovou o token, criou um evento com link do Meet e apagou. O `agendar()` do site ainda não foi testado com essas chaves.
- 28/11 · Marcello/Claude · M5: visual do quadro refeito (papel pontilhado claro, Caveat/Patrick Hand/STIX Two via next/font, marca-texto e círculo/caixa/sublinhado à mão, setas curvas, nós e figuras em aquarela com rótulos de chamada, rotação leve). Contratos D15 e 7 tipos intactos; build, lint e testes verdes. Aviso ao Bruno (T19): quem usar `<Quadro>` põe `classesFontes` (de `src/quadro/fontes.ts`) num ancestral, importado de componente servidor.
- 28/11 · Meireles · T05 complementada: aula entregue de meiose no seed e colunas da D13 validadas em Postgres 17.
- 28/11 · João/Devin · V2 a V7, V9 e V12 escritas por quatro agentes e conferidas só por teste automático (agente: 49 testes; web: 35 testes, tipos e lint limpos). Sem prova real: medição de demora, interrupção, sala do LiveKit e bot do Recall. Contratos na D16. Calendar API ligada no projeto Google do João; falta o cliente OAuth.
- 28/11 · Bruno/Claude · T24+T25 feitas: workers com Vercel Cron 1min + CRON_SECRET, tentativas em `eventos.dados`, plano mínimo com roteiro; sessão obrigatória em conversa/exercícios/redação, modo demo cobre as APIs de IA.
- 28/11 · Bruno/Claude · T21+T22 feitas: modo demo sem banco (`demoSemBanco()`, dataset da Ana/meiose espelhando o seed, auto-login) e `docs/revisao-web.md` com 15 achados — 5 🔴: workers sem gatilho, marcar depende do Calendar, seed sem aula, rotas de IA fora do modo demo, vazamento sem sessão. Correções viraram T24/T25 (Bruno/Claude).
- 28/11 · Bruno/Devin-frontend · T23 feito: tema próprio inspirado no Teachy — `web/DESIGN.md` com a pesquisa real (Quicksand, azul/teal/amarelo, gradiente de marca), `globals.css` com tokens `--tutor-*` e utilitários `.cartao`/`.selo`/`.campo`/`.titulo-secao`/`.grad-tutor`, Quicksand via `next/font`, botões em pill, hero da próxima aula em gradiente, passos numerados em `/marcar`, seções em cards na tela da aula. tsc + build verdes (18 rotas).
- 28/11 · Bruno/Devin · T20 feito: `docs/pesquisa-mentoedu.md` — achados úteis para João (voz em cascata por turnos Deepgram→SSE→TTS = plano B sem LiveKit; eco por overlap léxico) e Marcello (shapes semânticas com refs relativas + golden tests; animação stroke-dashoffset; `text_to_match`). Mock de demo offline com SSE cronometrado.
- 28/11 · Meireles/Devin · implementação da N02 pronta: triagem, agendamento, cancelamento e remarcação, avisos por evento, lembrete e oferta de revisão com limites por contato.
- 28/11 · Meireles/Devin · implementação da N01 pronta: rota do site, consultas do núcleo e Google Calendar; workers usam a RPC atômica. Validação a dois canais depende da N02 e da configuração da demo.
- 28/11 · João/Devin · V1 feita: no console, o tutor cumprimentou e respondeu em voz a uma fala do João (10:02). Ainda sem medição de demora (V2) e sem teste de interrupção (V3).
- 28/11 · João/Devin · método da spec 10 virou tutoria guiada com base científica (escada de dicas, "eu faço, fazemos, você faz", revisão espaçada, modo guiado como padrão); plano ganhou campos opcionais na D08. Pendente com o time: revisão espaçada no WhatsApp (Meireles) e campos opcionais no preparador (Bruno).
- 28/11 · Meireles/Devin · T05 feito: seed com escola, duas turmas, consentimentos e cronograma. N01: migração com checagem de consentimento, janelas sem conflito e transição com publicação atômica em `eventos`; agendamento via Calendar em andamento.
- 28/11 · Marcello/Claude · M1 e M2: `/quadro/teste` (7 tipos, grade, máx. 6, roteiro, preferências; `?exemplo=0..2`) e `/tutor/teste` (mascote provisório em SVG, 6 estados, boca por `AnalyserNode`; `?estado=`). Ainda sem LiveKit (M3). Proposta de contrato D15 para o João. Aviso ao Bruno: a regra `turbopack.rules["*.css"]` do `next.config.ts` desliga os CSS Modules (as classes saem vazias); usei CSS global com prefixo.
- 28/11 · Bruno/Devin+Claude · T16 feito: tela da aula completa (tópicos com âncora no instante, resumo, slides em iframe sandbox, exercícios MC na hora + abertas corrigidas pela IA, transcrição filtrável, chat integrado) + `/progresso` com sugestão de próxima aula.
- 28/11 · Bruno/Claude · T12+T13 feitos: `POST /api/workers/{preparador,pos-aula}` processam a fila `eventos` (aula.agendada→preparada com plano por blocos D08; aula.concluida→entregue com 5 artefatos). `transicionarProvisorio` até o `transicionar` do núcleo existir.
- 28/11 · João/Devin · V1: `agente/agent.py` sobe no console, conecta no Realtime e transcreve em português; num teste de 15 s sem ninguém ao microfone, o barulho da sala cancelou todas as respostas, então a voz do tutor ainda não foi confirmada. Falta o João testar com fone. Voz feminina (Alice) ou masculina (Will) por `TUTOR_VOZ`. ElevenLabs no plano gratuito (10 mil caracteres/mês).
- 28/11 · Bruno/Devin · T17 feito: `<ConversaAula>` (streaming, para no meio, tolera SSE/JSON), `<BotaoMicrofone>` (MediaRecorder→revisão antes de enviar) e `POST /api/transcricao` (`gpt-4o-transcribe`, fetch nativo; 503 sem chave).
- 28/11 · Bruno/Claude · T14 feito: `POST /api/aulas/<id>/conversa` streaming texto puro via `gerarStream()` (novo `src/ia/stream.ts`, mesmo fallback de provedores), cita trecho/instante, fallbacks graciosos (aula inexistente, sem dados, IA fora).
- 28/11 · Devin · D08 (contratos entre frentes) e D11 (decisões da voz) fechados; spec 04 e desenho alinhados à D10/D11; meta de latência: <1,5 s P50 na sala própria, ~2,5 s no Meet.
- 28/11 · João/Claude · primeiro commit às 09:22; time convidado no GitHub. Plano da frente do João em `docs/frentes/joao-chamada-e-voz.md` (V1 a V13).
- 28/11 · Bruno/Devin · T18 feito: `CorretorRedacao` (TutorIA+Simulada, retry+fallback provado com TutorIA fora), `POST /api/redacao/{correcao,ocr}`, tela `/redacao` com foto de redação e resultado por competência.
- 28/11 · Bruno/Devin · T15 feito: site base — `/entrar` (cookie `aluno_id`), Início com próxima aula+Meet, `/marcar` (matéria→tema→horário), `/minhas-aulas`, `POST /api/agendar` temporário (D13).
- 28/11 · Bruno/Devin · T03 feito: adaptador `gerar()` em `web/src/ia/` (Claude → OpenAI → Ollama, retry 3x backoff+jitter, saída validada por zod). tsc e build verdes.
- 28/11 · Bruno/Devin · T02 feito: esqueleto Next.js 16 + Tailwind v4 + shadcn em `web/`; build e lint verdes. Cliente Supabase lazy em `web/src/lib/supabase.ts` (`supabaseServer`/`supabaseBrowser`). T03 (adaptador de IA) em andamento com Bruno/Claude. (D10): 6º ano ao 3º médio, forma de ensino (spec 10), planos e personalização (spec 11). Sonda de voz: OpenAI Realtime `gpt-realtime-2.1` dá o 1º texto em ~0,6 s e o 1º áudio próprio em ~0,9 s (3 falas cada, medido de João Pessoa). Falta medir ElevenLabs e a detecção de fim de fala.
- 28/11 · João/Claude · repositório criado vazio no GitHub (jvchaaves/hackia-brasil-2026, público, sem commits); o primeiro commit entra às 9h20. Specs do time no Drive, numa pasta por pessoa, com o guia "Leia primeiro" para cada um destrinchar a sua frente.
- 28/11 · João/Claude · equipe Devin configurada (D09): `/gerente` + 8 especialistas em `.devin/`; login feito, modelos fixados (Opus 5.5 high; QA em Sonnet 5.5), subagente `revisor` testado e funcionando.
- 28/11 · João/Claude · teste real no Meet: bot do Recall (`web_4_core`) mostrou câmera e compartilhamento de tela ao mesmo tempo; conta Recall criada (us-west-2), chave em `~/.hackathon.env`.
- 27/11 · João/Claude · mascote próprio no Rive (spec 09), câmera do tutor e identidade visual; frentes: Marcello (mascote + quadro), Meireles (núcleo + WhatsApp + responsável).
- 27/11 · João/Claude · Meet: reunião "Aberta" sem sala de espera (bot sem login); evento de teste criado no Calendar do João (hoje 21h). Lei para menores (LGPD art. 14 + ECA Digital) incorporada às specs.
- 27/11 · João/Claude · time (4, João líder) dividido por frente; deploy na Vercel + LiveKit Cloud; meta de demora < 1 s.
- 27/11 · João/Claude · escopo ampliado: tutor puxa conversa com contexto da semana, responsável (consentimento + resumo semanal), falhas (15 min, retomada, sala própria), segurança e "Meu progresso"; spec 08 criada.
- 27/11 · João/Claude · desenho do produto e specs dos 7 componentes escritos (rascunho).
- 27/11 · João/Claude · repositório local criado com specs-modelo e protocolo de sincronização.
