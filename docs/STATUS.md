# STATUS

> Leia antes de começar. Atualize ao terminar ou travar. Uma linha por evento no histórico, a mais recente em cima.

**Fase atual:** construção (código desde as 9h20 de 28/11)
**Track:** Educação
**Ideia em uma frase:** tutor digital de reforço que marca a aula, se prepara com o material da escola e entra no Google Meet para ensinar por voz, desenhando no quadro.

## Funciona agora
- `web/` sobe com `npm run dev`; build e lint verdes

## Em andamento
- T03 adaptador de IA (Bruno/Claude): código escrito em `web/src/ia/`, aguardando relatório e deps (`@anthropic-ai/sdk`, `openai`, `zod`)

## Bloqueios / precisa de alguém
- Voz híbrida: faltam as chaves da ElevenLabs e do LiveKit Cloud para medir a demora completa.
- (Resolvido 28/11) Meet: alguém admite o tutor na reunião.

## Próximo passo
- João aprovar `specs/2026-11-27-tutor-digital-design.md`; depois, plano de implementação e `specs/00-escopo.md`.
- Criar contas e salvar chaves: ElevenLabs (opção 6 do `salvar-chave.sh`) e LiveKit Cloud (opções 7 e 8). Sem elas a voz híbrida não roda. Chip reserva para o WhatsApp.

## Histórico
- 28/11 · João/Claude · primeiro commit às 09:22; time convidado no GitHub. Plano da frente do João em `docs/frentes/joao-chamada-e-voz.md` (V1 a V13).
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
