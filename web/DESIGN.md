# DESIGN — site do aluno ("Tutor digital")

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

## Identidade própria ("Tutor digital")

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
