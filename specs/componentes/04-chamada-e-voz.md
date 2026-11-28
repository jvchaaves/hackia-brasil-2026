# 04 · Chamada e agente de voz

**Papel:** o coração do produto. Na hora marcada, o tutor entra no Google Meet, conversa por voz natural, aceita interrupção e desenha no quadro.

## Peças

1. **Orquestrador da chamada:** escuta a chegada do horário das aulas `preparada`.
   - Cria o bot do Recall.ai no link do Meet, com:
     - **câmera e áudio:** a página do mascote `/tutor/<aula>` (spec 09). Ela entra na sala do LiveKit, toca a voz do tutor no Meet e publica o áudio da reunião para o agente ouvir;
     - **compartilhamento de tela:** a página do quadro daquela aula (`/quadro/<aula>`, spec 05);
     - nome do participante: o nome do mascote.
   - O áudio pela página foi confirmado na documentação do Recall (spec 09). Câmera e tela juntas foram **testadas num Meet real em 28/11 e funcionam**. Reservas, se algo mudar: página única (mascote num canto, quadro no resto) ou a integração direta Recall ↔ LiveKit (`camera.kind = "livekit"`), com a voz sem mascote.
   - Gravação do Recall: por padrão o bot grava com retenção `forever`. Como a aula é de menor de idade e a transcrição já é nossa, configurar `recording_config` com retenção curta (ou sem gravação de vídeo), conforme spec 08.
   - Variante do bot: `web_4_core`.
   - Recebe os webhooks do Recall (entrou, saiu, erro) e move a aula (`em_andamento`, `concluida`, `falhou`).
   - Tudo atrás de uma interface `PresencaNaChamada` (`entrar`, `sair`, `status`), para trocar depois pelas APIs oficiais.
2. **Agente de voz (Python, LiveKit Agents):** entra na sala do LiveKit da aula.
   - Ouvir e pensar: `openai.realtime.RealtimeModel(model="gpt-realtime-2.1", modalities=["text"])` (plugin com chave própria, D11).
   - Falar: `elevenlabs.TTS(model="eleven_flash_v2_5")`, em português, na voz que o aluno escolheu: feminina ou masculina (D11).
   - Turn detection: `semantic_vad` com `eagerness="high"` e `interrupt_response=True`; a preferência `mais_tempo` usa `eagerness="low"`. `input_audio_transcription` ligado, para alimentar `aula_transcricao` (D11).
   - Interrupção: a detecção de fala do Realtime corta a fala da ElevenLabs quando o aluno começa a falar.
   - Contexto inicial: o plano da aula (spec 03, `contexto_agente`), o nome do aluno, as preferências e o modo.

## Ferramentas do agente durante a aula

| Ferramenta | Efeito |
| --- | --- |
| `desenhar(elementos)` | publica um evento no canal do quadro (spec 05) |
| `limpar_quadro()` / `destacar(id)` | idem |
| `consultar_material(pergunta)` | busca no plano, no glossário e nos trechos do livro |
| `registrar_duvida(topico, nota)` | grava em `aula_duvidas` |
| `mudar_modo(socratico \| explicativo)` | troca o jeito de conduzir |
| `encerrar_aula()` | se despede, fecha a sala, dispara `concluida` |
| `salvar_progresso(bloco)` | grava o ponto do roteiro, para retomar se a chamada cair |
| `alertar_responsavel(tipo, trecho)` | avisa o responsável e a escola (ver Segurança) |

**Estado do mascote:** o agente publica no canal de dados da sala o estado atual (`ouvindo`, `pensando`, `falando`, `comemorando`, `cuidado`), usando os eventos de turno do LiveKit Agents. Depois de uma resposta certa numa pergunta de checagem, publica `comemorando`.

**Regra de sincronia:** o agente chama `desenhar` **antes** de falar a frase que o desenho acompanha. Assim o desenho aparece enquanto a voz explica.

## Comportamento pedagógico (prompt do tutor)

O método completo, os seis passos da aula e as preferências de aprendizagem estão na spec 10. O agente recebe as preferências do aluno e a personalização da escola (spec 11) no contexto inicial.

- Abre pela ponte com a escola: "Ana, ontem sua turma viu meiose no capítulo 4. Vamos por ela?"
- No modo socrático, pergunta antes de explicar e não entrega a resposta de uma pergunta de checagem antes de o aluno tentar.
- Frases curtas, uma ideia por vez, e checa o entendimento a cada bloco do roteiro.
- Ao ser interrompido, para, responde a dúvida e retoma do ponto: "voltando para a segunda fase…".
- Se o aluno pedir outro assunto da mesma matéria, aceita. Para outra matéria, sugere marcar outra aula.
- Nunca contradiz o livro da escola sem dizer que está contradizendo.

## Quando a aula dá errado

| Situação | O que acontece |
| --- | --- |
| Aluno não entra | O tutor espera **15 minutos** (`aguardando_aluno`) e fala uma vez aos 5 e aos 10 min, caso o aluno esteja sem áudio. Depois sai, e a aula vai para `ausente`. |
| Conexão cai no meio | A aula vai para `interrompida`. O orquestrador tenta trazer o bot de volta: 3 tentativas com backoff. O tutor retoma do `progresso` salvo ("voltando para a segunda fase da meiose…"). |
| Recall ou Meet falham | O orquestrador muda a aula para a **sala própria** (`/aula/<id>/sala` no site, LiveKit direto no navegador), com o mesmo agente e o mesmo quadro. O aluno recebe o novo link no WhatsApp e vê o aviso no site. |
| Realtime ou ElevenLabs caem | Até 3 tentativas. Depois, o tutor avisa por texto no chat da chamada, encerra e oferece remarcar. A aula vai para `falhou`. |

O `progresso` (bloco do roteiro e último instante) é salvo a cada bloco concluído.

## Segurança na chamada

- **Consentimento:** o orquestrador só cria o bot se houver consentimento válido (spec 01). O tutor avisa no começo que a aula é gravada e transcrita para o aluno estudar depois.
- **Fora do assunto:** o tutor acolhe e volta ao tema. Para outro tema da mesma matéria, aceita. Para algo impróprio para a idade, recusa com gentileza e volta à aula.
- **Sinal de sofrimento** (tristeza intensa, menção a se machucar, violência): o tutor para a aula, acolhe e indica o **CVV (188)**. Ele chama `alertar_responsavel(tipo, trecho)`, que avisa o responsável e o contato da escola, e o trecho fica marcado para revisão humana.
- **Erro de conteúdo:** quando não tem certeza, o tutor diz e consulta o material (`consultar_material`) em vez de inventar.

## Transcrição

Cada fala do aluno (transcrição de entrada do Realtime) e do tutor (texto gerado) vai para `aula_transcricao`, com o instante, enquanto a aula acontece.

## Pronto quando

- O bot entra no Meet na hora marcada. Decisão de 28/11: alguém da reunião admite o tutor. Entrar sem admissão exige reunião com acesso "Aberto", que o Gmail comum não oferece (ver o desenho, seção 8). Se o Meet falhar, a aula passa para a sala própria.
- Entre o aluno parar de falar e a voz começar: abaixo de cerca de 1,5 s na maioria das falas na sala própria e ~2,5 s pelo Meet (D11).
- Interrupção: a voz para em menos de 0,5 s depois que o aluno começa a falar.
- Os desenhos aparecem no compartilhamento de tela durante a explicação correspondente.
- Uma aula de 20 minutos termina com a transcrição completa no banco.
