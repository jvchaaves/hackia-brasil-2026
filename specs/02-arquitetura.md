# 02 · Arquitetura (SUBSTITUÍDO)

> **Este modelo foi substituído por `specs/2026-11-27-tutor-digital-design.md` (seções 5 e 8) e por `specs/componentes/`.** Onde os dois divergirem, vale o desenho. O texto abaixo fica só como histórico.

## Stack proposta
As dependências já estão baixadas na máquina do João.

| Camada | Escolha | Por quê |
| --- | --- | --- |
| App web | Next.js (App Router) + TypeScript + Tailwind + shadcn/ui | Um só projeto front e back; deploy em 1 comando na Vercel |
| IA | Vercel AI SDK com `@ai-sdk/anthropic` e `@ai-sdk/openai`; Ollama como fallback offline | Troca de provedor sem reescrever; streaming pronto |
| Dados | JSON ou SQLite com dados fictícios; Supabase só se precisar de login ou tempo real | Menos peças para quebrar na demo |
| Toasts / UI de feedback | Sonner | Padrão do time |
| Deploy | Vercel (`vercel --prod`) ou `ngrok` se for local | Link para a banca |

Alternativa, se o time for mais forte em Python: FastAPI + SDK `anthropic`/`openai` + front simples (Streamlit ou Next.js).

**Canal de entrega:** web · WhatsApp · extensão · outro: _____

## Componentes
```
[interface da demo] → [rota de API] → [serviço do domínio] → [adaptador de IA]
                                                             ├─ Claude (principal)
                                                             ├─ OpenAI (fallback)
                                                             └─ Ollama (offline)
```

## Contratos (preencher antes de dividir tarefas)
- **Rota principal:** `POST /api/____`
  - entrada:
  - saída:
- **Prompt/sistema:** onde fica, quem mantém:
- **Saída estruturada da IA:** schema (zod) com os campos:

## Resiliência da demo
- Timeout por chamada de IA:
- Retry: 3 tentativas, backoff 1s/2s/4s + jitter, depois fallback de provedor.
- Resposta pronta em cache para o caminho da demo, caso a internet caia:
- Vídeo gravado como último recurso.

## Variáveis de ambiente (nomes; valores em ~/.hackathon.env)
- `ANTHROPIC_API_KEY`
- `OPENAI_API_KEY`
- `AI_PROVIDER` (`anthropic` | `openai` | `ollama`)
