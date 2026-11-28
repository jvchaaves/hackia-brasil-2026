"""Falhas que a demo ao vivo precisa aguentar: desenho que não cabe ou não sai, conteúdo malformado que
derrubaria a página do quadro, evento perdido, e ferramentas/instruções que se pisam entre si."""

import asyncio
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import desenhista  # noqa: E402
import ferramentas  # noqa: E402
import material  # noqa: E402
import redacao_aula  # noqa: E402
from ferramentas import Canal, validar_elemento  # noqa: E402
from livekit.agents import ToolError  # noqa: E402
from redacao_aula import TutorComRedacao  # noqa: E402
from test_ferramentas import SalaFalsa, rodar  # noqa: E402


@pytest.fixture
def aula(tmp_path):
    ferramentas.abrir_registro(tmp_path / "aula.jsonl")
    sala = SalaFalsa()
    tutor = TutorComRedacao(instructions="BASE", canal=Canal(sala), plano={"tema": "meiose"}, aluno={"preferencias": []})
    yield tutor, sala
    ferramentas._arquivo_aula = None
    ferramentas.ligar_banco(None)


def esperar(n=8):
    async def _():
        for _ in range(n):
            await asyncio.sleep(0)

    return _()


# ---- ilustrar: o que sai do desenhista tem que caber no pacote e, se falhar, o tutor precisa saber ----


def caminho_grande(n_curvas=60):
    return "M 10 10 " + " ".join(f"C {i % 90 + 5} {(i * 7) % 90 + 5} {(i * 3) % 90 + 5} {(i * 11) % 90 + 5} {(i * 5) % 90 + 5} {(i * 13) % 90 + 5}" for i in range(n_curvas))


def test_ilustracao_grande_demais_encolhe_ate_caber_e_mantem_os_rotulos(aula, monkeypatch):
    """Antes: cortava as formas uma vez só; o desenho de 49 KB virava 24 KB, o canal descartava o pacote
    (limite de 15 KiB do LiveKit) e o espelho do tutor achava que o desenho estava no quadro."""
    tutor, sala = aula

    async def falso(pedido, contexto=""):
        formas = [{"tipo": "caminho", "d": caminho_grande(), "preenchimento": "rosa"} for _ in range(30)]
        formas.append({"tipo": "rotulo", "x": 80, "y": 20, "texto": "pulmão"})
        return {"descricao": "tórax", "formas": formas}

    monkeypatch.setattr(desenhista, "desenhar", falso)

    async def fluxo():
        await tutor.ilustrar("tórax com pulmões", None, "torax")
        await esperar()

    rodar(fluxo)
    publicados = [p for t, _, p in sala.enviados if t == "quadro" and p["tipo"] == "desenhar"]
    assert publicados, "o desenho foi descartado em silêncio"
    (el,) = publicados[0]["elementos"]
    assert ferramentas.tamanho(publicados[0]) <= ferramentas.MAX_PACOTE_LIVEKIT
    assert any(f["tipo"] == "rotulo" for f in el["conteudo"]["formas"]), "os rótulos sumiram"
    assert "torax" in tutor.espelho.ids()


def test_ilustracao_que_falha_avisa_o_tutor_e_o_ver_quadro_conta(aula, monkeypatch):
    """O aluno pediu 'cadê o desenho?' nos logs reais: a falha era só um warning, o tutor seguia dizendo 'olha o desenho'."""
    tutor, sala = aula
    avisos = []
    tutor._avisar = avisos.append

    async def quebra(pedido, contexto=""):
        raise RuntimeError("OpenAI respondeu 429")

    monkeypatch.setattr(desenhista, "desenhar", quebra)

    async def fluxo():
        await tutor.ilustrar("coração humano", None, "coracao")
        durante = await tutor.ver_quadro()
        await esperar()
        return durante, await tutor.ver_quadro()

    durante, depois = rodar(fluxo)
    assert "coracao" in durante and "a caminho" in durante
    assert "a caminho" not in depois and "não saíram" in depois and "coracao" in depois
    assert len(avisos) == 1 and "não saiu" in avisos[0] and "coração humano" in avisos[0]
    assert not [p for t, _, p in sala.enviados if t == "quadro" and p["tipo"] == "desenhar"]


# ---- conteúdo malformado que o modelo pode mandar e que quebraria o React da página do quadro ----


@pytest.mark.parametrize(
    "elemento",
    [
        {"id": "a", "tipo": "diagrama", "conteudo": {"forma": "fluxo", "nos": [{"id": "x", "texto": "x"}], "ligacoes": "x->y"}},
        {"id": "a", "tipo": "diagrama", "conteudo": {"forma": "fluxo", "nos": [{"id": "x", "texto": {"a": 1}}]}},
        {"id": "a", "tipo": "grafico_funcao", "conteudo": {"expressao": "x^2", "x": 5}},
        {"id": "a", "tipo": "grafico_funcao", "conteudo": {"expressao": "x^2", "pontos": [None]}},
        {"id": "a", "tipo": "grafico_funcao", "conteudo": {"expressao": 7}},
        {"id": "a", "tipo": "titulo", "conteudo": {"texto": {"x": 1}}},
        {"id": "a", "tipo": "formula", "conteudo": {"tex": "x", "legenda": {"x": 1}}},
        {"id": "a", "tipo": "figura", "conteudo": {"peca": "celula", "legenda": ["a"]}},
        {"id": "a", "tipo": "figura", "conteudo": {"peca": "celula", "rotulos": "nucleo"}},
        {"id": "a", "tipo": "figura", "conteudo": {"peca": "fracao", "partes": "tres"}},
        {"id": "a", "tipo": "seta", "conteudo": {"de": 1, "para": "b"}},
        {"id": "a", "tipo": "seta", "conteudo": {"de": "a", "para": "b", "rotulo": {"x": 1}}},
    ],
)
def test_conteudo_malformado_e_recusado_antes_de_chegar_a_pagina(aula, elemento):
    tutor, sala = aula
    assert validar_elemento(elemento) is not None
    with pytest.raises(ToolError, match="desenho inválido"):
        rodar(lambda: tutor.desenhar([elemento]))
    assert sala.enviados == []


def test_conteudo_correto_continua_valido():
    ok = [
        {"id": "a", "tipo": "grafico_funcao", "conteudo": {"expressao": "x^2 - 4", "x": [-3, 3], "y": [-5, 5], "pontos": [{"x": 2, "y": 0, "rotulo": "raiz"}], "rotulo": "f"}},
        {"id": "b", "tipo": "diagrama", "conteudo": {"forma": "mapa", "nos": [{"id": "n", "texto": "meiose"}], "ligacoes": [{"de": "n", "para": "n", "rotulo": "r"}]}},
        {"id": "c", "tipo": "figura", "conteudo": {"peca": "fracao", "partes": 4, "pintadas": 1, "legenda": "um quarto", "rotulos": {"nucleo": "núcleo"}}},
        {"id": "d", "tipo": "seta", "conteudo": {"de": "a", "para": "b", "rotulo": "vira"}},
        {"id": "e", "tipo": "formula", "conteudo": {"tex": "2n \\to n", "legenda": "meiose"}},
    ]
    assert [validar_elemento(e) for e in ok] == [None] * len(ok)


# ---- evento que não chegou à página: o tutor ressincroniza em vez de seguir com um quadro que o aluno não vê ----


def test_publicacao_que_falha_agenda_foto_da_folha(aula, monkeypatch):
    tutor, sala = aula
    monkeypatch.setattr(ferramentas, "ATRASO_RESSINCRONIZAR", 0.05)
    fotos = []
    tutor.republicar_quadro = lambda: fotos.append(1)

    async def fluxo():
        sala.falha = True
        await tutor.desenhar([{"id": "t", "tipo": "titulo", "conteudo": {"texto": "Meiose"}}])
        await esperar()
        sala.falha = False
        await asyncio.sleep(ferramentas.ATRASO_RESSINCRONIZAR + 0.05)

    rodar(fluxo)
    assert fotos == [1]


def test_agente_novo_nao_apaga_a_folha_da_pagina_que_ja_estava_na_sala(aula, monkeypatch):
    """Retomada da chamada (N12): o agente novo tem o espelho vazio e a página do quadro segue aberta com o
    caderno. A foto vazia da folha 1 trocava a folha 1 real por uma folha em branco."""
    monkeypatch.setattr("dotenv.load_dotenv", lambda *a, **k: False)
    import agent
    from livekit.rtc import EventEmitter

    tutor, sala = aula
    monkeypatch.setattr(ferramentas, "ATRASO_REPUBLICAR", 0)
    quadro = SimpleNamespace(identity="quadro-x", attributes={"papel": "quadro"})
    room = EventEmitter()
    room.remote_participants = {"quadro-x": quadro}

    async def principal():
        agent.ligar_quadro(SimpleNamespace(room=room), tutor)
        await asyncio.sleep(0.01)
        assert sala.enviados == []
        # com o que mostrar, o participante que já estava na sala recebe a foto
        await tutor.desenhar([{"id": "t", "tipo": "titulo", "conteudo": {"texto": "Meiose"}}])
        await asyncio.sleep(0.01)
        sala.enviados.clear()
        agent.ligar_quadro(SimpleNamespace(room=room), tutor)
        await asyncio.sleep(0.01)

    rodar(principal)
    assert [p["tipo"] for _, _, p in sala.enviados] == ["estado_completo"]


# ---- ferramentas e instruções que se pisam ----


def test_todas_as_ferramentas_sobrevivem_a_conversao_para_o_realtime(aula):
    """Ferramenta com assinatura que a OpenAI não aceita é descartada em silêncio (só um logger.error)."""
    from livekit.agents.llm._realtime.openai import RealtimeSession

    tutor, _ = aula
    tools = [*tutor.tools, material.ferramenta_ver_material(material.Materiais())]
    falso = SimpleNamespace(_realtime_model=SimpleNamespace(_provider_label="openai"))
    convertidas = RealtimeSession._convert_tools_to_oai(falso, tools)
    assert len(convertidas) == len(tools) >= 19
    assert {"ilustrar", "grifar_redacao", "ver_material", "focar_pagina", "novo_tema"} <= {t.name for t in convertidas}


def test_material_mudar_modo_e_novo_tema_nao_apagam_redacao_nem_ferramentas(aula):
    tutor, sala = aula

    class Sessao:
        def __init__(self):
            self.pedidos = []

        def generate_reply(self, **kw):
            self.pedidos.append(kw)

    async def fluxo():
        nomes_antes = {t.id for t in tutor.tools}
        material.ligar(sala_com_on(), Sessao(), tutor)
        await esperar()
        nomes_com_material = {t.id for t in tutor.tools}
        assert nomes_com_material == nomes_antes | {"ver_material"}
        await tutor.mudar_modo("socratico")
        await tutor.novo_tema("Matemática", "frações")
        await esperar()
        assert {t.id for t in tutor.tools} == nomes_com_material
        assert tutor.instructions.count(redacao_aula.MARCA) == 1
        assert "MODO ATUAL: socrático" in tutor.instructions and "frações" in tutor.instructions
        assert "Nenhuma redação aberta" in tutor.instructions

    rodar(fluxo)


def sala_com_on():
    return SimpleNamespace(on=lambda *a, **k: None)


def test_instrucoes_nao_atualizadas_aparecem_no_log_de_aviso(aula, caplog):
    """Falha ao atualizar as instruções (modo/tema/redação) sumia num log de debug."""
    tutor, _ = aula

    async def quebra(instrucoes):
        raise RuntimeError("realtime fora")

    tutor.update_instructions = quebra
    with caplog.at_level("WARNING", logger="tutor.ferramentas"):
        async def fluxo():
            tutor._atualizar_instrucoes()
            await esperar()

        rodar(fluxo)
    assert any("instruções não atualizadas" in r.message for r in caplog.records)
