# Hack IA Brasil · sábado 28/11 · 8h–18h · Medway (R. Manoel Gualberto, 255, Miramar)

## Até sexta à noite

- [ ] Confirmar presença no grupo do WhatsApp, se pedirem (quem não confirmar pode perder a vaga)
- [ ] Menor de 18 no time? Autorização do responsável por email para trilhaufpb@gmail.com (modelo .docx no guia)
- [ ] Escolher a track: Segurança, Saúde ou Educação
- [ ] Preencher o escopo abaixo com o time
- [ ] Salvar as chaves da OpenAI e da Anthropic com `bash salvar-chave.sh`
- [ ] `bash preflight.sh` passando sem falha
- [ ] Todo o time com a mesma stack instalada e rodando, e com acesso de escrita a uma org ou conta do GitHub
- [ ] Baixar o que for pesado em casa (modelos, imagens Docker, datasets): a internet lá é compartilhada

## Mochila

- [ ] Notebook + carregador (não haverá computadores no local)
- [ ] Extensão ou filtro de linha
- [ ] Documento com foto
- [ ] Fone (para gravar o vídeo da demo e testar áudio)
- [ ] Hardware próprio, se o projeto usar

## Escopo (levar pronto: é o material da 1ª mentoria)

1. **Problema, em uma frase, sem falar da solução:**
2. **Quem sente o problema:**
3. **Como resolvem isso hoje:**
4. **O que a demo mostra (60–90 s, ao vivo):**
5. **O que NÃO vamos fazer:**
6. **Onde a IA entra (modelo, API ou agente):**
7. **Quem faz o quê:**

Impacto se mede no problema, não na causa. Um número concreto no início do pitch vale mais que um adjetivo.

## Regra de ouro do dia

**Nenhuma linha do projeto antes de 9h20.** O repositório nasce no dia, porque podem pedir o histórico de commits. Commits pequenos e frequentes.

## Linha do tempo de trabalho

| Hora | Evento | Meta do time |
| --- | --- | --- |
| 08:00 | Credenciamento | Rodar `preflight.sh`, achar tomada |
| 09:20 | Começa o hacking | `gh repo create` + esqueleto rodando + primeira chamada ao LLM funcionando |
| 10:30 | 1ª mentoria | Validar escopo; cortar o que sobrar |
| 12:30 | Almoço (não para) | Fluxo principal da demo funcionando de ponta a ponta, mesmo feio |
| 14:00 | 2ª mentoria | Mostrar a demo; perguntar o que convence mais a banca |
| 15:00 | Congelar funcionalidades | Só bug, polimento e README daqui pra frente |
| 15:30 | | Deploy, vídeo da demo (plano B), documento do projeto |
| 16:00 | **Prazo de submissão** | Enviar às 15:45, não às 15:59 |
| 16:30 | Pitches | 3 min + 2 min de perguntas |

## Comandos do dia (depois de 9h20)

```bash
gh repo create NOME --public --clone && cd NOME
```

```bash
vercel --prod
```

```bash
ngrok http 8000
```

## Submissão (formulário sai no WhatsApp)

- [ ] Nome do projeto + track
- [ ] Link do GitHub com README: o que é, como rodar (os jurados vão rodar), `.env.example`
- [ ] Demo funcionando (link, se tiver)
- [ ] Documento: o que é, impacto, o que é inovador, aplicação real, ferramentas, modelos e APIs usados (declare tudo, inclusive Claude Code, Cursor etc.)
- [ ] Slides (opcional)

## Pitch: 3 minutos

| Bloco | Tempo | Conteúdo |
| --- | --- | --- |
| Problema | 30 s | História ou número de quem sofre |
| Demo | 90 s | Ao vivo, com dados fictícios realistas; vídeo gravado como plano B |
| Como funciona | 30 s | Onde a IA entra e por que ela é necessária |
| Próximos passos | 30 s | Quem usaria, como chega até essa pessoa |

Respostas prontas para: por que é melhor do que o que existe? Quem usaria? O que acontece quando a IA erra?

## Critérios (referência, sem peso)

Impacto · Inovação · Aplicação real · Execução técnica. Os jurados abrem o repositório e rodam.

## Contatos

Organização: +55 83 99637-4372 · trilhaufpb@gmail.com · grupo do WhatsApp (canal oficial)
