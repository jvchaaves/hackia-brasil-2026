# DESIGN — site do aluno (Sapio)

Linguagem visual do site do aluno. Inspirada no **Teachy** (edtech BR de IA para
professores), com identidade própria: educacional, calorosa e confiável para
alunos de 11–17 anos. Fonte da pesquisa: `teachy.com.br` e `teachy.ai` (HTML/CSS
da home, 28/11) + Brandfetch (paleta antiga da marca) — listado no fim.

## O que foi observado no Teachy (de verdade, do CSS da home)

- **Fonte:** `Quicksand` (geométrica arredondada, Google Fonts), pesos 400/500/700.
- **Paleta real (frequência no CSS):**
  - Tinta: `#0F151A`; textos secundários `#597080`, `#738B99`, `#92A6B2`
  - Azul primário `#5880F1`, hover/variantes `#476EE4`, `#3C60D1`
  - Teal `#77C7C1`, teal escuro `#008F87`, tints `#C6E9E7`, `#E2FAF8`
  - Amarelo `#FFE080`, âmbar `#FFBD44`, creme `#FFF9E7`, rosa `#FFC7C7`
  - Fundos `#F9FBFF`, `#EDF2FF`, `#E9EFFB`, `#EFF5FB`; bordas `#D5E1ED`, `#ADC0CC`, `#D2DEFF`
- **Gradiente de marca:** `linear-gradient(~110–160deg, #5880F1 → #77C7C1 → #FFE080)`
  (azul → teal → amarelo) usado em selos/destaques; e o pastel
  `#EDF2FF → #E2FAF8 → #FFF9E7` em fundos de seção.
- **Padrões:** hero com título grande em negrito, pills de público
  (Professores/Alunos/Famílias), CTA primário "Acesse grátis", faixa de logos de
  escolas, cards de produto com screenshots, listas com checkmarks, mascote papagaio.
- **Formas:** raios moderados (~8–16px), sombra praticamente inexistente
  (`box-shadow: none` predominante) — o volume vem de cor e tintas pastel,
  não de sombra.

## Identidade própria (Sapio)

Mesma família do Teachy (edtech amigável), mas com personalidade de **tutor
companheiro**: menos "plataforma de gestão", mais "alguém que te espera pra
aula". Alinhada ao mascote do Marcello (`web/src/mascote`, que já usa azul
`#3d7bf7` e amarelo `#ffd166`).

### Tipografia

- **Quicksand** (Google Fonts, variável) — a mesma família do Teachy, escolhida
  por ser arredondada e amigável sem parecer infantil.
- Corpo em peso **500** (Quicksand 400 fica fina demais em telas comuns);
  títulos 600–700; labels de seção em caps pequenas.
- Mono (timestamps da transcrição) segue **Geist Mono**.
- Carregada via `next/font/google` em `app/layout.tsx` (`--font-quicksand`),
  mapeada em `--font-sans` no `@theme`.

### Paleta (tokens em `app/globals.css`)

| Token | Valor | Uso |
| --- | --- | --- |
| `background` | `#F9FBFF` | fundo da página (quase branco azulado) |
| `foreground` | `#0F151A` | tinta principal |
| `card` | `#FFFFFF` | cards sobre o fundo pastel |
| `primary` | `#476EE4` | ações principais (azul "tutor", um tom abaixo do Teachy p/ contraste com texto branco) |
| `secondary` | `#EDF2FF` | ações suaves / chips |
| `muted` / `muted-foreground` | `#EFF5FB` / `#597080` | superfícies e texto secundário |
| `accent` | `#E2FAF8` | tint teal (fundos de apoio) |
| `border` / `input` | `#D5E1ED` | bordas |
| `ring` | `#5880F1` | foco |
| `tutor-azul` | `#5880F1` | marca, gradientes |
| `tutor-teal` / `tutor-teal-forte` / `tutor-teal-fundo` | `#77C7C1` / `#008F87` / `#E2FAF8` | acertos, "domina", bolhas do tutor |
| `tutor-amarelo` / `tutor-ambar` / `tutor-creme` | `#FFE080` / `#FFBD44` / `#FFF9E7` | atenção, "onde trava", destaque de transcrição |
| `tutor-rosa` | `#FFC7C7` | erros suaves (tint) |
| `tutor-lilas` / `tutor-lilas-fundo` | `#D2DEFF` / `#EDF2FF` | chips informativos |
| `destructive` | radix red (oklch) | erros/destrutivo |

`--color-tutor-*` expostos no `@theme` (ex.: `bg-tutor-teal-fundo`,
`text-tutor-teal-forte`, `border-tutor-ambar`).

### Gradientes de marca

- `.grad-tutor` — azul → teal (o gradiente do Teachy, sem a ponta amarela para
  não brigar com texto branco). Uso: hero da próxima aula, selo da marca.
- Body da página: gradiente pastel fixo `#EDF2FF → #F9FBFF → #E8F7F5 → #FFF9E7`
  (a receita de fundo do Teachy), bem suave.

### Forma e densidade

- `--radius: 0.875rem` (14px). Cards: `rounded-2xl` via util `.cartao`
  (borda `#D5E1ED`, sem sombra ou sombra mínima — como o Teachy, volume por cor).
- **Botões arredondados:** o `Button` do shadcn usa `rounded-full` (pill) —
  padrão edtech amigável.
- `.campo` — input/select/textarea padronizado (h-10, rounded-xl, ring de foco).
- `.selo` — badge pill (`rounded-full`, px-2.5, text-xs semibold).
- `.titulo-secao` — label de seção (xs, bold, uppercase, tracking, muted).
- Densidade: respiro generoso (seções `gap-6`, cards `p-5`), mobile-first,
  `max-w-3xl` nas telas.

### Movimento

Só CSS/Tailwind: `transition-colors` 150ms em links/botões, hover `bg`/`shadow`
leve nos cards clicáveis, spinner/dots existentes mantidos, destaque de âncora
`:target` na transcrição em creme `#FFF9E7`. Nada de lib de animação.

### Estados e tom

- Estados (carregando/vazio/erro) continuam existindo em toda tela; `Vazio`
  ganhou ponto de cor teal, `Erro` mantém tint rosa/vermelho.
- Sucesso/acerto = **teal** (`#008F87`/`#E2FAF8`), atenção = **âmbar/creme**
  (`#FFBD44`/`#FFF9E7`) — evita o verde+amarelo genéricos.
- Tom: frases curtas, diretas, na 2ª pessoa ("você"), sem jargão.

## Fontes da pesquisa

- `https://www.teachy.com.br/` — HTML+CSS inline da home (font-family Quicksand,
  cores hex e os dois gradientes citados acima, extraídos por inspeção do fonte).
- `https://teachy.ai/en` e `/en/studio` — confirmação das cores `#5880F1`,
  `#77C7C1`, `#FFE080` e dos padrões de hero/cards.
- `https://brandfetch.com/teachy.app` — paleta histórica da marca
  (`#69BEBA`, `#FFCEAB`, `#0F151A`), usada só como referência secundária.

## Marca (Sapio)

- **A logo é a palavra.** Na navegação, a marca é só "sapio" no lettering próprio (`src/components/marca.tsx`, SVG inline, cor tinta, pingo do "i" em urucum), sem acento e sem a coruja (T51, D28). O favicon e os ícones do app são o "s" desse lettering em creme sobre tinta, com um ponto urucum.
- **A coruja é o personagem, não a logo.** Ela continua dando a aula no Meet e aparece na capa da home, nos estados vazio/carregando, na página 404 e no cartão do resumo (D25).
- **Nome:** sempre "Sapio", sem acento. Não use "Tutor digital" como nome do produto (pode aparecer como descrição: "Sapio, tutor digital de reforço escolar").
- **Cores da marca:**

| Cor | Valor | Uso |
| --- | --- | --- |
| Tinta | `#1C2735` | o nome "Sapio"; `theme_color` do manifesto (é a `--tinta` do quadro) |
| Creme | `#FFF9E7` | fundo do círculo da coruja e do manifesto (`--tutor-creme`) |
| Urucum | `#EA6A2F` | **cor de destaque**: um detalhe por tela (selo, sublinhado, ícone ativo). Não é cor de texto corrido |

- **Arquivos:** a logo é o componente `Marca` (`src/components/marca.tsx`). Ícones em `app/` (convenção do Next): `icon.svg`, `favicon.ico` (16, 32 e 48 px) e `apple-icon.png` (180 px, sem transparência); `manifest.ts` aponta para `public/marca/icon-{192,512}.png` e `maskable-512.png`. O mestre do ícone é `public/marca/sapio-icone.svg`. No cartão do resumo (D25), a coruja vai como data: URL (`src/mascote/coruja-dataurl.ts`).
- **Na interface do aluno (T46):** tokens `--marca-tinta`, `--marca-creme` e `--marca-urucum` em `app/globals.css` (classes `text-tinta`, `bg-creme`, `bg-urucum`). Títulos de página (`h1`) em tinta. O detalhe de urucum de cada tela é o traço à mão sob uma palavra do título (`.risco-urucum`); na aula, é o ponto no item ativo do índice (pílula em tinta). Fora do nome "Sapio" na nav, nada mais em urucum. A coruja aparece no círculo creme (`.coruja-selo`, componente `Coruja` em `src/components/estado.tsx`) na capa da home, nos estados vazio e carregando e na página 404. Nos textos, quem prepara, corrige e responde é "o Sapio" (antes, "o tutor").
- **Tamanho mínimo:** a palavra com 20 px de altura. Abaixo disso, use o ícone.
- **Não faça:** pôr a coruja no lugar da logo ou do favicon, devolver o acento ao nome, ou esticar o lettering. Os mestres `public/marca/sapio-horizontal*.svg` e `sapio-simbolo*.svg` ainda têm o acento e não devem ser usados.

## Mascote e quadro

Identidade da aula ao vivo: o mascote é a câmera do bot no Meet (`/tutor/<aula>`) e o quadro é o compartilhamento de tela (`/quadro/<aula>`). As duas páginas rodam a 1280×720 e 15 fps, sem WebGL.

As cores ficam nas variáveis de `web/src/mascote/mascote.css` e `web/src/quadro/quadro.css`. Os valores abaixo são de 28/11, durante o refino do mascote (M6). Se o CSS mudar, ele manda; atualize esta tabela e rode a exportação de novo.

### O mascote

Uma coruja tutora em feltro, de moletom azul-petróleo com uma caneta amarela presa na gola. É uma ilustração tátil (`web/public/mascote/tutor-base.png`, 768×768, fundo transparente e base do busto esmaecida), não um desenho vetorial. Por cima dela, só a boca é SVG: a mandíbula de baixo e o bico de cima são recortes da própria imagem (`clipPath`), e a mandíbula desce pelo volume da voz. Com a boca fechada, a tela fica idêntica à ilustração.

Silhueta para 64 px: tufos das orelhas em azul-marinho, rosto creme com olhos grandes, bico amarelo e o bloco azul-petróleo do moletom.

| Cor (na ilustração e no CSS) | Valor | Papel |
| --- | --- | --- |
| Moletom | azul-petróleo, perto de `#2e7f86` | roupa; o bloco que identifica o tutor de longe |
| Tufos e sobrancelhas | azul-marinho, perto de `--tinta` `#1c2735` | a mesma tinta do quadro |
| Rosto e penas | creme e bege em feltro | contraste com os olhos escuros |
| Bico e caneta | amarelo, perto de `--marca` `#ffd84a` | o amarelo do marca-texto do quadro |
| `--azul` / `--vermelha` / `--verde` / `--laranja` | `#2458c6` / `#d23c32` / `#23825a` / `#f2853a` | confete e ondas do "ouvindo". São as canetas do quadro |
| `--aura` | muda com o estado | luz suave atrás do personagem (tabela abaixo) |
| Interior da boca | `#8e3527` → `#4a1810` | aparece só quando a mandíbula desce |

### O quadro

Papel quente pontilhado, tinta escura e caneta colorida. Fundo claro com tinta escura porque é o que melhor sobrevive à compressão do Meet.

| Variável | Valor | Papel | Contraste sobre o papel |
| --- | --- | --- | --- |
| `--papel` | `#fbf6ea` | fundo | — |
| `--ponto` | `rgba(120, 104, 78, 0.28)` | pontilhado do caderno (grade de 30 px) | — |
| `--tinta` | `#1c2735` | texto, eixos, contornos, setas | 14,0:1 |
| `--tinta-suave` | `#556476` | legendas, números dos eixos, roteiro | 5,6:1 |
| `--caneta-azul` | `#2458c6` | curva do gráfico, variáveis da fórmula, rótulos de seta | 5,9:1 |
| `--caneta-vermelha` | `#d23c32` | destaques (círculo, caixa, sublinhado), pontos do gráfico, medidas | 4,4:1 |
| `--caneta-verde` | `#23825a` | traço de apoio | 4,4:1 |
| `--marca` | `#ffd84a` | marca-texto (fundo de texto, nunca cor de texto) | — |
| `--agua-azul` `--agua-amarelo` `--agua-verde` `--agua-rosa` `--agua-lilas` `--agua-laranja` | `rgba(110,170,245,.42)` `rgba(255,205,70,.5)` `rgba(120,200,140,.42)` `rgba(245,140,165,.4)` `rgba(170,140,235,.42)` `rgba(255,150,80,.48)` | aquarela atrás dos nós do diagrama e das figuras | — |

Vermelho e verde ficam em 4,4:1. Use em traço grosso ou em texto de 24 px para cima, nunca em texto miúdo.

### Tipografia do quadro

Fontes em `web/src/quadro/fontes.ts`, servidas pelo próprio site via `next/font` (o bot não depende do Google Fonts).

- **Caveat** 600/700: título, rótulo da curva, nó central do diagrama, rótulos de seta, medidas.
- **Patrick Hand** 400: corpo (tópicos, nós, legendas, roteiro). É a manuscrita mais legível em tela pequena.
- **STIX Two Text** (normal e itálico): fórmulas e números.

Tamanhos em uso na grade de 1280×720 (multiplicados por `--escala`):

| Peça | Tamanho |
| --- | --- |
| Título | 78 px |
| Fórmula | 56 px |
| Tópicos do texto | 36 px |
| Rótulo da curva, nó central | 34 px |
| Rótulo de seta | 30 px |
| Legenda | 28 px |
| Rótulo de ponto do gráfico | 26 px |
| Nó do diagrama | 25 px |
| Medida da figura | 24 px |
| Roteiro | 23 px |
| Números dos eixos | 21 px |
| Chamadas das figuras | 17 px |

Mínimo para texto novo: **21 px**. Os 17 px das chamadas das figuras são a exceção, só para rótulos de uma ou duas palavras.

A grade tem margem de 32 px e espaço de 16 px. O `topo` mede 1216×110 px. Cada uma das 6 células mede cerca de 395×257 px. As faixas (`esquerda`, `centro`, `direita`, `superior`, `inferior`) juntam células.

### Os 6 estados do mascote

O agente publica `{"estado": ...}` no tópico `mascote` do canal de dados (D08). Cada estado tem uma aura de cor própria, que desliza em 0,6 s.

| Estado | Quando o agente publica (D08) | O que muda | Aura |
| --- | --- | --- | --- |
| `parado` | Esperando o aluno entrar (spec 09). A D08 não dá gatilho próprio | Respira devagar (4,5 s) | `#ffd84a` amarela |
| `ouvindo` | O aluno começa a falar | Inclina para a frente e para o lado (4°), aceno leve, ondas azuis pulsando ao lado | `#8fb8ff` azul |
| `pensando` | O aluno termina de falar | Inclina para o outro lado (−5°), balão com três pontinhos animados | `#c9b6f2` lilás |
| `falando` | O tutor começa a falar | Balanço expressivo. O bico abre pelo volume da voz (`AnalyserNode`); sem áudio, faz uma fala leve e contínua para não travar | `#ffc56b` laranja |
| `comemorando` | O aluno acerta uma checagem | Um pulo de 0,9 s e confete de 8 peças (estrelas e retângulos). Tudo uma vez só, em menos de 1 s | `#ffe066` dourada |
| `cuidado` | Ferramenta `alertar_responsavel` | Respira bem devagar (7 s), coração pequeno e parado ao lado. Nada chamativo | `#a8d8c4` verde-clara |

Se o LiveKit publicar `lk.agent.state` no participante do agente, a página converte sozinha (`DO_AGENTE_LIVEKIT` em `tipos.ts`). Aí o agente só precisa mandar `comemorando` e `cuidado`.

### Legibilidade no Meet

- **O mascote é um quadradinho de câmera.** No Meet ele aparece pequeno, às vezes do tamanho de um ícone. Tem que ser reconhecido pela silhueta em 64 px. Os estados se leem por postura e cor da aura, não por detalhe fino.
- **O quadro é o compartilhamento de tela.** Ele ocupa a tela grande, mas passa por compressão. Por isso: fundo claro, tinta escura, texto grande e grão fraco, abaixo do ruído da compressão.
- **No máximo 6 elementos no quadro** (D15), contando o título; seta e destaque não contam. No sétimo, some o mais antigo e o título fica. Seta e destaque somem junto com o alvo.
- **Contraste:** texto em `--tinta` (14:1) ou `--tinta-suave` (5,6:1). Cor de caneta só em traço, destaque ou texto grande.
- **15 fps:** movimentos curtos e lentos. Nada de piscar rápido.
- **`menos_estimulo`** (spec 10):
  - Quadro (`.qd-menosEstimulo`): todas as canetas viram tinta; as aquarelas viram cinza claro; o marca-texto vira sublinhado de tinta; o sublinhado do título some; os elementos param de girar; o pontilhado fica mais fraco.
  - Mascote (`.msc-calmo`): aura neutra `#e8dcc2`; sem pulo, balanço, aceno nem confete; as ondas do "ouvindo" ficam paradas a meia opacidade; a fala leve sem áudio cai para 60%.
- **`texto_ampliado`** (`.qd-ampliado`): `--escala` vai a 1,18, e todo texto do quadro cresce 18%.
- **`prefers-reduced-motion`:** as animações das duas páginas caem para 0,01 s.

### Exportações do mascote

`node web/scripts/exportar-mascote.mjs`, rodado da raiz, gera em `web/public/mascote/`:

- `mascote-<estado>.svg` para os 6 estados, com a boca em repouso. A ilustração vai embutida em base64 e o `mascote.css` num `<style>`, então o arquivo abre sozinho no navegador (renderizadores sem CSS moderno, como o librsvg, perdem a cor da aura).
- `mascote-64.png`, `mascote-256.png` e `mascote-512.png`, do estado `parado`: avatar, favicon, WhatsApp, README.

O script lê o componente atual. Mudou o desenho? Rode de novo. O arquivo `.riv` do Rive não sai daqui: ele é feito no editor do Rive.

### Faça / não faça

- **Faça:** silhueta reconhecível em 64 px; um gesto por estado; aura como pista de estado.
- **Faça:** texto do quadro em `--tinta`, 21 px ou mais; um título e no máximo 5 elementos embaixo dele.
- **Faça:** escrita no quadro entre 0,5 e 1,5 s, como quem escreve.
- **Não faça:** animação de comemoração com mais de 1 s, ou que repita.
- **Não faça:** mais de 6 elementos no quadro, nem texto corrido. Tópicos curtos, até 4 por bloco.
- **Não faça:** depender de WebGL nem de filtro SVG. O bot não tem GPU; a reserva é a ilustração + SVG + CSS (só transforms e opacidade).
- **Não faça:** usar o vermelho ou o verde em texto pequeno, nem o amarelo `--marca` como cor de texto.
- **Não faça:** chamar atenção no `cuidado`. Nada de pulo, brilho ou cor forte.
