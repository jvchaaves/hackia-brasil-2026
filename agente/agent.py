import os
import time
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
from livekit import agents
from livekit.agents import AgentServer, AgentSession
from livekit.plugins import elevenlabs, openai
from openai.types.realtime import AudioTranscription
from openai.types.realtime.realtime_audio_input_turn_detection import SemanticVad

import ferramentas
from ferramentas import Canal, Tutor
from medicao import Medicao
from preferencias import aluno_padrao, carregar_plano, eagerness
from transcricao import Transcricao
from tutor_prompt import montar_instrucoes, saudacao

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

LOGS = Path(__file__).resolve().parent / "logs"
VOZES = {
    "feminina": "Xb7hH8MSUJpSbSDYk0k2",
    "masculina": "bIHbv24MWmeRgasZH58o",
}
VOZES_OPENAI = {"feminina": "marin", "masculina": "cedar"}


def montar_aluno() -> dict:
    aluno = aluno_padrao()
    if prefs := os.getenv("TUTOR_PREFERENCIAS"):
        aluno["preferencias"] = [p.strip() for p in prefs.split(",") if p.strip()]
    voz = os.getenv("TUTOR_VOZ") or aluno.get("voz")
    aluno["voz"] = voz if voz in VOZES else "feminina"
    return aluno


def montar_sessao(abordagem: str, aluno: dict) -> AgentSession:
    hibrida = abordagem != "openai"
    extra = {"modalities": ["text"]} if hibrida else {"voice": VOZES_OPENAI[aluno["voz"]]}
    llm = openai.realtime.RealtimeModel(
        model="gpt-realtime-2.1",
        input_audio_transcription=AudioTranscription(model="gpt-4o-transcribe", language="pt"),
        input_audio_noise_reduction="near_field",
        turn_detection=SemanticVad(
            type="semantic_vad",
            eagerness=eagerness(aluno.get("preferencias", [])),
            create_response=True,
            interrupt_response=True,
        ),
        **extra,
    )
    if not hibrida:
        return AgentSession(llm=llm)
    return AgentSession(
        llm=llm,
        tts=elevenlabs.TTS(model="eleven_flash_v2_5", voice_id=VOZES[aluno["voz"]], language="pt"),
    )


server = AgentServer()


@server.rtc_session()
async def tutor(ctx: agents.JobContext):
    inicio = time.time()
    carimbo = datetime.now().strftime("%Y%m%d-%H%M%S")
    abordagem = "openai" if os.getenv("TUTOR_ABORDAGEM", "hibrida") == "openai" else "hibrida"
    plano = carregar_plano(os.getenv("TUTOR_PLANO") or None)
    aluno = montar_aluno()

    session = montar_sessao(abordagem, aluno)
    Medicao(LOGS / f"medicao-{carimbo}.jsonl", abordagem).ligar(session)
    Transcricao(LOGS / f"transcricao-{carimbo}.jsonl", inicio).ligar(session)
    ferramentas.abrir_registro(LOGS / f"aula-{carimbo}.jsonl")

    canal = Canal(None if ctx.is_fake_job() else ctx.room)
    agente = Tutor(instructions=montar_instrucoes(plano, aluno), canal=canal, plano=plano, aluno=aluno)
    await session.start(room=ctx.room, agent=agente)
    await session.generate_reply(instructions=saudacao(plano, aluno))


if __name__ == "__main__":
    agents.cli.run_app(server)
