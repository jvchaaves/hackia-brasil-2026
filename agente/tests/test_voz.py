import asyncio
import logging
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from livekit.agents import tts  # noqa: E402
from livekit.agents.tts.fallback_adapter import AvailabilityChangedEvent  # noqa: E402
from livekit.plugins import elevenlabs, openai  # noqa: E402

import voz  # noqa: E402

PADRAO, AGENTE, EGRESS = 0, 4, 2


@pytest.fixture(autouse=True)
def chave_openai_falsa(monkeypatch):
    monkeypatch.setenv("OPENAI_API_KEY", "sk-falsa-para-teste")


def test_ordem_e_deduplicacao():
    env = {"ELEVEN_API_KEYS": " aaa1, bbb2,,aaa1 ", "ELEVEN_API_KEY": "ccc3", "ELEVENLABS_API_KEY": "bbb2"}
    assert voz.chaves_eleven(env) == ["aaa1", "bbb2", "ccc3"]


def test_sem_lista_usa_as_chaves_avulsas():
    assert voz.chaves_eleven({"ELEVEN_API_KEY": "xxx9", "ELEVENLABS_API_KEY": "xxx9"}) == ["xxx9"]
    assert voz.chaves_eleven({"ELEVENLABS_API_KEY": "yyy8"}) == ["yyy8"]


def test_sem_chaves():
    assert voz.chaves_eleven({}) == []
    assert voz.chaves_eleven({"ELEVEN_API_KEYS": " , "}) == []


def test_sem_chave_comeca_na_voz_da_openai(caplog):
    with caplog.at_level(logging.WARNING, logger="tutor.voz"):
        resultado = voz.montar_tts("masculina", chaves=[])
    assert isinstance(resultado, openai.TTS)
    assert resultado._opts.voice == "ash"
    assert "nenhuma chave da ElevenLabs" in caplog.text


def test_rodizio_so_elevenlabs_por_padrao(monkeypatch):
    monkeypatch.delenv("TUTOR_VOZ_RESERVA", raising=False)
    adaptador = voz.montar_tts("feminina", chaves=["sk_a_AAAA", "sk_b_BBBB"])
    assert [type(t) for t in adaptador._tts_instances] == [elevenlabs.TTS, elevenlabs.TTS], "sem trocar para outra voz no meio da aula"
    assert isinstance(voz.montar_tts("feminina", chaves=["sk_a_AAAA"]), elevenlabs.TTS)


def test_rodizio_em_ordem_com_openai_no_fim(caplog, monkeypatch):
    monkeypatch.setenv("TUTOR_VOZ_RESERVA", "openai")
    chaves = ["sk_primeira_AAAA", "sk_segunda_BBBB"]

    async def principal():
        adaptador = voz.montar_tts("feminina", chaves=chaves)
        assert isinstance(adaptador, tts.FallbackAdapter)
        instancias = adaptador._tts_instances
        assert [type(t) for t in instancias] == [elevenlabs.TTS, elevenlabs.TTS, openai.TTS]
        assert [t._opts.api_key for t in instancias[:2]] == chaves
        assert {t._opts.voice_id for t in instancias[:2]} == {voz.VOZES["feminina"]}
        assert adaptador._max_retry_per_tts == 1
        with caplog.at_level(logging.WARNING, logger="tutor.voz"):
            adaptador.emit("tts_availability_changed", AvailabilityChangedEvent(tts=instancias[0], available=False))
            adaptador.emit("tts_availability_changed", AvailabilityChangedEvent(tts=instancias[1], available=False))
        return caplog.text

    texto = asyncio.run(principal())
    assert "ElevenLabs …AAAA falhou" in texto and "passando para ElevenLabs …BBBB" in texto
    assert "ElevenLabs …BBBB falhou" in texto and "passando para voz da OpenAI" in texto
    assert "sk_primeira" not in texto and "sk_segunda" not in texto


def p(identity, papel=None, kind=PADRAO):
    return SimpleNamespace(identity=identity, attributes={"papel": papel} if papel else {}, kind=kind)


def test_escolher_ouvinte():
    quadro, mascote, aluno = p("quadro-7", "quadro"), p("mascote-7", "mascote"), p("aluno-7", "aluno")
    assert voz.escolher_ouvinte([]) is None
    assert voz.escolher_ouvinte([quadro]) is None
    assert voz.escolher_ouvinte([quadro, mascote]) == "mascote-7"
    assert voz.escolher_ouvinte([mascote, quadro, aluno]) == "aluno-7"
    assert voz.escolher_ouvinte([p("x", "quadro"), p("y", "mascote")]) == "y"
    assert voz.escolher_ouvinte([p("quadro-7"), p("mascote-7")]) == "mascote-7"
    assert voz.escolher_ouvinte([p("agente", kind=AGENTE), p("gravador", kind=EGRESS)]) is None
    assert voz.escolher_ouvinte([p("visitante"), mascote]) == "mascote-7"
    assert voz.escolher_ouvinte([p("visitante")]) == "visitante"


def test_aula_id_da_sala():
    assert voz.aula_id_da_sala("aula_3f2a-uuid") == "3f2a-uuid"
    assert voz.aula_id_da_sala("teste") is None
    assert voz.aula_id_da_sala(None) is None


def test_preferencia_leitura_deixa_eagerness_low(monkeypatch):
    import agent
    from preferencias import aluno_padrao

    monkeypatch.setenv("TUTOR_PREFERENCIAS", "leitura")
    monkeypatch.setenv("TUTOR_VAD", "semantico")
    for nome in ("ELEVEN_API_KEYS", "ELEVEN_API_KEY", "ELEVENLABS_API_KEY"):
        monkeypatch.delenv(nome, raising=False)

    async def principal():
        aluno = aluno_padrao()
        sessao = agent.montar_sessao("hibrida", aluno)
        return aluno, sessao

    aluno, sessao = asyncio.run(principal())
    assert "mais_tempo" in aluno["preferencias"]
    assert sessao.llm._opts.turn_detection.eagerness == "low"
    assert isinstance(sessao.tts, openai.TTS)


def test_texto_limpo_para_a_voz():
    assert voz.limpar_para_voz("Fechado.\n\nPrimeiro passo: diga **a**, b e c… “repetida”  .") == "Fechado. Primeiro passo: diga a, b e c, repetida."


def test_elevenlabs_com_voz_estavel():
    t = voz.montar_tts("feminina", chaves=["sk_a_AAAA"])
    assert t._opts.voice_settings.stability >= 0.5
