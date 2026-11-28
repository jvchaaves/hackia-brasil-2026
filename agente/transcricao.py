import json
import logging
import time
from pathlib import Path
from typing import Any

log = logging.getLogger("tutor.transcricao")
QUEM = {"user": "aluno", "assistant": "tutor"}


class Transcricao:
    def __init__(self, caminho: Path, inicio: float | None = None, banco: Any = None):
        caminho.parent.mkdir(parents=True, exist_ok=True)
        self.caminho = caminho
        self.inicio = time.time() if inicio is None else inicio
        self.banco = banco

    def ligar(self, session: Any) -> None:
        session.on("conversation_item_added", self.item_adicionado)

    def item_adicionado(self, ev: Any) -> None:
        item = ev.item
        quem = QUEM.get(getattr(item, "role", None))
        texto = getattr(item, "text_content", None) if quem else None
        if not texto:
            return
        linha = {"quem": quem, "texto": texto, "instante_ms": max(0, int((item.created_at - self.inicio) * 1000))}
        try:
            with self.caminho.open("a", encoding="utf-8") as f:
                f.write(json.dumps(linha, ensure_ascii=False) + "\n")
        except OSError as e:
            log.warning("transcrição não gravada: %s", e)
        if self.banco is not None:
            try:
                self.banco.fala(quem, texto, linha["instante_ms"])
            except Exception as e:
                log.warning("fala não enviada ao banco: %s", e)
