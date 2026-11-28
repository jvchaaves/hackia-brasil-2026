"""Cenário atrás do tutor (tópico `mascote`, `{"tipo": "cenario", "fundo": ...}`)."""

import asyncio
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import agent  # noqa: E402
import ferramentas  # noqa: E402
from ferramentas import FUNDOS, Canal, Tutor, cenario_da_disciplina  # noqa: E402
from livekit.agents import ToolError  # noqa: E402

from test_ferramentas import SalaFalsa, rodar  # noqa: E402


def cenarios(sala):
    return [p for t, _, p in sala.enviados if t == "mascote" and p.get("tipo") == "cenario"]


@pytest.fixture
def montar(tmp_path):
    ferramentas.abrir_registro(tmp_path / "aula.jsonl")

    def criar(disciplina="Biologia"):
        sala = SalaFalsa()
        tutor = Tutor(instructions="x", canal=Canal(sala), plano={"disciplina": disciplina, "tema": "t"}, aluno={"preferencias": []})
        tutor._atualizar_instrucoes = lambda: None
        return tutor, sala

    yield criar
    ferramentas._arquivo_aula = None


@pytest.mark.parametrize(
    "disciplina, fundo",
    [
        ("Matemática", "lousa"), ("Física", "lousa"), ("Química", "lousa"), ("matematica", "lousa"),
        ("Biologia", "projetor"), ("Ciências", "projetor"),
        ("Português", "biblioteca"), ("Redação", "biblioteca"), ("Literatura", "biblioteca"), ("História", "biblioteca"),
        ("Geografia", "biblioteca"), ("Filosofia", "biblioteca"), ("Sociologia", "biblioteca"), ("Inglês", "biblioteca"),
        ("  HISTÓRIA ", "biblioteca"), ("Artes", "quadro_branco"), ("", "quadro_branco"), (None, "quadro_branco"),
    ],
)
def test_cenario_da_disciplina(disciplina, fundo):
    assert cenario_da_disciplina(disciplina) == fundo


def test_canal_publica_cenario_no_topico_mascote_sem_mexer_no_estado():
    sala = SalaFalsa()
    canal = Canal(sala)

    async def fazer():
        canal.mascote("falando")
        canal.cenario("lousa")
        await asyncio.sleep(0)

    asyncio.run(fazer())
    assert ("mascote", True, {"estado": "falando"}) in sala.enviados
    assert ("mascote", True, {"tipo": "cenario", "fundo": "lousa"}) in sala.enviados


def test_cenario_inicial_vem_da_disciplina_do_plano(montar):
    tutor, sala = montar("Química")
    assert tutor.cenario == "lousa"

    async def fazer():
        tutor.publicar_cenario()

    rodar(fazer)
    assert cenarios(sala) == [{"tipo": "cenario", "fundo": "lousa"}]


def test_mudar_cenario_publica_registra_e_ignora_repetido(montar, tmp_path):
    tutor, sala = montar("Biologia")
    assert rodar(lambda: tutor.mudar_cenario("biblioteca")) == "cenário agora: biblioteca"
    assert rodar(lambda: tutor.mudar_cenario("biblioteca")) == "o cenário já é biblioteca"
    assert cenarios(sala) == [{"tipo": "cenario", "fundo": "biblioteca"}]
    eventos = [json.loads(linha) for linha in (tmp_path / "aula.jsonl").read_text().splitlines()]
    assert [e["fundo"] for e in eventos if e["evento"] == "cenario"] == ["biblioteca"]


def test_mudar_cenario_recusa_fundo_fora_da_lista(montar):
    tutor, sala = montar()
    for ruim in ("praia", "", None):
        with pytest.raises(ToolError, match="lousa"):
            rodar(lambda: tutor.mudar_cenario(ruim))
    assert cenarios(sala) == []
    assert set(FUNDOS) == {"lousa", "quadro_branco", "projetor", "biblioteca", "nenhum"}


def test_novo_tema_de_outra_disciplina_troca_o_cenario(montar):
    tutor, sala = montar("Biologia")
    rodar(lambda: tutor.novo_tema("Matemática", "frações"))
    assert tutor.cenario == "lousa"
    assert cenarios(sala) == [{"tipo": "cenario", "fundo": "lousa"}]


def test_novo_tema_da_mesma_disciplina_mantem_o_cenario_escolhido(montar):
    tutor, sala = montar("Biologia")
    rodar(lambda: tutor.mudar_cenario("biblioteca"))
    rodar(lambda: tutor.novo_tema("biologia", "mitose"))
    assert tutor.cenario == "biblioteca"
    assert cenarios(sala) == [{"tipo": "cenario", "fundo": "biblioteca"}]


def test_mascote_entrando_ou_ganhando_papel_recebe_o_cenario(montar):
    tutor, sala = montar("Português")
    mascote = SimpleNamespace(identity="mascote-x", attributes={"papel": "mascote"})
    quadro = SimpleNamespace(identity="quadro-x", attributes={"papel": "quadro"})

    async def fazer():
        ferramentas.ATRASO_REPUBLICAR, antes = 0, ferramentas.ATRASO_REPUBLICAR
        try:
            assert tutor.mascote_entrou(quadro) is False
            assert tutor.mascote_entrou(mascote, {"outro": "x"}) is False
            assert tutor.mascote_entrou(mascote) is True
            assert tutor.mascote_entrou(mascote, {"papel": "mascote"}) is True
            await asyncio.sleep(0.05)
        finally:
            ferramentas.ATRASO_REPUBLICAR = antes

    rodar(fazer)
    assert cenarios(sala) == [{"tipo": "cenario", "fundo": "biblioteca"}] * 2


def test_ligar_cenario_publica_agora_e_escuta_o_mascote(montar):
    tutor, sala = montar("Física")
    ouvintes = {}
    sala_lk = SimpleNamespace(on=lambda evento, f: ouvintes.setdefault(evento, []).append(f))
    ctx = SimpleNamespace(room=sala_lk)

    async def fazer():
        agent.ligar_cenario(ctx, tutor)
        await asyncio.sleep(0)

    rodar(fazer)
    assert cenarios(sala) == [{"tipo": "cenario", "fundo": "lousa"}]
    assert {"participant_connected", "participant_attributes_changed"} <= set(ouvintes)


def test_mudar_cenario_e_ferramenta_do_tutor():
    nomes = {f.info.name for f in Tutor(instructions="x").tools}
    assert "mudar_cenario" in nomes


def test_deteccao_de_turno_por_limiar_resiste_a_eco(monkeypatch):
    import agent
    monkeypatch.delenv("TUTOR_VAD", raising=False)
    monkeypatch.setenv("TUTOR_VAD_LIMIAR", "0.8")
    d = agent.deteccao_de_turno({"preferencias": []})
    assert d.type == "server_vad" and d.threshold == 0.8 and d.interrupt_response
    assert agent.deteccao_de_turno({"preferencias": ["mais_tempo"]}).silence_duration_ms == 900
    monkeypatch.setenv("TUTOR_VAD", "semantico")
    assert agent.deteccao_de_turno({"preferencias": []}).type == "semantic_vad"
