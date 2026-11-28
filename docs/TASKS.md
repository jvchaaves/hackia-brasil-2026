# TASKS

> Reserve antes de codar: preencha **dono** e **arquivos**, mude o estado, commite e dê push.
> Estados: `livre` · `em andamento` · `bloqueado` · `feito`
> Dono = pessoa/ferramenta (ex.: `João/Claude`, `Maria/Cursor`).

| ID | Tarefa | Estado | Dono | Arquivos reservados | Prazo |
| --- | --- | --- | --- | --- | --- |
| V18 | Caderno contínuo, ilustração contextual, revisão imprimível e fluidez | em andamento (branch `quadro-caderno`, extensão V14) | João | `agente/{ferramentas,quadro_estado,tutor_prompt}.py`, `web/src/quadro/**`, `web/app/aulas/[id]/{caderno,sala}/**`, link na página da aula e testes relacionados | demo |
| V19 | Redação inédita no Meet: envio privado, TutorIA, grifo literal, revisão e link no chat | em andamento (`quadro-caderno`) | João | `web/app/{api/,}aulas/[id]/redacao/**`, `web/src/redacao/aula*`, `agente/{agent,redacao_aula}.py`, `web/app/api/chamada/redacao/**`, componentes de grifo e testes | demo |
| T01 | Criar repo no GitHub, primeiro commit com as specs, convidar o time | feito | João/Claude | `/` | 9h30 |
| T02 | Esqueleto da stack rodando localmente + `.env` copiado | feito | Bruno/Devin-frontend | `web/package.json`, `web/tsconfig.json`, `web/next.config.*`, `web/app/layout.tsx`, `web/app/page.tsx`, `web/src/lib/**`, `.env.example`, `web/tailwind*`, `web/components.json` | 9h50 |
| T03 | Adaptador de IA (Claude → OpenAI → Ollama) com retry | feito | Bruno/Claude | `web/src/ia/**`, `web/src/prompts/**` | 10h20 |
| T04 | Fluxo principal da demo, ponta a ponta (feio) — dividida em T12–T14 | dividida | Bruno | ver T12–T14 | 12h30 |
| T05 | Dados fictícios da demo e aula entregue de meiose | feito | Meireles/Devin | `supabase/seed.sql` | 11h30 |
| T06 | Interface da demo — dividida em T15–T18 | dividida | Bruno | ver T15–T18 | 14h30 |
| T07 | Deploy (Vercel) ou túnel (ngrok) testado | feito | Bruno/Devin | `web/vercel.json` | 15h00 |
| T08 | README para jurado (3 comandos) + declaração de ferramentas | feito | Bruno/Claude | `README.md` | 15h30 |
| T09 | Vídeo da demo (plano B) — roteiro pronto, falta gravar (humano) | em andamento | Bruno/Claude | `docs/VIDEO-ROTEIRO.md`, `docs/video/**` | 15h30 |
| T10 | Documento de submissão | feito | Bruno/Claude | `docs/SUBMISSAO.md` | 15h45 |
| T11 | Pitch: roteiro + ensaio com cronômetro | em andamento | Bruno/Claude | `docs/PITCH.md`, `docs/SUBMISSAO.md` | 16h15 |
| V1 | Agente mínimo no console: Realtime em texto + ElevenLabs, voz feminina ou masculina | feito | João/Devin | `agente/**` | 11h30 |
| V2–V4, V9, V10a | Agente: medição por fala, interrupção, troca híbrido/voz OpenAI por env, ferramentas (D08/D15), estado do mascote, transcrição em arquivo | código pronto, sem teste real | João/Devin-voz | `agente/agent.py`, `agente/medicao.py`, `agente/ferramentas.py`, `agente/transcricao.py`, `agente/tests/test_ferramentas.py` | 13h |
| V5, V12 | Prompt do tutor (tutoria guiada, spec 10), plano de exemplo de meiose, preferências, segurança | código pronto, sem teste real | João/Devin-ia | `agente/tutor_prompt.py`, `agente/preferencias.py`, `agente/planos/**`, `agente/tests/test_prompt.py` | 13h |
| V7, V10b | Orquestrador: `PresencaNaChamada` com Recall, rotas entrar/sair/status e webhook | código pronto, sem teste real | João/Devin-voz | `web/src/chamada/**`, `web/app/api/chamada/**`, `web/tests/chamada/**` | 13h |
| V6 | Token LiveKit (D08) e página de teste da sala | código pronto, sem teste real | João/Devin-frontend | `web/app/api/livekit/**`, `web/app/teste-sala/**`, `web/src/sala/**`, `web/tests/sala/**` | 13h |
| V14 | Aula dinâmica: plano como contexto, tutor entende referências ao quadro, outro tema na mesma chamada | em andamento | João/Devin-voz | `agente/tutor_prompt.py`, `agente/ferramentas.py`, `agente/agent.py`, `agente/quadro_estado.py`, `agente/tests/**` | 12h30 |
| V15 | Issues #1 e #2: token do LiveKit e rotas da chamada falham fechadas (sessão do aluno, assinatura para mascote/quadro, só Meet) | em andamento | João/Devin-voz | `web/app/api/livekit/**`, `web/app/api/chamada/**`, `web/src/chamada/**`, `web/src/sala/**`, `web/tests/chamada/**`, `web/tests/sala/**` | 12h30 |
| V16 | Issue #3: alerta ao responsável, transcrição e checagens vão para o banco (`eventos`, `aula_transcricao`) | em andamento | João/Devin-backend | `agente/banco.py`, `agente/tests/test_banco.py` | 12h30 |
| V8, V11, V13 | Aula no Meet de ponta a ponta, falhas e deploy do agente. Esperam as chaves do LiveKit Cloud e URL pública | bloqueado | João/Devin | — | 14h |
| T12 | Preparador: consome `aula.agendada`, gera `aulas.plano` (spec 03), transiciona para `preparada` | feito | Bruno/Claude | `web/src/ia/preparador*`, `web/src/prompts/preparador*`, `web/app/api/workers/preparador/**` | 11h00 |
| T13 | Pós-aula: consome `aula.concluida`, gera artefatos em `aula_artefatos`, transiciona `entregue` (spec 06) | feito | Bruno/Claude | `web/src/ia/pos-aula*`, `web/src/prompts/pos-aula*`, `web/app/api/workers/pos-aula/**` | 12h00 |
| T14 | Conversar com a aula: rota com streaming que cita trecho e instante (spec 07) | feito | Bruno/Claude | `web/app/api/aulas/[id]/conversa/**`, `web/src/prompts/conversa*` | 13h00 |
| T15 | Site base: login demo, Início, Marcar aula, Minhas aulas (spec 07) | feito | Bruno/Devin-frontend | `web/app/**` (menos `api/` e `aulas/**`), `web/src/components/**` | 12h30 |
| T16 | Tela da aula: tópicos, resumo, slides, exercícios interativos, transcrição + Meu progresso | feito | Bruno/Devin-frontend | `web/app/aulas/**` (menos `sala/`), `web/app/progresso/**` | 14h00 |
| T17 | Chat "conversar com a aula" no front + mic com `gpt-4o-transcribe` | feito | Bruno/Devin-frontend | `web/src/components/conversa/**`, `web/app/api/transcricao/**` | 14h00 |
| T18 | Redação: adaptador `CorretorRedacao` (TutorIA + Simulada) + rota e tela (D04, spec 07) | feito | Bruno/Devin-integracoes | `web/src/redacao/**`, `web/app/api/redacao/**`, `web/app/redacao/**` | 14h00 |
| T20 | Pesquisa: reverse-engineering mentoedu.vercel.app / repo morluto/rea — o que aproveitar | feito | Bruno/Devin | `docs/pesquisa-mentoedu.md` | 11h30 |
| T21 | Modo demo sem banco: dataset local + auto-login quando Supabase faltar (resiliência da demo) | feito | Bruno/Claude | `web/src/lib/demo/**`, `web/src/lib/dados.ts`, `web/src/lib/sessao.ts`, `web/src/lib/acoes.ts`, `web/src/components/aula/dados.ts`, `web/src/components/nav.tsx`, `web/app/entrar/**` | 12h00 |
| T22 | Revisão adversária do `web/` contra as specs (QA: bugs, contratos, estados de erro) | feito | Bruno/Claude | `docs/revisao-web.md` (só lê código) | 12h30 |
| T23 | UI/UX do site inspirado no Teachy: DESIGN.md + tema + passe visual nas telas | feito | Bruno/Devin-frontend | `web/DESIGN.md`, `web/app/globals.css`, `web/app/layout.tsx`, `web/app/page.tsx`, `web/app/marcar/**`, `web/app/minhas-aulas/**`, `web/app/aulas/**`, `web/app/progresso/**`, `web/app/redacao/**`, `web/src/components/**` (menos `nav.tsx`, `aula/dados.ts`) | 13h00 |
| T24 | Correções da revisão — workers: cron+auth, tentativas, evento venenoso, plano mínimo (rev #1,#9,#10,#11,#12,#13) | feito | Bruno/Claude | `vercel.json`, `web/app/api/workers/**`, `web/src/ia/workers.ts`, `web/src/ia/preparador.ts`, `web/src/ia/pos-aula.ts` | 13h00 |
| T25 | Correções da revisão — auth+dados: sessão nas rotas, modo demo nas APIs, redações, 22P02 (rev #4,#6,#7,#8,#14,#15) | feito | Bruno/Claude | `web/app/api/aulas/**`, `web/app/redacao/**`, `web/src/redacao/**`, `web/app/progresso/**`, `web/src/components/aula/dados.ts` | 13h00 |
| T26 | QA + pentest do repo inteiro (web, agente, supabase) — segunda rodada pós-correções | feito | Bruno/Devin-qa | `docs/qa-pentest.md` (só lê código) | 14h00 |
| T27 | Preparador: `desenho_previsto.conteudo` por tipo (D15) + tema/disciplina/serie/modo no plano (D16 pendente) | feito | Bruno/Claude | `web/src/ia/preparador.ts`, `web/src/prompts/preparador.ts` | 13h30 |
| T34 | Movimento e nav premium: hovers/microanimações no site do aluno, nav flutuante com vidro, indicador deslizante e menu do usuário, gráficos animados | feito | Bruno/Devin-ui | `web/app/globals.css`, `web/src/components/nav*.tsx`, `web/src/components/menu-usuario.tsx`, `web/src/components/ui/button.tsx`, `web/src/components/aula/indice.tsx`, `web/app/progresso/**` | 15h00 |
| T33 | Progresso como painel (filtros por matéria e período, métricas, gráficos SVG próprios) e histórico da Ana na demo | feito | Bruno/Devin-ui | `web/app/progresso/**`, `web/src/lib/demo/dados.ts` | 15h30 |
| T32 | UI/UX do site do aluno (home, marcar, minhas aulas, aula, progresso, redação, navegação) | feito | Bruno/Devin-ui | `web/app/globals.css`, `web/app/page.tsx`, `web/app/marcar/**`, `web/app/minhas-aulas/**`, `web/app/aulas/[id]/page.tsx`, `web/app/progresso/**`, `web/app/redacao/**`, `web/src/components/ui/button.tsx`, `web/src/components/aula-item.tsx` (novo), `web/src/components/aula/indice.tsx` (novo), `web/src/components/nav.tsx`, `web/src/components/nav-links.tsx` (novo), `web/src/components/estado.tsx`, `web/src/components/conversa/conversa.tsx`, `web/src/lib/tipos.ts` | 15h30 |
| T31 | Slides de revisão renderizam desenhos do quadro (elementos D15) em vez de texto | feito | Bruno/Claude | `web/src/components/aula/slides.tsx`, `web/src/components/aula/artefatos.ts`, `web/src/components/aula/desenho-slide.tsx` (novo), `web/src/ia/pos-aula.ts`, `web/src/prompts/pos-aula.ts` | 15h00 |
| T30 | Gatilho inline dos workers (deploy Hobby: cron só 1x/dia) — agendar→preparador, webhook Recall→pos-aula | feito | Bruno/Claude | `web/app/api/agendar/**`, `web/app/api/chamada/webhook/**`, `web/app/api/workers/**`, `web/src/ia/workers.ts` | 15h00 |
| T35 | Redação: folha ENEM pautada (30 linhas) com letra manuscrita ao vivo, contador de linhas, resultado e histórico no padrão do painel | em andamento | Bruno/Devin-ui | `web/app/redacao/**`, `web/app/layout.tsx` (só a fonte), `web/app/globals.css` | 15h30 |
| T19 | Sala própria `/aula/[id]/sala` (LiveKit no navegador) — coordenar com Marcello (specs 05/09) | feito | Bruno/Claude | `web/app/aulas/[id]/sala/**` | 15h00 |
| N01 | Banco, estados, consentimento e código do agendamento compartilhado (spec 01) | feito | Meireles/Devin | `supabase/migrations/**`, `web/src/nucleo/**`, `web/app/api/agendar/route.ts`, `web/src/ia/workers.ts` | |
| N02 | Código de triagem, agendamento via WhatsApp e avisos da aula (spec 02) | feito | Meireles/Devin | `whatsapp/**`, `web/src/whatsapp/**`, `web/app/api/whatsapp/**`, migração de WhatsApp | |
| N03 | Consentimento, acesso e resumo semanal do responsável (spec 08) | bloqueado: validação no chip | Meireles/Devin | `supabase/migrations/*responsavel.sql`, `web/src/responsavel/**`, `web/app/responsavel/**`, `web/src/whatsapp/**`, `whatsapp/README.md` | |
| N03-UI | Integrar o protótipo da área do responsável | feito | Meireles/Codex | `web/app/responsavel/**` | |
| N04 | Reconciliar o histórico da CLI no Supabase da demo | feito | Meireles/Devin | histórico remoto de migrações do Supabase | |
| N05 | Validar agendamento pelo site com Google Calendar, link do Meet e cancelamento | feito | Meireles/Devin | ambiente da demo, sem reserva de código | |
| N06 | Enfileirar duas perguntas de revisão dois dias após a aula (spec 10) | feito | Meireles/Devin | `web/src/whatsapp/{contatos,envios,revisao-espacada}.ts`, `web/tests/whatsapp/**`, `whatsapp/README.md` | |
| N07 | Ensaiar uma aula nova do agendamento até os materiais do aluno e do responsável | feito (ensaio local) | Meireles/Devin | ambiente local de teste, registro no status e `web/app/responsavel/[alunoId]/[aulaId]/page.tsx` | |
| N08 | Validar o pós-aula no site publicado, da conclusão no Recall à entrega dos materiais | bloqueado: segredo do webhook no deploy | Meireles/Devin | verificação do deploy e do Supabase da demo, registro no status | |
| M1 | Quadro ao vivo: vocabulário dos 7 tipos, grade, máx. 6 elementos, página `/quadro/teste` (spec 05) | feito | Marcello/Claude | `web/app/quadro/**`, `web/src/quadro/**`, `web/tests/quadro/**` | 11h30 |
| M2 | Mascote, reserva em SVG+CSS: 6 estados, boca por `AnalyserNode`, página `/tutor/teste` (spec 09) | feito | Marcello/Claude | `web/app/tutor/**`, `web/src/mascote/**` | 11h30 |
| M3 | Ligar quadro e mascote à sala do LiveKit via `useSala` (D08/D15/D16). Briefing: `docs/frentes/marcello-devin-M3.md` | feito | Marcello/Devin-frontend | `web/src/quadro/TelaQuadro.tsx`, `web/src/quadro/useQuadro.ts`, `web/src/quadro/canal-livekit*`, `web/src/mascote/TelaTutor.tsx` (só origem do estado/boca), `web/src/mascote/sala*`, `web/tests/quadro/**`, `web/tests/mascote/**` | 13h30 |
| M4 | Guia visual do mascote e do quadro (seção nova no `web/DESIGN.md`) + exportações SVG/PNG reexecutáveis. `.riv` do Rive fica com o Marcello no editor. Briefing: `docs/frentes/marcello-devin-M4.md` | feito | Marcello/Devin-frontend | `web/DESIGN.md` (só a seção nova), `web/public/mascote/**`, `web/scripts/exportar-mascote.mjs` | 14h30 |
| M5 | Visual do quadro: caderno manuscrito, traço à mão (destaques, setas, diagramas), figuras em esboço; contratos D15 intactos | feito | Marcello/Claude | `web/src/quadro/**`, `web/app/quadro/**`, `web/tests/quadro/**` | 13h30 |
| M6 | Refino do visual do mascote (SVG+CSS): estados mais distintos no quadradinho do Meet | em andamento | Marcello/Claude | `web/src/mascote/MascoteSvg.tsx`, `web/src/mascote/mascote.css`, `web/src/mascote/PainelTesteMascote.tsx` | 14h00 |

T04 e T06 divididas; T19 espera o mascote/quadro do Marcello; o contrato dos eventos já está fechado na D08. O componente `Quadro` (`web/src/quadro/Quadro.tsx`) serve também para a sala própria (T19).
