# 09 · Mascote (o rosto do tutor e da marca)

**Papel:** dar ao tutor um rosto simples, animado e fácil de lembrar. É ele que aparece na câmera do Meet e, fora da chamada, vira a identidade visual do produto: logo, foto do WhatsApp, ícone do site, carregamentos e telas vazias.

**Referência:** o Aidan da Sable ([sable.ai](https://sable.ai/)) mostra o conceito: um personagem simples, com rosto de poucos traços, que vira a marca inteira. **Não copiamos o Aidan.** Nada de cabeça branca de pompom com óculos redondos. O nosso é original.

## Conceito (o Marcello decide)

Requisitos do personagem:
- Lido em 64 px (ícone do WhatsApp) e em 720 px (câmera do Meet).
- Rosto com poucos elementos (olhos, boca, uma marca própria), para animar bem com poucos estados.
- Amigável para 12 a 18 anos, sem ser infantil.
- Cores da paleta do `DESIGN.md`; o mascote ajuda a definir essa paleta.
- Nome curto e fácil de falar em voz alta (o tutor se apresenta por ele).

Duas direções para o Marcello escolher ou misturar:
1. **Objeto de estudo com vida:** um lápis, um caderno ou uma lâmpada com rosto.
2. **Bichinho do Nordeste:** um personagem que tem a ver com a região, com um acessório de professor.

## Estados animados (máquina de estados do Rive)

| Estado | Quando | Como parece |
| --- | --- | --- |
| `parado` | Esperando o aluno entrar | Respira, pisca de vez em quando |
| `ouvindo` | O aluno está falando | Olha para a frente, acena levemente |
| `pensando` | Entre o fim da fala do aluno e a primeira sílaba do tutor | Olhos para cima, gesto curto |
| `falando` | O tutor está falando | A boca abre conforme o volume da voz |
| `comemorando` | O aluno acertou uma pergunta de checagem | Pulo ou brilho curto (no máximo 1 s) |
| `cuidado` | Alerta de segurança (spec 04) | Expressão calma e acolhedora, sem animação chamativa |

**Entradas da máquina de estados:**
- `estado`: um dos seis acima, vindo do agente.
- `boca`: um número de 0 a 1, o volume da voz do tutor medido na própria página.

## Na chamada: a câmera do tutor

- Página `/tutor/<aula>`, em 1280×720, enviada pelo Recall como **câmera** do bot. O quadro (spec 05) continua como **compartilhamento de tela**.
- A página entra na sala do LiveKit como participante:
  - **toca a voz do tutor:** o áudio da página vira a voz do bot no Meet;
  - **publica o microfone do bot,** ou seja, o áudio da reunião, para o agente ouvir o aluno.
- A boca vem de um `AnalyserNode` sobre o áudio do tutor. Isso não acrescenta demora nem custo.
- O estado vem de eventos do agente no canal de dados da sala (`estado: falando`, `comemorando`…).
- **Confirmado na documentação do Recall (lida em 27/11):**
  - **Áudio:** "whatever your page renders is what participants see and hear". O que a página toca vira a voz do bot no Meet, convertido para 16 kHz mono. O áudio da reunião chega à página por `getUserMedia()`, com o microfone liberado sem clique ([Build a custom meeting agent](https://docs.recall.ai/docs/meeting-agents-build-a-custom-meeting-agent)). A latência do bot no áudio é "in the tens of milliseconds" ([FAQ](https://docs.recall.ai/docs/meeting-agents-faq)).
  - **Câmera e tela juntas: testado e funcionando (28/11).** Um bot `web_4_core` entrou num Meet com uma página como `camera` e outra como `screenshare`. O Meet mostrou as duas ao mesmo tempo: o bloco do bot com a página da câmera e o compartilhamento "(Presenting)" com a outra página. Da sala de espera até gravar levou cerca de 16 s, contando a admissão manual.
  - **Limites da página no bot:** 1280×720 a 15 fps. **Sem WebGL** nas variantes `web` e `web_4_core` (só na `web_gpu`, mais cara). Por isso o mascote usa o runtime **`@rive-app/canvas`** (Canvas 2D), e não o WebGL. Usar a variante `web_4_core`, que o Recall recomenda para agentes e que tem preço maior por hora.
  - **Segurança:** a URL da página leva um token de curta duração, validado pelo nosso servidor.
- **A página do quadro fica muda,** para não misturar áudio com a página do mascote.
- **Reserva (não deve ser necessária, o teste de 28/11 passou):** uma página única, com o mascote num canto e o quadro no resto.
- **Referência aberta do Recall:** [agent-demo-livekit](https://github.com/recallai/agent-demo-livekit), um agente LiveKit com avatar em reuniões, e [voice-agent-demo](https://github.com/recallai/voice-agent-demo). Servem como referência de arquitetura. Se algum código for usado como ponto de partida, confira a licença e declare no README.

## Fora da chamada

- **Site:** no topo da tela da aula, no "conversar com a aula" (reage enquanto responde), nos carregamentos ("preparando sua aula…") e nas telas vazias.
- **WhatsApp:** foto de perfil e figurinhas simples para confirmação e comemoração.
- **Logo:** o rosto do mascote mais o nome.
- **Sala própria** (fallback, spec 04): o mesmo mascote como "vídeo" do tutor.

## Entrega

- O arquivo `.riv` com a máquina de estados, feito no Rive. Pelo CLI: `rive create <pasta>` numa subpasta própria, conferido com `rive <dir> --verify` e `--screenshot`. Contem com 2 a 3 rodadas de ajuste olhando o screenshot.
- **Custo:** exportar `.riv` sem marca d'água exige plano pago do Rive. A decisão é do João.
- **Reserva sem Rive:** o mesmo personagem em SVG com animação CSS. A boca é uma elipse que escala pelo volume, e os estados são classes.
- **Exportações estáticas:** SVG e PNG do rosto em 64, 256 e 512 px, para logo, favicon e WhatsApp.

## Pronto quando

- Os seis estados funcionam sozinhos numa página de teste, com botões de troca e um áudio de exemplo movendo a boca.
- Na chamada, a boca mexe junto com a voz do tutor, sem atraso perceptível, e o estado acompanha o que o agente está fazendo.
- O rosto continua reconhecível em 64 px.
