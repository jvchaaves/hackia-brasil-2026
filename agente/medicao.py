"""Demora por fala do tutor. Uso: uv run agente/medicao.py agente/logs/medicao-<data-hora>.jsonl"""

import asyncio
import json
import logging
import math
import statistics
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Any

log = logging.getLogger("tutor.medicao")


def _dif(fim: float | None, inicio: float | None) -> float | None:
    return round(fim - inicio, 3) if fim is not None and inicio is not None else None


class Medicao:
    """Liga-se aos eventos da AgentSession e grava uma linha JSON por fala do tutor.

    fim_aluno: user_state speaking→listening (fim de fala detectado pelo semantic_vad do Realtime).
    primeiro_texto: RealtimeModelMetrics.timestamp + ttft (response.created + 1º token).
    primeiro_audio: agent_state →speaking (1º quadro de áudio enviado à saída).
    parada_s: aluno começa a falar com o tutor falando → agent_state sai de speaking.
    """

    def __init__(self, caminho: Path, abordagem: str = "hibrida"):
        caminho.parent.mkdir(parents=True, exist_ok=True)
        self.caminho = caminho
        self.abordagem = abordagem
        self.n = 0
        self.abertos: list[dict] = []
        self.falando: dict | None = None
        self.interrupcao_em: float | None = None
        self.agente_falando = False
        self.metrica_pendente: Any = None

    def ligar(self, session: Any) -> None:
        session.on("user_state_changed", self.usuario_mudou)
        session.on("agent_state_changed", self.agente_mudou)
        session.on("user_input_transcribed", self.transcrito)
        session.on("metrics_collected", self.metrica)
        session.on("conversation_item_added", self.item_adicionado)
        session.on("close", lambda _ev: self.fechar_todos())

    def _novo(self, fim_aluno: float | None) -> dict:
        self.n += 1
        turno = {"turno": self.n, "fim_aluno": fim_aluno}
        self.abertos.append(turno)
        return turno

    def usuario_mudou(self, ev: Any) -> None:
        if ev.new_state == "speaking" and self.agente_falando and self.interrupcao_em is None:
            self.interrupcao_em = ev.created_at
        elif ev.old_state == "speaking" and ev.new_state == "listening":
            for t in [t for t in self.abertos if "primeiro_audio" not in t and t["fim_aluno"] is not None]:
                self.fechar(t)
            self._novo(ev.created_at)

    def agente_mudou(self, ev: Any) -> None:
        if ev.new_state == "speaking":
            self.agente_falando = True
            pendente = next((t for t in reversed(self.abertos) if "primeiro_audio" not in t), None)
            turno = pendente or self._novo(None)
            turno["primeiro_audio"] = ev.created_at
            m, self.metrica_pendente = self.metrica_pendente, None
            if m is not None and "primeiro_texto" not in turno and m.timestamp <= ev.created_at:
                self._aplicar_modelo(turno, m)
            self.falando = turno
        elif ev.old_state == "speaking":
            self.agente_falando = False
            if self.interrupcao_em is not None and self.falando is not None:
                self.falando["interrompida"] = True
                self.falando["parada_s"] = _dif(ev.created_at, self.interrupcao_em)
            self.interrupcao_em = None

    def transcrito(self, ev: Any) -> None:
        if not ev.is_final or not ev.transcript:
            return
        turno = next((t for t in self.abertos if t["fim_aluno"] is not None and "transcricao_s" not in t), None)
        if turno is not None:
            turno["transcricao_s"] = _dif(ev.created_at, turno["fim_aluno"])

    def metrica(self, ev: Any) -> None:
        m = ev.metrics
        if m.type == "realtime_model_metrics" and m.ttft >= 0:
            turno = next(
                (t for t in reversed(self.abertos) if "primeiro_texto" not in t and (t["fim_aluno"] or 0) <= m.timestamp),
                None,
            )
            if turno is None:
                self.metrica_pendente = m
            else:
                self._aplicar_modelo(turno, m)
        elif m.type == "tts_metrics" and m.ttfb >= 0:
            turno = next((t for t in reversed(self.abertos) if "primeiro_audio" in t and "tts_ttfb_s" not in t), None)
            if turno is not None:
                turno["tts_ttfb_s"] = round(m.ttfb, 3)

    def _aplicar_modelo(self, turno: dict, m: Any) -> None:
        turno["primeiro_texto"] = m.timestamp + m.ttft
        turno["modelo_ttft_s"] = round(m.ttft, 3)

    def item_adicionado(self, ev: Any) -> None:
        item = ev.item
        role = getattr(item, "role", None)
        metricas = getattr(item, "metrics", None) or {}
        if role == "user":
            turno = next((t for t in self.abertos if t["fim_aluno"] is not None and "texto_aluno" not in t), None)
            if turno is not None:
                turno["texto_aluno"] = item.text_content
                for chave in ("end_of_turn_delay", "transcription_delay"):
                    if chave in metricas:
                        turno[chave] = round(metricas[chave], 3)
        elif role == "assistant" and self.falando is not None:
            turno = self.falando
            turno["texto_tutor"] = item.text_content
            if "e2e_latency" in metricas:
                turno["e2e_sdk_s"] = round(metricas["e2e_latency"], 3)
            if item.interrupted:
                turno["interrompida"] = True
            for t in [t for t in self.abertos if t["turno"] < turno["turno"]]:
                self.fechar(t)
            try:
                asyncio.get_running_loop().call_later(1.5, self.fechar, turno)
            except RuntimeError:
                self.fechar(turno)

    def fechar_todos(self) -> None:
        for t in list(self.abertos):
            self.fechar(t)

    def fechar(self, turno: dict) -> None:
        if turno not in self.abertos:
            return
        self.abertos.remove(turno)
        linha = linha_do_turno(turno, self.abordagem)
        try:
            with self.caminho.open("a", encoding="utf-8") as f:
                f.write(json.dumps(linha, ensure_ascii=False) + "\n")
        except OSError as e:
            log.warning("medição não gravada: %s", e)
        log.info(
            "fala %s: texto %s s · tts %s s · total %s s · sdk %s s%s",
            linha["turno"], linha["ate_primeiro_texto_s"], linha["tts_ttfb_s"], linha["total_s"], linha["e2e_sdk_s"],
            f" · interrompida, parou em {linha['parada_s']} s" if linha["interrompida"] else "",
        )


def linha_do_turno(t: dict, abordagem: str) -> dict:
    fim, texto, audio = t.get("fim_aluno"), t.get("primeiro_texto"), t.get("primeiro_audio")
    return {
        "instante": datetime.fromtimestamp(fim or audio or time.time()).isoformat(timespec="milliseconds"),
        "turno": t["turno"],
        "abordagem": abordagem,
        "texto_aluno": t.get("texto_aluno"),
        "texto_tutor": t.get("texto_tutor"),
        "transcricao_s": t.get("transcricao_s"),
        "end_of_turn_delay": t.get("end_of_turn_delay"),
        "transcription_delay": t.get("transcription_delay"),
        "modelo_ttft_s": t.get("modelo_ttft_s"),
        "ate_primeiro_texto_s": _dif(texto, fim),
        "tts_ttfb_s": t.get("tts_ttfb_s"),
        "texto_ao_audio_s": _dif(audio, texto),
        "total_s": _dif(audio, fim),
        "e2e_sdk_s": t.get("e2e_sdk_s"),
        "interrompida": t.get("interrompida", False),
        "parada_s": t.get("parada_s"),
    }


COLUNAS = [
    ("ate_primeiro_texto_s", "1º texto"),
    ("tts_ttfb_s", "TTS ttfb"),
    ("texto_ao_audio_s", "texto→áudio"),
    ("total_s", "total"),
    ("e2e_sdk_s", "e2e SDK"),
    ("parada_s", "parada"),
]


def percentil(valores: list[float], p: float) -> float:
    ordenados = sorted(valores)
    return ordenados[max(0, math.ceil(len(ordenados) * p / 100) - 1)] if ordenados else float("nan")


def tabela(linhas: list[dict]) -> str:
    def cel(v: Any) -> str:
        return f"{v:.2f}" if isinstance(v, (int, float)) else "-"

    cab = f"{'#':>3}  {'aluno':<32}" + "".join(f"{nome:>12}" for _, nome in COLUNAS)
    saida = [cab, "-" * len(cab)]
    for ln in linhas:
        aluno = (ln.get("texto_aluno") or "(sem fala do aluno)")[:32]
        saida.append(f"{ln.get('turno', ''):>3}  {aluno:<32}" + "".join(f"{cel(ln.get(c)):>12}" for c, _ in COLUNAS))
    saida.append("-" * len(cab))
    for rotulo, func in (("mediana", statistics.median), ("P90", lambda v: percentil(v, 90))):
        cels = []
        for c, _ in COLUNAS:
            valores = [ln[c] for ln in linhas if isinstance(ln.get(c), (int, float))]
            cels.append(f"{cel(func(valores)) if valores else '-':>12}")
        saida.append(f"{'':>3}  {rotulo:<32}" + "".join(cels))
    n_com_aluno = sum(1 for ln in linhas if ln.get("total_s") is not None)
    saida.append(f"{len(linhas)} falas do tutor, {n_com_aluno} depois de fala do aluno (unidade: segundos)")
    return "\n".join(saida)


def ler(caminho: str) -> list[dict]:
    with open(caminho, encoding="utf-8") as f:
        return [json.loads(ln) for ln in f if ln.strip()]


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    print(tabela(ler(sys.argv[1])))
