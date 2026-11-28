import logging
import os
import time
from datetime import datetime
from pathlib import Path

from dotenv import load_dotenv
from livekit import agents
from livekit.agents import AgentServer, AgentSession, room_io
from livekit.plugins import openai
from openai.types.realtime import AudioTranscription
from openai.types.realtime.realtime_audio_input_turn_detection import SemanticVad

import ferramentas
import material
from banco import Banco
from ferramentas import Canal, Tutor
from medicao import Medicao
from preferencias import aluno_padrao, carregar_plano, eagerness
from redacao_aula import ClienteRedacao, TutorComRedacao, ligar_redacao
from transcricao import Transcricao
from tutor_prompt import montar_instrucoes, saudacao
from voz import VOZES_REALTIME, aula_id_da_sala, escolher_ouvinte, montar_tts

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

log = logging.getLogger("tutor")
LOGS = Path(__file__).resolve().parent / "logs"


def montar_sessao(abordagem: str, aluno: dict) -> AgentSession:
    hibrida = abordagem != "openai"
    extra = {"modalities": ["text"]} if hibrida else {"voice": VOZES_REALTIME[aluno["voz"]]}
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
    return AgentSession(llm=llm, tts=montar_tts(aluno["voz"]))


def ligar_ouvinte(ctx: agents.JobContext, session: AgentSession, atual: str | None) -> None:
    """Mantém a sessão ouvindo o aluno, senão o mascote; nunca o quadro."""

    def religar(*_args) -> None:
        nonlocal atual
        novo = escolher_ouvinte(ctx.room.remote_participants.values())
        if novo and novo != atual:
            log.info("ouvindo %s (antes: %s)", novo, atual)
            atual = novo
            session.room_io.set_participant(novo)

    for evento in ("participant_connected", "participant_disconnected", "participant_attributes_changed"):
        ctx.room.on(evento, religar)
    religar()


def ligar_quadro(ctx: agents.JobContext, agente: Tutor) -> None:
    """Republica o quadro inteiro (estado_completo, D15) quando a página do quadro entra ou reconecta."""
    ctx.room.on("participant_connected", agente.quadro_entrou)
    ctx.room.on("participant_attributes_changed", lambda mudou, p: agente.quadro_entrou(p, mudou))
    for p in list(ctx.room.remote_participants.values()):
        agente.quadro_entrou(p)


def ligar_banco(ctx: agents.JobContext, banco: Banco | None, transcricao: Transcricao) -> None:
    """Ferramentas e transcrição também gravam no Supabase; a fila é esvaziada no fim do job."""
    if banco is None:
        return
    ferramentas.ligar_banco(banco)
    transcricao.banco = banco

    async def fechar_banco() -> None:
        ferramentas.ligar_banco(None)
        transcricao.banco = None
        await banco.fechar()

    ctx.add_shutdown_callback(fechar_banco)


server = AgentServer()


@server.rtc_session()
async def tutor(ctx: agents.JobContext):
    inicio = time.time()
    carimbo = datetime.now().strftime("%Y%m%d-%H%M%S")
    abordagem = "openai" if os.getenv("TUTOR_ABORDAGEM", "hibrida") == "openai" else "hibrida"
    plano = carregar_plano(os.getenv("TUTOR_PLANO") or None)
    aluno = aluno_padrao()

    session = montar_sessao(abordagem, aluno)
    Medicao(LOGS / f"medicao-{carimbo}.jsonl", abordagem).ligar(session)
    transcricao = Transcricao(LOGS / f"transcricao-{carimbo}.jsonl", inicio)
    transcricao.ligar(session)
    ferramentas.abrir_registro(LOGS / f"aula-{carimbo}.jsonl")
    ferramentas.ligar_banco(None)

    console = ctx.is_fake_job()
    opcoes: dict = {}
    alvo = None
    aula_id = None
    if not console:
        await ctx.connect()
        aula_id = aula_id_da_sala(ctx.room.name)
        alvo = escolher_ouvinte(ctx.room.remote_participants.values()) or (f"mascote-{aula_id}" if aula_id else None)
        log.info("sala %s, aula %s, ouvinte inicial %s", ctx.room.name, aula_id, alvo)
        ligar_banco(ctx, Banco.do_ambiente(aula_id), transcricao)
        filtro = {"participant_identity": alvo} if alvo else {}
        opcoes["room_options"] = room_io.RoomOptions(close_on_disconnect=False, **filtro)

    canal = Canal(None if console else ctx.room)
    agente = TutorComRedacao(
        instructions=montar_instrucoes(plano, aluno), canal=canal, plano=plano, aluno=aluno,
        cliente=None if console else ClienteRedacao.do_ambiente(aula_id),
    )
    await session.start(room=ctx.room, agent=agente, **opcoes)
    if not console:
        ligar_ouvinte(ctx, session, alvo)
        ligar_quadro(ctx, agente)
        ligar_redacao(ctx, agente)
        material.ligar(ctx.room, session, agente)
    await session.generate_reply(instructions=saudacao(plano, aluno))


if __name__ == "__main__":
    agents.cli.run_app(server)
