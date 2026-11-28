# Agente de voz do tutor (LiveKit worker) — deploy no Railway.
# O processo só faz conexões de saída (LiveKit Cloud, Supabase, site),
# então não precisa de porta exposta.
FROM python:3.12-slim

RUN pip install --no-cache-dir uv

WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

COPY . .

# Em produção o worker registra no LiveKit Cloud e espera dispatch.
CMD ["uv", "run", "--no-sync", "agent.py", "start"]
