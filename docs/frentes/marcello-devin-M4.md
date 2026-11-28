/gerente M4 — guia visual do mascote e do quadro + exportações do mascote (tarefa M4 do docs/TASKS.md, já reservada para Marcello/Devin-frontend).

## Escopo (o que é e o que não é)
- **É:** (1) documentar a identidade do mascote e do quadro e (2) gerar as imagens estáticas do mascote a partir do componente atual, com um comando que dá para rodar de novo.
- **Não é:** o arquivo `.riv` do Rive. Ele só sai do editor do Rive (ferramenta visual), então fica para o Marcello. Registre isso no STATUS como pendente humano. Também não é mexer no visual do mascote: o Marcello está refinando agora o `MascoteSvg.tsx`/`mascote.css` com o Claude (M6). Por isso a exportação **tem que ser reexecutável** depois que o refino terminar.

## 1. Seção "Mascote e quadro" em `web/DESIGN.md`
Acrescente **uma seção nova no fim** do arquivo, sem reescrever o que o Bruno escreveu (T23). Fontes da verdade, ler antes:
- Mascote: `web/src/mascote/MascoteSvg.tsx`, `mascote.css`, `tipos.ts`, spec `specs/componentes/09-mascote.md`, D07.
- Quadro: `web/src/quadro/quadro.css` (variáveis `--papel`, `--tinta`, `--caneta-*`, `--marca`, `--agua-*`), `web/src/quadro/fontes.ts` (Caveat, Patrick Hand, STIX Two Text), `web/src/quadro/rabisco.ts`, spec `specs/componentes/05-quadro.md`, D15.

O que a seção precisa ter: a paleta com hex e o papel de cada cor; a tipografia e os tamanhos mínimos em 1280×720; a tabela dos 6 estados do mascote (o que muda em cada um e quando o agente publica, D08); as regras de legibilidade no Meet (contraste, tamanhos mínimos, máx. 6 elementos, `menos_estimulo`/`texto_ampliado`); e um "faça / não faça" curto. Português, frases curtas, sem marketing.

## 2. Exportações em `web/public/mascote/`
- `mascote-<estado>.svg` para os 6 estados (`parado ouvindo pensando falando comemorando cuidado`), com a boca em repouso.
- `mascote-<tamanho>.png` do estado `parado` em 64, 256 e 512 px (avatar, favicon, README).
- Gerar com um script `web/scripts/exportar-mascote.mjs`, rodado da raiz (`node web/scripts/exportar-mascote.mjs`). O SVG tem que sair do próprio componente, para acompanhar o refino. Atenção: o Node não importa `.tsx` sozinho. Uma saída é ler o `<svg>` renderizado de `/tutor/teste?estado=<estado>&limpo=1` com o servidor de dev no ar. Escolha o caminho mais simples que não precise de pacote novo. Para o PNG, use só o que já está instalado (por exemplo `ImageResponse` de `next/og`, que vem com o Next). **Não instale pacote.** Se não der para gerar PNG sem dependência nova, entregue só os SVG e diga no relatório o que faltaria.
- O script não pode exigir o servidor no ar. Se exigir, diga claramente no topo do arquivo.

## Arquivos que podem ser tocados
`web/DESIGN.md` (só a seção nova no fim), `web/public/mascote/**`, `web/scripts/exportar-mascote.mjs`.
**Não tocar:** `web/src/mascote/**` (só ler e importar), `web/src/quadro/**`, `web/package.json`, `web/app/**`.

## Pronto quando (prova obrigatória no relatório)
1. `node web/scripts/exportar-mascote.mjs` gera os arquivos e lista o que gerou. Rode duas vezes: tem que dar o mesmo resultado.
2. `ls web/public/mascote` mostra os 6 SVG (+ os PNG, se saíram), e cada SVG abre no navegador (`/mascote/mascote-parado.svg` com `npm run dev`).
3. `cd web && npm run build && npm run lint` verdes.

Ao terminar: commit só desses arquivos (`feat: guia visual do mascote e exportações (M4)`, sem atribuição), M4 → `feito` no TASKS.md, uma linha no Histórico do STATUS.md (com "Rive .riv pendente: Marcello no editor" e "reexportar depois do M6"), push.
