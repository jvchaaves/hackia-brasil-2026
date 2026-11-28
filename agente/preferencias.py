"""Preferências de aprendizagem (spec 10), aluno padrão e plano de exemplo do agente de voz.

Nunca diagnóstico: só preferências que qualquer aluno ou responsável pode ligar (D10).
"""

import json
import os
from pathlib import Path

PLANOS_DIR = Path(__file__).resolve().parent / "planos"
PLANO_PADRAO = PLANOS_DIR / "meiose.json"

# As oito preferências da spec 10, na ordem da tabela.
PREFERENCIAS: tuple[str, ...] = (
    "roteiro_visivel",
    "um_passo_por_vez",
    "mais_tempo",
    "linguagem_literal",
    "pausas",
    "menos_estimulo",
    "texto_ampliado",
    "avisar_mudancas",
)

# Conjuntos prontos da spec 10, sem nome de diagnóstico.
CONJUNTOS: dict[str, tuple[str, ...]] = {
    "foco": ("um_passo_por_vez", "pausas", "roteiro_visivel"),
    "previsivel": ("roteiro_visivel", "avisar_mudancas", "linguagem_literal", "menos_estimulo"),
    "leitura": ("texto_ampliado", "mais_tempo"),
}


def normalizar(valor: object) -> list[str]:
    """Aceita lista, dict `{pref: bool}` ou texto separado por vírgula; expande conjuntos; descarta o resto."""
    if isinstance(valor, str):
        itens = valor.split(",")
    elif isinstance(valor, dict):
        itens = [k for k, ligada in valor.items() if ligada]
    elif isinstance(valor, (list, tuple, set)):
        itens = list(valor)
    else:
        itens = []
    saida: list[str] = []
    for item in itens:
        nome = str(item).strip().lower().replace("í", "i")
        for p in CONJUNTOS.get(nome, (nome,)):
            if p in PREFERENCIAS and p not in saida:
                saida.append(p)
    return saida


def eagerness(preferencias: list[str]) -> str:
    """Turn detection do Realtime (D11): `mais_tempo` espera mais pelo aluno."""
    return "low" if "mais_tempo" in (preferencias or []) else "high"


def carregar_plano(caminho: str | None = None) -> dict:
    """Sem caminho, o plano de meiose. Aceita também só o nome (ex.: "equacao-2-grau")."""
    if not caminho:
        alvo = PLANO_PADRAO
    else:
        alvo = Path(caminho)
        if not alvo.exists():
            nome = alvo.name if alvo.suffix == ".json" else f"{alvo.name}.json"
            if (PLANOS_DIR / nome).exists():
                alvo = PLANOS_DIR / nome
    return json.loads(alvo.read_text(encoding="utf-8"))


def aluno_padrao() -> dict:
    """Aluno da demo sem banco. `TUTOR_ALUNO`, `TUTOR_PREFERENCIAS`, `TUTOR_VOZ` e `TUTOR_MODO` sobrepõem."""
    voz = os.getenv("TUTOR_VOZ", "feminina").strip().lower()
    modo = os.getenv("TUTOR_MODO", "guiado").strip().lower().replace("á", "a").replace("ó", "o")
    return {
        "nome": os.getenv("TUTOR_ALUNO", "").strip() or "Ana",
        "serie": "1º ano do ensino médio",
        "preferencias": normalizar(os.getenv("TUTOR_PREFERENCIAS", "")),
        "voz": voz if voz in ("feminina", "masculina") else "feminina",
        "modo": modo if modo in ("guiado", "socratico", "explicativo") else "guiado",
    }
