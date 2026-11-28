import logging
import os
import re
from collections.abc import Iterable, Mapping
from typing import Any

from livekit.agents import tts
from livekit.agents.job import DEFAULT_PARTICIPANT_KINDS
from livekit.plugins import elevenlabs, openai

log = logging.getLogger("tutor.voz")

VOZES = {"feminina": "Xb7hH8MSUJpSbSDYk0k2", "masculina": "bIHbv24MWmeRgasZH58o"}
VOZES_REALTIME = {"feminina": "marin", "masculina": "cedar"}
VOZES_OPENAI_TTS = {"feminina": "coral", "masculina": "ash"}
PRIORIDADE = {"aluno": 0, "mascote": 1, "": 2}


def chaves_eleven(env: Mapping[str, str] = os.environ) -> list[str]:
    brutas = env.get("ELEVEN_API_KEYS", "").split(",") + [env.get("ELEVEN_API_KEY", ""), env.get("ELEVENLABS_API_KEY", "")]
    chaves: list[str] = []
    for c in (c.strip() for c in brutas):
        if c and c not in chaves:
            chaves.append(c)
    return chaves


def final(chave: str) -> str:
    return f"…{chave[-4:]}"


def voz_openai(voz: str) -> tts.TTS:
    return openai.TTS(
        model="gpt-4o-mini-tts",
        voice=VOZES_OPENAI_TTS.get(voz, "coral"),
        instructions="Fale em português do Brasil, com tom acolhedor de professor e ritmo calmo.",
    )


def montar_tts(voz: str, chaves: list[str] | None = None) -> tts.TTS:
    """ElevenLabs com uma instância por chave, em ordem, sempre com a mesma voz (Alice ou Will).
    A voz da OpenAI só entra se TUTOR_VOZ_RESERVA=openai ou se não houver chave: trocar de voz no meio
    da aula soa como outra pessoa falando, então por padrão a reserva é só outra chave da ElevenLabs."""
    chaves = chaves_eleven() if chaves is None else chaves
    reserva = voz_openai(voz)
    com_openai = os.getenv("TUTOR_VOZ_RESERVA", "").strip().lower() == "openai"
    if not chaves:
        log.warning("nenhuma chave da ElevenLabs (ELEVEN_API_KEYS, ELEVEN_API_KEY, ELEVENLABS_API_KEY); usando a voz da OpenAI")
        return reserva
    elevens = [
        elevenlabs.TTS(
            model="eleven_flash_v2_5", voice_id=VOZES.get(voz, VOZES["feminina"]), language="pt", api_key=c,
            # estabilidade mais alta: a voz não "racha" nem faz ruído estranho entre frases curtas
            voice_settings=elevenlabs.VoiceSettings(stability=0.6, similarity_boost=0.8, speed=1.0, use_speaker_boost=True),
            # pedaços maiores antes de sintetizar: menos emenda audível nos pontos finais
            chunk_length_schedule=[160, 220, 280, 320],
        )
        for c in chaves
    ]
    ordem = [*elevens, reserva] if com_openai else elevens
    if len(ordem) == 1:
        return ordem[0]
    adaptador = tts.FallbackAdapter(ordem, max_retry_per_tts=1, sample_rate=elevens[0].sample_rate)
    nomes = {id(t): f"ElevenLabs {final(c)}" for t, c in zip(elevens, chaves)} | {id(reserva): "voz da OpenAI"}

    def mudou(ev: Any) -> None:
        nome = nomes.get(id(ev.tts), ev.tts.label)
        if ev.available:
            log.warning("%s voltou a responder", nome)
            return
        i = next((i for i, t in enumerate(ordem) if t is ev.tts), len(ordem) - 1)
        proxima = nomes[id(ordem[i + 1])] if i + 1 < len(ordem) else "nenhuma"
        log.warning("%s falhou (cota ou chave inválida); passando para %s", nome, proxima)

    adaptador.on("tts_availability_changed", mudou)
    return adaptador


def aula_id_da_sala(nome: str | None) -> str | None:
    m = re.fullmatch(r"aula_(.+)", nome or "")
    return m.group(1) if m else None


def papel(participante: Any) -> str:
    p = (getattr(participante, "attributes", None) or {}).get("papel", "")
    if p:
        return p
    prefixo = (participante.identity or "").split("-", 1)[0]
    return prefixo if prefixo in ("aluno", "mascote", "quadro") else ""


def escolher_ouvinte(participantes: Iterable[Any]) -> str | None:
    """Quem o agente escuta: aluno, senão mascote, senão um participante comum sem papel; nunca o quadro."""
    candidatos = [
        (PRIORIDADE[papel(p)], p.identity)
        for p in participantes
        if p.kind in DEFAULT_PARTICIPANT_KINDS and papel(p) in PRIORIDADE
    ]
    return min(candidatos)[1] if candidatos else None


_LIMPEZA = [
    (re.compile(r"\s*\n+\s*"), " "),            # parágrafos viram uma fala contínua (cada quebra era uma emenda)
    (re.compile(r"[*_#`>•]+"), ""),                # restos de markdown e marcadores
    (re.compile(r"\.{2,}|…"), ","),               # reticências viram pausa curta, não ruído
    (re.compile(r"[“”«»\"]"), ""),                 # aspas não se falam
    (re.compile(r"\s+([,.;:!?])"), r"\1"),
    (re.compile(r" {2,}"), " "),
]


def limpar_para_voz(texto: str) -> str:
    """Texto do modelo pronto para a ElevenLabs: sem quebras, markdown, reticências nem aspas."""
    for padrao, troca in _LIMPEZA:
        texto = padrao.sub(troca, texto)
    return texto
