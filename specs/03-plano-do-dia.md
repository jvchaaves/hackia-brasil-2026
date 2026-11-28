# 03 · Plano do dia

| Hora | Marco | Pronto quando |
| --- | --- | --- |
| 08:00 | Credenciamento | `bash preflight.sh` com 0 falhas em todos os notebooks |
| 09:20 | Começa o hacking | T01 e T02: repo criado, time com acesso, esqueleto rodando |
| 10:20 | Primeira chamada de IA real | T03 respondendo pela rota de API |
| 10:30 | 1ª mentoria | Escopo validado; cortes anotados em `docs/DECISIONS.md` |
| 12:30 | Fluxo ponta a ponta | T04: a história 1 funciona, mesmo feia |
| 14:00 | 2ª mentoria | Mostrar a demo; perguntar o que mais convence |
| 15:00 | **Congelar funcionalidades** | Daqui em diante só bug, polimento, README e deploy |
| 15:30 | Plano B | Deploy testado em outra máquina + vídeo gravado |
| 15:45 | **Enviar a submissão** | Formulário enviado (o prazo é 16h00) |
| 16:15 | Ensaio | Pitch cronometrado em 3 min |

## Divisão do time
| Pessoa | Ferramenta | Frente principal |
| --- | --- | --- |
| João (líder) | Claude Code | Chamada e voz (spec 04), contratos, pitch |
| Marcello Siqueira (@marcellospff) | _definir_ | Quadro + sala própria (05) |
| João Meireles (@joaomeireles1) | _definir_ | Núcleo, WhatsApp, responsável (01, 02, 08) |
| Bruno Costa (@brunocostaar) | _definir_ | Site, preparador, pós-aula, redação (07, 03, 06) |

A atribuição das frentes é proposta. Troquem entre vocês se fizer mais sentido.

Detalhe e justificativa: `specs/2026-11-27-tutor-digital-design.md`, seção 9.

## Primeiros comandos (9h20)
```bash
# O repositório já existe e está vazio (criado às 8h38 de 28/11, sem nenhum commit).
git init -b main && git add -A && git commit -m "docs: specs e regras do time"
git remote add origin https://github.com/jvchaaves/hackia-brasil-2026.git && git push -u origin main
for u in joaomeireles1 marcellospff brunocostaar; do gh api -X PUT "repos/jvchaaves/hackia-brasil-2026/collaborators/$u" -f permission=push; done
cp ~/.hackathon.env .env
```
