/gerente M3 — ligar o quadro e o mascote à sala do LiveKit (tarefa M3 do docs/TASKS.md, já reservada para Marcello/Devin-frontend).

## Objetivo
`/quadro/<aula>` e `/tutor/<aula>` (qualquer `aula` diferente de `teste`) entram sozinhas na sala `aula_<aula>` do LiveKit e funcionam no Meet:
- **Quadro:** papel `quadro` (só assina). Cada mensagem do tópico `quadro` passa pelo mesmo `validarEvento`/`aplicarEvento` que a `/quadro/teste` já usa e aparece no quadro.
- **Mascote:** papel `mascote`. O estado vem do tópico `mascote` / `lk.agent.state`, e a boca vem do medidor da faixa de áudio do agente. Tudo isso o `useSala` já expõe (`estadoMascote`, `medirBoca`). A página publica o microfone (no Meet, é o áudio da reunião que o Recall entrega à página).

## Contratos (não inventar nada fora deles)
D08 (canal de dados, tópicos `quadro` e `mascote`, `reliable`), D15 (eventos do quadro e do mascote) e D16 (token: as páginas pedem o próprio token ao carregar pelo hook `useSala` de `web/src/sala/`; erro 503 `livekit_nao_configurado`).

## Já existe — reaproveitar, não reescrever
- `web/src/sala/useSala.ts` (V6, do João): `useSala({ aula, papel, aoQuadro, autoConectar })`, que devolve `conexao`, `erro`, `estadoMascote`, `medirBoca`, `faixaAgente`, `entrar`… **Não edite `web/src/sala/**`.** Se faltar algo nele, pare e diga no relatório.
- `web/app/aulas/[id]/sala/sala-aluno.tsx` (T19, do Bruno) já usa `useSala` + `<Quadro>`. É o exemplo de uso. Não edite.
- Quadro: `web/src/quadro/TelaQuadro.tsx`, `useQuadro.ts`, `canal.ts` (o canal local por BroadcastChannel continua valendo para `teste`).
- Mascote: `web/src/mascote/TelaTutor.tsx` (hoje só escuta o BroadcastChannel `mascote:<aula>`).

## Arquivos que podem ser tocados
`web/src/quadro/TelaQuadro.tsx`, `web/src/quadro/useQuadro.ts`, `web/src/quadro/canal-livekit*.ts`, `web/src/mascote/TelaTutor.tsx` (só a origem do `estado` e do `medidor`; **não mexa no JSX do palco**), `web/src/mascote/sala*.ts`, `web/tests/quadro/**`, `web/tests/mascote/**`.

**Não tocar:** `web/src/mascote/MascoteSvg.tsx`, `web/src/mascote/mascote.css` e `web/src/mascote/PainelTesteMascote.tsx`, que o Marcello está refinando agora com o Claude (M6). Também ficam de fora `web/src/quadro/Quadro.tsx`, `quadro.css`, `rabisco.ts` e `fontes.ts` (visual do quadro, M5 feito), `web/src/sala/**`, `web/app/aulas/**`, `package.json`.

## Regras da demo
- `/quadro/teste` e `/tutor/teste` continuam exatamente como estão (BroadcastChannel, painel de teste, `?exemplo=`, `?estado=`, `?limpo=1`).
- Sem LiveKit configurado (token 503) ou sem rede, as páginas **não quebram nem mostram texto de erro dentro da área 1280×720** (é o que o bot transmite). O quadro fica vazio, o mascote fica em `parado`, e o erro vai para o console.
- Reconexão: quando o quadro reconectar, aplicar o `estado_completo` que o agente republica (D15). O redutor já trata isso.
- Nada de dependência nova.

## Pronto quando (prova obrigatória no relatório)
1. `cd web && npm run build && npm run lint` verdes, e `node --test "web/tests/**/*.test.mjs"` verde (da raiz), com teste novo para a ponte LiveKit → redutor do quadro (mensagem válida aplica, inválida é ignorada, `seq` repetido é ignorado).
2. Sem chaves do LiveKit: `/quadro/aula_demo` e `/tutor/aula_demo` carregam sem erro na tela, e `/quadro/teste?exemplo=0` segue igual.
3. Se `LIVEKIT_URL`/`LIVEKIT_API_KEY`/`LIVEKIT_API_SECRET` existirem no ambiente: um evento `desenhar` publicado no tópico `quadro` (pela `/teste-sala` ou por script) aparece em `/quadro/<aula>`. Se não existirem, diga "não verificado com sala real".

Ao terminar: commit só desses arquivos (`feat: quadro e mascote na sala do LiveKit (M3)`, sem atribuição), M3 → `feito` no TASKS.md, uma linha no Histórico do STATUS.md, push.
