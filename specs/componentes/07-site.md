# 07 · Site do aluno

**Papel:** a casa do aluno e, junto com a chamada, o centro do produto. Next.js, com dados do núcleo (spec 01).

## Telas

| Tela | O que tem |
| --- | --- |
| Entrar | login simples (na demo, usuário de teste da escola fictícia) |
| Início | próxima aula com botão "entrar no Meet", aulas recentes, atalho "marcar aula" e "treinar redação" |
| Marcar aula | a mesma triagem do WhatsApp em formato de chat **ou** um formulário curto: matéria → tema sugerido pelo cronograma → horário |
| Minhas aulas | lista por data, com estado, matéria, tema e tópicos |
| Aula | tópicos com o instante, resumo, slides, exercícios, transcrição pesquisável e **conversar com a aula** |
| Conversar com a aula | chat que responde usando a transcrição e o plano daquela aula, citando o trecho; entrada por texto ou voz |
| Exercícios | o aluno responde os exercícios da aula; múltipla escolha corrigida na hora, abertas corrigidas pelo Claude com feedback; tudo vai para `exercicios_respostas` |
| Meu progresso | por matéria: temas estudados, o que já domina (exercícios certos) e onde ainda trava (dúvidas da chamada e erros), com sugestão de próxima aula |
| Sala própria | `/aula/<id>/sala`: a chamada direto no navegador (LiveKit) quando o Meet falha; mesma voz e mesmo quadro |
| Treinar redação | escolher um tema, escrever ou colar o texto, receber a correção por competência do ENEM via API do TutorIA; histórico de redações |

## Conversar com a aula

- Uma aula de 20 a 30 minutos cabe no contexto do modelo. Na demo, a transcrição inteira vai junto com a pergunta, sem busca vetorial.
- A resposta cita o trecho e o instante ("aos 12 min, o tutor disse…").
- Pergunta fora da aula: responde, mas avisa que não foi falado na aula e sugere marcar uma.
- Modelo: Claude `claude-opus-5-5`, com streaming.

## Falar em vez de digitar

Botão de microfone: grava no navegador, transcreve com `gpt-4o-transcribe` e coloca o texto no campo para o aluno revisar antes de enviar. É o mesmo desenho do Saúde Meet.

## Redação (TutorIA)

- Adaptador `CorretorRedacao` com uma implementação `TutorIA` (API externa, declarada no README) e uma `Simulada` (resposta fixa), para teste sem rede.
- **Contrato da API do TutorIA** (lido em 27/11 no repositório privado `jvchaaves/TutorIA-wwebjs`, branch `dev`, serviço `AIService`; nada desse código é copiado):
  - Endereço: variável `TUTORIA_URL` no `.env` (o servidor respondeu em 27/11; o endereço não fica no repositório público). É HTTP sem TLS e sem autenticação.
  - `POST /redacao/correcao` com JSON `{ "essay_theme": "<tema>", "essay_text": "<texto>" }` ou, no lugar do texto, `"image_base64": "<foto da redação>"`.
  - Resposta: `{ "competencias": { "1"…"5": {nota e comentário} }, "pontuacao_total": <0–1000>, "feedback_geral": "<texto>", "referencial_teorico": {...} }`. O formato exato de cada competência é confirmado na primeira chamada real, e o adaptador normaliza para o nosso tipo.
  - Também existe `POST /redacao/extract-ocr` (`image_base64` + `essay_theme` → `{ "ocr_text" }`), útil para mostrar ao aluno o texto lido antes de corrigir.
  - **A chamada sai do servidor** (rota de API na Vercel), nunca do navegador. O site é HTTPS, e o navegador bloquearia uma chamada HTTP.
  - Pode demorar, porque são cinco agentes, um por competência: timeout de 120 s e indicador de progresso na tela.
  - O consentimento (spec 08) lista o TutorIA entre os provedores que recebem o texto do aluno.
- O site guarda o texto e a correção em `redacoes`.

## Visual

O tema sai de um `DESIGN.md` com tokens próprios (raio, paleta, tipografia, espaçamento, movimento), e não do tema padrão do shadcn. Componentes: shadcn/ui na base, Sonner nos avisos, Vaul nos painéis móveis.

## Pronto quando

- Uma aula `entregue` mostra tópicos, resumo, slides, exercícios e transcrição.
- "Conversar com a aula" responde citando o trecho certo, por texto e por voz.
- Uma redação enviada volta corrigida pela API do TutorIA.
- Uma aula marcada pelo site aparece no WhatsApp do aluno, e vice-versa.
