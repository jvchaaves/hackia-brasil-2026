# Frente do João: chamada e voz

Spec: `specs/componentes/04-chamada-e-voz.md`. Leia também a 09 (página do mascote), a 10 (forma de ensino) e as decisões D00, D03, D06, D07 e D10.

**Pastas desta frente (proposta, a confirmar na D08):**
- `agente/`: o agente de voz em Python (LiveKit Agents), com `uv`.
- `web/app/api/chamada/`: rotas do orquestrador e o webhook do Recall.
- `web/src/chamada/`: a interface `PresencaNaChamada` e a implementação do Recall.

Ninguém de outra frente mexe nessas pastas. Esta frente não mexe em `web/app/(site)`, no banco nem no quadro.

## Antes de começar (só o João consegue)

| O que | Como | Estado |
| --- | --- | --- |
| Chave da OpenAI | já em `~/.hackathon.env` | pronto |
| Chave do Recall (`us-west-2`) | já em `~/.hackathon.env` | pronto |
| Conta ElevenLabs e chave | `bash salvar-chave.sh`, opção 6 | **falta** |
| Projeto no LiveKit Cloud: URL, key e secret | opções 7 e 8; a URL vai em `LIVEKIT_URL` | **falta** |
| CLI do LiveKit | `brew install livekit-cli` | **falta** |
| `.env` do projeto | `cp ~/.hackathon.env .env` | **falta** |

## Contratos que esta frente precisa (fechar na D08)

| Com quem | O quê |
| --- | --- |
| Marcello (quadro) | Formato dos eventos `desenhar`, `limpar_quadro`, `destacar` e o nome do canal realtime |
| Marcello (mascote) | Mensagem de estado no canal de dados do LiveKit (`{"estado": "falando"}`) e como a página `/tutor/<aula>` recebe o token |
| Bruno (preparador) | Formato do plano da aula: os seis passos da spec 10, com blocos, desenhos e perguntas de checagem |
| Meireles (núcleo) | Função de transição de estado da aula, e as tabelas `aula_transcricao`, `aula_duvidas` e `aulas.progresso` |

Enquanto o contrato não existe, o agente usa um plano de aula fixo num arquivo de exemplo (meiose) e escreve a transcrição em arquivo local.

## Tarefas, na ordem

Cada uma cabe em até 45 minutos. A ordem ataca primeiro o maior risco: a voz.

| ID | Tarefa | Pronto quando | Especialista Devin |
| --- | --- | --- | --- |
| V1 | Agente mínimo no console: `RealtimeModel(model="gpt-realtime-2.1", modalities=["text"])` + TTS da ElevenLabs, em português, rodando com `uv run agente/main.py console` | Eu falo no microfone do notebook e ele responde em voz | `voz` |
| V2 | Medição de demora por fala: fim da fala do aluno → 1º texto → 1º áudio, gravada em log | O log mostra os três tempos em cada fala; a tabela com 10 falas vai para o `STATUS.md` | `voz` |
| V3 | Interrupção: o aluno fala por cima e a voz para | A voz para em menos de 0,5 s e o tutor responde à dúvida | `voz` |
| V4 | Decisão de voz: comparar o híbrido com a voz da própria OpenAI usando os números da V2 | **O João decide** e registra na D03; trocar é uma variável de ambiente | João |
| V5 | Prompt do tutor e método: seis passos da spec 10, plano de exemplo de meiose, preferências `um_passo_por_vez`, `mais_tempo` e `roteiro_visivel` | Numa aula de 5 minutos no console ele faz ponte, sondagem, bloco, checagem; com as preferências ligadas, a diferença é audível | `voz` + `ia` |
| V6 | Agente numa sala do LiveKit Cloud, com uma página de teste que entra na sala, toca a voz e publica o microfone | Converso com o tutor pelo navegador | `voz` |
| V7 | Orquestrador: `PresencaNaChamada` (`entrar`, `sair`, `status`) com o Recall: bot `web_4_core`, câmera = `/tutor/<aula>`, tela = `/quadro/<aula>`, gravação com retenção curta | Uma rota coloca o bot num link do Meet e outra tira | `voz` |
| V8 | **Aula no Meet de ponta a ponta:** bot no Meet, página da câmera ligada à sala do LiveKit, aluno conversa com o tutor | Converso com o tutor dentro do Meet e ele responde; demora medida de novo | `voz` + `qa` |
| V9 | Ferramentas do agente: `desenhar`, `limpar_quadro`, `destacar`, `salvar_progresso`, `registrar_duvida`, `mudar_modo`, `encerrar_aula`, e o estado do mascote | O desenho aparece no quadro antes da frase; o mascote muda de estado | `voz` |
| V10 | Webhooks do Recall e estados da aula (`em_andamento`, `concluida`, `falhou`), transcrição no banco | Uma aula termina com a transcrição completa no banco | `voz` + `backend` |
| V11 | Falhas: espera de 15 min, retomada do `progresso` se cair, sala própria se o Recall falhar | Derrubo o bot no meio e o tutor retoma do bloco certo | `voz` + `qa` |
| V12 | Segurança: aviso de gravação no começo, fora do assunto, sinal de sofrimento com CVV 188 e `alertar_responsavel` | Três falas de teste disparam os três comportamentos | `voz` + `revisor` |
| V13 | Deploy do agente no LiveKit Cloud | A aula funciona sem nada rodando no notebook | `infra` (pede aprovação) |

**Corte, se o tempo apertar:** V1 a V8 são a demo. V9 depende do quadro do Marcello. V11 e V12 podem virar fala do pitch.

## Números já medidos (28/11, de João Pessoa)

- OpenAI Realtime, modo texto: primeiro texto em 0,59 a 0,66 s.
- OpenAI Realtime, voz própria: primeiro áudio em 0,87 a 0,91 s.
- Recall: bot `web_4_core` mostra câmera e tela juntas no Meet; autenticação `Authorization: Token <chave>`.
- Falta medir: ElevenLabs e a detecção de fim de fala.

## Como executar com o Devin

Na pasta do projeto, rode `devin`, e mande uma tarefa por vez para o gerente:

```
/gerente Frente do João, tarefa V1 de docs/frentes/joao-chamada-e-voz.md. Dono: João/Devin-voz. Leia a spec 04 e a doc atual do LiveKit Agents antes de escrever. Pare e me mostre a prova quando o agente responder em voz no console.
```

Para as seguintes, troque só o ID: `/gerente Frente do João, tarefa V2 de docs/frentes/joao-chamada-e-voz.md.`

Regras para o gerente nesta frente:
- Uma tarefa de cada vez até a V4. A voz é o risco; nada em paralelo antes de ela funcionar.
- Depois da V4, a V7 pode rodar em paralelo com a V5, porque as pastas não se cruzam.
- V1, V3, V6 e V8 precisam de um humano falando no microfone. O gerente prepara, e o João testa e confirma.
- A V4 e a V13 são decisões do João.
