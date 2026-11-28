"""V17 · Material (prova/lista) que chega pelo tópico `material` da sala."""

import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from material import Materiais, decodificar, instrucao_ao_receber, questao_completa, resumo  # noqa: E402


def questao(n: int, **extra) -> dict:
    return {"numero": n, "enunciado": f"Quanto é {n} + {n}?", "tem_figura": False, **extra}


def pacote(parte: int, total: int, questoes: list[dict], id: str = "m1", titulo: str = "Lista de Matemática") -> dict:
    return {"tipo": "material", "id": id, "parte": parte, "total": total, "titulo": titulo, "questoes": questoes}


def test_decodificar():
    p = pacote(1, 1, [questao(1)])
    assert decodificar(json.dumps(p).encode()) == p
    assert decodificar("çã".encode("latin-1")) is None
    assert decodificar(b"nao e json") is None
    assert decodificar(b"[1, 2]") is None
    assert decodificar(json.dumps({"tipo": "desenhar"}).encode()) is None


def test_remonta_fora_de_ordem():
    m = Materiais()
    assert m.receber(pacote(3, 3, [questao(5)])) is None
    assert m.receber(pacote(1, 3, [questao(1), questao(2)])) is None
    completo = m.receber(pacote(2, 3, [questao(3), questao(4)]))
    assert completo == {"id": "m1", "titulo": "Lista de Matemática", "questoes": [questao(i) for i in range(1, 6)]}
    assert m.ultimo == completo
    assert m.materiais == [completo]


def test_um_pacote_so():
    m = Materiais()
    assert m.receber(pacote(1, 1, [questao(1)]))["questoes"] == [questao(1)]


def test_duplicado_e_ignorado():
    m = Materiais()
    assert m.receber(pacote(1, 2, [questao(1)])) is None
    assert m.receber(pacote(1, 2, [questao(9)])) is None  # mesma parte de novo
    completo = m.receber(pacote(2, 2, [questao(2)]))
    assert [q["numero"] for q in completo["questoes"]] == [1, 2]
    # material já completo: reenvio de qualquer parte não duplica
    assert m.receber(pacote(1, 2, [questao(1)])) is None
    assert m.receber(pacote(2, 2, [questao(2)])) is None
    assert len(m.materiais) == 1


def test_dois_materiais_intercalados():
    m = Materiais()
    assert m.receber(pacote(1, 2, [questao(1)], id="a")) is None
    assert m.receber(pacote(1, 1, [questao(7)], id="b", titulo="Prova")) is not None
    assert m.receber(pacote(2, 2, [questao(2)], id="a")) is not None
    assert [x["id"] for x in m.materiais] == ["b", "a"]


def test_invalido_e_ignorado():
    m = Materiais()
    invalidos = [
        None,
        "texto",
        {"tipo": "material"},
        pacote(0, 1, [questao(1)]),
        pacote(2, 1, [questao(1)]),
        pacote(1, 1, [questao(1)], id=""),
        pacote(1, 1, [{"numero": "1", "enunciado": "x", "tem_figura": False}]),
        pacote(1, 1, [{"numero": 1, "enunciado": "  ", "tem_figura": False}]),
        pacote(1, 1, [{"numero": 1, "enunciado": "x", "tem_figura": "sim"}]),
        pacote(1, 1, [questao(1, alternativas="A) 2")]),
        {**pacote(1, 1, [questao(1)]), "parte": True},
        {**pacote(1, 1, [questao(1)]), "tipo": "quadro"},
        pacote(1, 1, [questao(1)], titulo=None),
    ]
    for p in invalidos:
        assert m.receber(p) is None, p
    assert m.materiais == []
    # total diferente das outras partes do mesmo id: ignora
    assert m.receber(pacote(1, 2, [questao(1)])) is None
    assert m.receber(pacote(2, 3, [questao(2)])) is None
    assert m.receber(pacote(2, 2, [questao(2)])) is not None


def test_guardar_do_banco():
    m = Materiais()
    dados = {"id": "ev1", "titulo": "Prova", "questoes": [questao(1)]}
    assert m.guardar(dados)["id"] == "ev1"
    assert m.guardar(dados) is None
    assert m.guardar({"id": "ev2", "titulo": "Vazia", "questoes": []}) is None


def test_resumo_curto_com_alternativas_e_figura():
    longo = " ".join(f"palavra{i}" for i in range(100))
    material = {
        "id": "m1",
        "titulo": "Prova de Física",
        "questoes": [
            questao(1, enunciado=longo, tem_figura=True),
            questao(2, alternativas=["A) 10 m/s", "B) 20 m/s"]),
        ],
    }
    texto = resumo(material)
    linhas = texto.splitlines()
    assert linhas[0] == "Material: Prova de Física (2 questões)"
    assert linhas[1].startswith("Questão 1: palavra0 ")
    assert "palavra39…" in linhas[1] and "palavra40" not in linhas[1]
    assert "figura" in linhas[1]
    assert linhas[2] == "Questão 2: Quanto é 2 + 2? | Alternativas: A) 10 m/s; B) 20 m/s"
    assert questao_completa(material, 1).endswith("palavra99")
    assert questao_completa(material, 2) == "Questão 2: Quanto é 2 + 2?\nA) 10 m/s\nB) 20 m/s"
    assert questao_completa(material, 3) is None


def test_instrucao_ao_receber():
    material = {"id": "m1", "titulo": "Lista de frações", "questoes": [questao(1), questao(2, tem_figura=True), questao(3)]}
    texto = instrucao_ao_receber(material)
    assert "Lista de frações" in texto and "3 questões" in texto
    assert "por qual questão" in texto
    assert "UMA questão por vez" in texto
    assert "tenta primeiro" in texto
    assert "Nunca entregue a resposta pronta" in texto
    assert "quadro" in texto and "enunciado resumido" in texto
    assert "descreva a figura" in texto
    assert "ver_material()" in texto
    assert texto.endswith(resumo(material))
    assert "1 questão" in instrucao_ao_receber({"titulo": "x", "questoes": [questao(1)]})


def test_descrever():
    m = Materiais()
    assert "ainda não mandou" in m.descrever()
    m.receber(pacote(1, 1, [questao(1)]))
    assert m.descrever().startswith("Material: Lista de Matemática (1 questão)")


class SalaFalsa:
    def __init__(self):
        self.ouvintes = {}

    def on(self, evento, f):
        self.ouvintes[evento] = f


class SessaoFalsa:
    def __init__(self):
        self.pedidos = []

    def generate_reply(self, **kw):
        self.pedidos.append(kw)


class AgenteFalso:
    def __init__(self):
        self.tools = ["desenhar"]

    async def update_tools(self, tools):
        self.tools = tools


class Pacote:
    def __init__(self, dados, topic="material", participant=None):
        self.data = json.dumps(dados).encode()
        self.topic = topic
        self.participant = participant


def test_ligar_avisa_o_tutor_e_registra_ver_material():
    import asyncio

    from material import ligar

    async def rodar():
        sala, sessao, agente = SalaFalsa(), SessaoFalsa(), AgenteFalso()
        materiais = ligar(sala, sessao, agente)
        await asyncio.sleep(0)
        assert agente.tools[0] == "desenhar" and len(agente.tools) == 2
        ver = agente.tools[1]
        assert "ainda não mandou" in await ver()

        receber = sala.ouvintes["data_received"]
        receber(Pacote(pacote(1, 2, [questao(1)])))
        assert sessao.pedidos == []  # falta a parte 2
        receber(Pacote(pacote(2, 2, [questao(2)]), topic="quadro"))  # outro tópico
        receber(Pacote(pacote(2, 2, [questao(2)]), participant=object()))  # vindo de participante, não do servidor
        assert sessao.pedidos == []
        receber(Pacote(pacote(2, 2, [questao(2)])))
        assert len(sessao.pedidos) == 1
        assert "Lista de Matemática" in sessao.pedidos[0]["instructions"]
        assert len(materiais.materiais) == 1

        assert await ver(numero=2) == "Questão 2: Quanto é 2 + 2?"
        assert (await ver(numero=9)).startswith("Não há questão 9")
        assert (await ver()).startswith("Material: Lista de Matemática (2 questões)")

    asyncio.run(rodar())
