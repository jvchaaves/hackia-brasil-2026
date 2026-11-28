import os
from pathlib import Path

from dotenv import load_dotenv
from livekit import agents
from livekit.agents import Agent, AgentServer, AgentSession
from livekit.plugins import elevenlabs, openai
from openai.types.realtime import AudioTranscription
from openai.types.realtime.realtime_audio_input_turn_detection import SemanticVad

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

VOZES = {
    "feminina": "Xb7hH8MSUJpSbSDYk0k2",
    "masculina": "bIHbv24MWmeRgasZH58o",
}

INSTRUCOES = """Você é um tutor de reforço escolar que dá aula por voz para alunos do 6º ano ao 3º do ensino médio.
Fale sempre em português do Brasil, com frases curtas e uma ideia por vez.
Comece toda resposta por uma frase bem curta.
Pergunte antes de explicar e não entregue a resposta antes de o aluno tentar.
Se o aluno interromper, pare, responda a dúvida e retome de onde parou.
Não use listas, símbolos, emojis nem formatação: tudo o que você escreve será falado em voz alta."""


def voz_escolhida() -> str:
    return VOZES.get(os.getenv("TUTOR_VOZ", "feminina"), VOZES["feminina"])


server = AgentServer()


@server.rtc_session()
async def tutor(ctx: agents.JobContext):
    session = AgentSession(
        llm=openai.realtime.RealtimeModel(
            model="gpt-realtime-2.1",
            modalities=["text"],
            input_audio_transcription=AudioTranscription(model="gpt-4o-transcribe", language="pt"),
            input_audio_noise_reduction="near_field",
            turn_detection=SemanticVad(
                type="semantic_vad",
                eagerness="high",
                create_response=True,
                interrupt_response=True,
            ),
        ),
        tts=elevenlabs.TTS(
            model="eleven_flash_v2_5",
            voice_id=voz_escolhida(),
            language="pt",
        ),
    )
    await session.start(room=ctx.room, agent=Agent(instructions=INSTRUCOES))
    await session.generate_reply(
        instructions="Cumprimente o aluno em uma frase e pergunte o que ele quer estudar hoje."
    )


if __name__ == "__main__":
    agents.cli.run_app(server)
