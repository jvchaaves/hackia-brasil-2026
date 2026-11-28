import asyncio
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import ferramentas  # noqa: E402
from ferramentas import Canal, Tutor, validar_elemento  # noqa: E402
from livekit.agents import ToolError  # noqa: E402
from medicao import Medicao, percentil, tabela  # noqa: E402
from transcricao import Transcricao  # noqa: E402


class SalaFalsa:
    def __init__(self, conectada: bool = True, falha: bool = False):
        self.conectada, self.falha, self.enviados = conectada, falha, []
        self.local_participant = self

    def isconnected(self) -> bool:
        return self.conectada

    async def publish_data(self, payload, *, reliable=True, topic=""):
        if self.falha:
            raise ConnectionError("sem rede")
        self.enviados.append((topic, reliable, json.loads(payload)))


def rodar(coro_fn):
    async def principal():
        resultado = await coro_fn()
        await asyncio.sleep(0)
        await asyncio.sleep(0)
        return resultado

    return asyncio.run(principal())


@pytest.fixture
def aula(tmp_path):
    ferramentas.abrir_registro(tmp_path / "aula.jsonl")
    sala = SalaFalsa()
    tutor = Tutor(instructions="x", canal=Canal(sala), plano={"roteiro": [{"bloco_id": "b1"}]}, aluno={"preferencias": []})
    yield tutor, sala, tmp_path / "aula.jsonl"
    ferramentas._arquivo_aula = None
    ferramentas.ligar_banco(None)


ELEMENTOS = [
    {"id": "t", "tipo": "titulo", "conteudo": {"texto": "Meiose"}},
    {"id": "fases", "tipo": "diagrama", "area": "esquerda", "conteudo": {"forma": "fluxo", "nos": [{"id": "a", "texto": "Prófase I"}, {"id": "b", "texto": "Metáfase I"}]}},
    {"id": "cel", "tipo": "figura", "area": "sup_dir", "conteudo": {"peca": "celula", "legenda": "2n"}},
    {"id": "eq", "tipo": "formula", "area": "inf_centro", "conteudo": {"tex": "2n \\to n"}},
    {"id": "g", "tipo": "grafico_funcao", "area": "centro", "conteudo": {"expressao": "x^2 - 4", "x": [-3, 3]}},
    {"id": "ideias", "tipo": "texto", "conteudo": {"itens": ["duas divisões", "quatro células"]}},
    {"id": "s1", "tipo": "seta", "conteudo": {"de": "cel", "para": "fases"}},
    {"id": "d1", "tipo": "destaque", "conteudo": {"alvo": "cel", "estilo": "circulo"}},
]


def test_elementos_validos_da_d15():
    assert [validar_elemento(e) for e in ELEMENTOS] == [None] * len(ELEMENTOS)


@pytest.mark.parametrize(
    "elemento, trecho",
    [
        ({"tipo": "titulo", "conteudo": {"texto": "x"}}, "sem id"),
        ({"id": "a", "tipo": "video", "conteudo": {}}, "tipo inválido"),
        ({"id": "a", "tipo": "titulo", "area": "meio", "conteudo": {"texto": "x"}}, "área inválida"),
        ({"id": "a", "tipo": "formula", "conteudo": {}}, "precisa de tex"),
        ({"id": "a", "tipo": "texto", "conteudo": {"itens": ["1", "2", "3", "4", "5"]}}, "até 4"),
        ({"id": "a", "tipo": "diagrama", "conteudo": {"forma": "arvore", "nos": [{"id": "x", "texto": "x"}]}}, "fluxo, ciclo ou mapa"),
        ({"id": "a", "tipo": "figura", "conteudo": {"peca": "dna"}}, "peca deve ser"),
        ({"id": "a", "tipo": "destaque", "conteudo": {"alvo": "b", "estilo": "brilho"}}, "estilo"),
        ("texto solto", "objeto"),
    ],
)
def test_elementos_invalidos(elemento, trecho):
    assert trecho in validar_elemento(elemento)


def test_desenhar_publica_payload_d08(aula):
    tutor, sala, arquivo = aula
    entrada = [{**ELEMENTOS[1], "extra": "lixo"}, ELEMENTOS[0]]
    resultado = rodar(lambda: tutor.desenhar(entrada))
    assert resultado.startswith("desenhado.")
    assert "- t, titulo, no topo: Meiose" in resultado and "- fases, diagrama, coluna da esquerda" in resultado
    topico, confiavel, payload = sala.enviados[0]
    assert (topico, confiavel) == ("quadro", True)
    assert set(payload) == {"tipo", "elementos", "seq"}
    assert payload["tipo"] == "desenhar"
    assert payload["elementos"] == [
        {"id": "fases", "tipo": "diagrama", "conteudo": ELEMENTOS[1]["conteudo"], "area": "esquerda"},
        {"id": "t", "tipo": "titulo", "conteudo": {"texto": "Meiose"}},
    ]
    registro = [json.loads(ln) for ln in arquivo.read_text().splitlines()]
    assert registro[0]["evento"] == "quadro" and registro[0]["payload"] == payload


def test_desenhar_invalido_devolve_erro_e_nao_publica(aula):
    tutor, sala, _ = aula
    with pytest.raises(ToolError, match="área inválida"):
        rodar(lambda: tutor.desenhar([{"id": "a", "tipo": "titulo", "area": "meio", "conteudo": {"texto": "x"}}]))
    with pytest.raises(ToolError):
        rodar(lambda: tutor.desenhar([]))
    assert sala.enviados == []


def test_limpar_destacar_roteiro(aula):
    tutor, sala, _ = aula
    rodar(lambda: tutor.limpar_quadro())
    rodar(lambda: tutor.desenhar([ELEMENTOS[2]]))
    rodar(lambda: tutor.destacar("cel"))
    rodar(lambda: tutor.destacar("cel", "caixa"))
    rodar(lambda: tutor.mostrar_roteiro(["Ponte", "Bloco 1"], 1))
    payloads = [p for _, _, p in sala.enviados]
    sem_seq = [{k: v for k, v in p.items() if k != "seq"} for p in payloads]
    assert sem_seq == [
        {"tipo": "limpar_quadro"},
        {"tipo": "desenhar", "elementos": [ELEMENTOS[2]]},
        {"tipo": "destacar", "id": "cel"},
        {"tipo": "destacar", "id": "cel", "estilo": "caixa"},
        {"tipo": "roteiro", "passos": ["Ponte", "Bloco 1"], "atual": 1},
    ]
    seqs = [p["seq"] for p in payloads]
    assert seqs == sorted(set(seqs))
    with pytest.raises(ToolError):
        rodar(lambda: tutor.destacar("cel", "brilho"))
    with pytest.raises(ToolError, match="não está no quadro"):
        rodar(lambda: tutor.destacar("fantasma"))
    with pytest.raises(ToolError):
        rodar(lambda: tutor.mostrar_roteiro(["a"], 3))


def test_checagem_alerta_e_mascote(aula):
    tutor, sala, arquivo = aula
    rodar(lambda: tutor.registrar_checagem("O que é meiose?", "certa", 1, "lembrou das duas divisões"))
    rodar(lambda: tutor.alertar_responsavel("sofrimento", "disse que está muito triste"))
    with pytest.raises(ToolError):
        rodar(lambda: tutor.registrar_checagem("x", "quase", 0))
    assert [(t, p) for t, _, p in sala.enviados] == [("mascote", {"estado": "comemorando"}), ("mascote", {"estado": "cuidado"})]
    eventos = [json.loads(ln) for ln in arquivo.read_text().splitlines()]
    assert eventos[0]["evento"] == "checagem" and eventos[0]["resultado"] == "certa" and eventos[0]["dicas_usadas"] == 1
    assert eventos[1]["evento"] == "alerta" and eventos[1]["revisao_humana"] is True


def test_progresso_modo_encerrar(aula):
    tutor, _, arquivo = aula
    assert rodar(lambda: tutor.salvar_progresso("b1")) == "progresso salvo"
    with pytest.raises(ToolError, match="b1"):
        rodar(lambda: tutor.salvar_progresso("b9"))
    with pytest.raises(ToolError):
        rodar(lambda: tutor.mudar_modo("rapido"))
    rodar(lambda: tutor.encerrar_aula())
    assert tutor.encerrando
    eventos = [json.loads(ln)["evento"] for ln in arquivo.read_text().splitlines()]
    assert eventos == ["progresso", "encerrar_aula"]


def test_sem_sala_ou_com_falha_nao_quebra(tmp_path):
    ferramentas.abrir_registro(tmp_path / "aula.jsonl")
    for canal in (Canal(None), Canal(SalaFalsa(conectada=False)), Canal(SalaFalsa(falha=True))):
        tutor = Tutor(instructions="x", canal=canal)
        assert rodar(lambda: tutor.desenhar([ELEMENTOS[0]])).startswith("desenhado.")
        assert rodar(lambda: tutor.registrar_checagem("p", "certa", 0)) == "registrado"
        assert "Meiose" in rodar(lambda: tutor.ver_quadro())
        tutor.republicar_quadro()
    ferramentas._arquivo_aula = None


def test_ver_quadro_e_resumo_por_posicao(aula):
    tutor, _, _ = aula
    assert rodar(lambda: tutor.ver_quadro()) == "Quadro vazio."
    rodar(lambda: tutor.desenhar(ELEMENTOS[:3]))
    rodar(lambda: tutor.desenhar([ELEMENTOS[5]]))
    resumo = rodar(lambda: tutor.ver_quadro())
    assert resumo.splitlines() == [
        "Quadro agora, em ordem de leitura:",
        "- t, titulo, no topo: Meiose",
        "- fases, diagrama, coluna da esquerda: fluxo: Prófase I → Metáfase I",
        "- ideias, texto, em cima no meio: 1. duas divisões; 2. quatro células",
        "- cel, figura, em cima à direita: celula, 2n",
    ]


def test_nao_ha_ferramenta_de_apagar(aula):
    tutor, _, _ = aula
    assert not hasattr(tutor, "apagar")

def test_novo_tema_abre_folha_limpa_guarda_as_anteriores_e_registra(aula):
    tutor, sala, arquivo = aula
    tutor.aluno["preferencias"] = ["roteiro_visivel"]
    rodar(lambda: tutor.desenhar(ELEMENTOS[:2]))
    rodar(lambda: tutor.mostrar_roteiro(["Ponte", "Bloco 1"], 1))
    sala.enviados.clear()
    resultado = rodar(lambda: tutor.novo_tema("Matemática", "frações"))
    sem_seq = [{k: v for k, v in p.items() if k != "seq"} for t, _, p in sala.enviados if t == "quadro"]
    assert sem_seq == [
        {"tipo": "limpar_quadro"},
        {"tipo": "focar_pagina", "pagina": 2},
        {"tipo": "estado_completo", "pagina": 2, "elementos": [], "roteiro": None},
    ]
    assert tutor.espelho.elementos == [] and tutor.espelho.roteiro is None
    assert tutor.espelho.atual == 2 and [e["elemento"]["id"] for e in tutor.espelho.paginas[0]] == ["t", "fases"]
    assert "não tem o material da escola" in resultado and "não invente capítulo nem página" in resultado
    assert "sondagem" in resultado and "mostrar_roteiro" in resultado and "folhas anteriores ficam guardadas" in resultado
    assert tutor.plano["tema"] == "frações" and tutor.plano["sem_material"] is True
    eventos = [json.loads(ln) for ln in arquivo.read_text().splitlines()]
    (novo,) = [e for e in eventos if e["evento"] == "novo_tema"]
    assert {"evento": "novo_tema", "disciplina": "Matemática", "tema": "frações"}.items() <= novo.items()
    assert eventos.index(novo) < next(i for i, e in enumerate(eventos) if e.get("payload", {}).get("tipo") == "limpar_quadro")
    with pytest.raises(ToolError):
        rodar(lambda: tutor.novo_tema("", "frações"))


def test_estado_completo_quando_o_quadro_entra(aula, monkeypatch):
    tutor, sala, _ = aula
    monkeypatch.setattr(ferramentas, "ATRASO_REPUBLICAR", 0)
    rodar(lambda: tutor.desenhar([ELEMENTOS[0], ELEMENTOS[5]]))
    rodar(lambda: tutor.destacar("ideias", "caixa"))
    rodar(lambda: tutor.mostrar_roteiro(["Ponte", "Bloco 1"], 0))
    sala.enviados.clear()
    quadro = SimpleNamespace(identity="quadro-x", attributes={"papel": "quadro"})
    mascote = SimpleNamespace(identity="mascote-x", attributes={"papel": "mascote"})

    async def entrar():
        assert not tutor.quadro_entrou(mascote)
        assert not tutor.quadro_entrou(quadro, {"lk.agent.state": "x"})
        assert tutor.quadro_entrou(quadro)
        await asyncio.sleep(0.01)

    rodar(entrar)
    ((topico, confiavel, payload),) = sala.enviados
    assert (topico, confiavel, payload["tipo"], payload["pagina"]) == ("quadro", True, "estado_completo", 1)
    assert payload["elementos"] == [
        {"id": "t", "tipo": "titulo", "conteudo": {"texto": "Meiose"}, "area": "topo"},
        {"id": "ideias", "tipo": "texto", "conteudo": ELEMENTOS[5]["conteudo"], "area": "sup_esq"},
        {"id": "destaque-ideias", "tipo": "destaque", "conteudo": {"alvo": "ideias", "estilo": "caixa"}},
    ]
    assert payload["roteiro"] == {"passos": ["Ponte", "Bloco 1"], "atual": 0}
    assert isinstance(payload["seq"], int)


def test_agent_liga_quadro_nos_eventos_da_sala(aula, monkeypatch):
    monkeypatch.setattr("dotenv.load_dotenv", lambda *a, **k: False)
    import agent
    from livekit.rtc import EventEmitter

    tutor, sala, _ = aula
    monkeypatch.setattr(ferramentas, "ATRASO_REPUBLICAR", 0)
    quadro = SimpleNamespace(identity="quadro-x", attributes={"papel": "quadro"})
    room = EventEmitter()
    room.remote_participants = {}

    async def principal():
        agent.ligar_quadro(SimpleNamespace(room=room), tutor)
        room.emit("participant_connected", quadro)
        room.emit("participant_attributes_changed", {"papel": "quadro"}, quadro)
        await asyncio.sleep(0.01)

    rodar(principal)
    assert [p["tipo"] for _, _, p in sala.enviados] == ["estado_completo", "estado_completo"]


class BancoFalso:
    def __init__(self, falha: bool = False):
        self.falha, self.eventos, self.falas, self.fechado = falha, [], [], False

    def enviar(self, evento):
        if self.falha:
            raise RuntimeError("banco caiu")
        self.eventos.append(evento)

    def fala(self, quem, texto, instante_ms):
        if self.falha:
            raise RuntimeError("banco caiu")
        self.falas.append((quem, texto, instante_ms))

    async def fechar(self):
        self.fechado = True


@pytest.fixture
def banco():
    b = BancoFalso()
    ferramentas.ligar_banco(b)
    yield b
    ferramentas.ligar_banco(None)


def test_alerta_chega_ao_banco(aula, banco):
    tutor, _, arquivo = aula
    rodar(lambda: tutor.alertar_responsavel("autolesao", "eu queria sumir"))
    rodar(lambda: tutor.registrar_checagem("p", "errada", 2, "travou"))
    assert banco.eventos[0] == {"evento": "alerta", "tipo": "autolesao", "trecho": "eu queria sumir", "revisao_humana": True}
    assert banco.eventos[1]["evento"] == "checagem"
    assert [json.loads(ln)["evento"] for ln in arquivo.read_text().splitlines()] == ["alerta", "checagem"]


def test_banco_sem_arquivo_e_banco_com_falha_nao_quebram(banco, tmp_path):
    ferramentas._arquivo_aula = None
    ferramentas.registrar({"evento": "progresso", "bloco_id": "b1"})
    assert banco.eventos == [{"evento": "progresso", "bloco_id": "b1"}]
    ferramentas.ligar_banco(BancoFalso(falha=True))
    tutor = Tutor(instructions="x")
    assert rodar(lambda: tutor.alertar_responsavel("sofrimento", "x")).startswith("responsável")
    t = Transcricao(tmp_path / "t.jsonl", inicio=0.0, banco=BancoFalso(falha=True))
    t.item_adicionado(ev(item=ev(role="user", text_content="oi", created_at=1.0)))
    assert (tmp_path / "t.jsonl").read_text().strip()


def test_alerta_da_ferramenta_vira_post_em_eventos_com_banco_real():
    from banco import Banco

    pedidos = []

    async def transporte(metodo, url, cabecalhos, corpo):
        pedidos.append((metodo, url, corpo))
        return 201

    async def principal():
        b = Banco("https://x.supabase.co", "chave", "3f2b8c1e-6a4d-4e2b-9c1a-7d5e8f9a0b1c", transporte=transporte)
        ferramentas.ligar_banco(b)
        tutor = Tutor(instructions="x")
        await tutor.registrar_checagem("p", "certa", 0)
        await tutor.alertar_responsavel("violencia", "ele me bate")
        await b.fechar()

    try:
        asyncio.run(principal())
    finally:
        ferramentas.ligar_banco(None)
    ((metodo, url, corpo),) = pedidos
    assert (metodo, url) == ("POST", "https://x.supabase.co/rest/v1/eventos")
    assert corpo["tipo"] == "aula.alerta_responsavel" and corpo["dados"]["tipo"] == "seguranca"
    assert corpo["dados"]["trecho"] == "ele me bate"


def test_fala_chega_ao_banco(tmp_path):
    b = BancoFalso()
    t = Transcricao(tmp_path / "t.jsonl", inicio=100.0, banco=b)
    t.item_adicionado(ev(item=ev(role="user", text_content="não entendi", created_at=101.5)))
    t.item_adicionado(ev(item=ev(role="assistant", text_content="Vamos ver.", created_at=102.0)))
    t.item_adicionado(ev(item=ev(role="system", text_content="x", created_at=103.0)))
    assert b.falas == [("aluno", "não entendi", 1500), ("tutor", "Vamos ver.", 2000)]


def test_agent_liga_e_fecha_o_banco(tmp_path, monkeypatch):
    monkeypatch.setattr("dotenv.load_dotenv", lambda *a, **k: False)
    import agent

    callbacks = []
    ctx = SimpleNamespace(add_shutdown_callback=callbacks.append)
    t = Transcricao(tmp_path / "t.jsonl")
    agent.ligar_banco(ctx, None, t)
    assert callbacks == [] and ferramentas._banco is None and t.banco is None
    b = BancoFalso()
    agent.ligar_banco(ctx, b, t)
    assert ferramentas._banco is b and t.banco is b
    ((fechar,),) = [callbacks]
    assert fechar.__code__.co_argcount == 0
    asyncio.run(fechar())
    assert b.fechado and ferramentas._banco is None and t.banco is None


def ev(**kw):
    return SimpleNamespace(**kw)


def test_medicao_turno_e_interrupcao(tmp_path):
    m = Medicao(tmp_path / "m.jsonl")
    m.usuario_mudou(ev(old_state="listening", new_state="speaking", created_at=10.0))
    m.usuario_mudou(ev(old_state="speaking", new_state="listening", created_at=11.0))
    m.transcrito(ev(is_final=True, transcript="o que é meiose", created_at=11.4))
    m.metrica(ev(metrics=ev(type="realtime_model_metrics", timestamp=11.1, ttft=0.5)))
    m.agente_mudou(ev(old_state="thinking", new_state="speaking", created_at=12.0))
    m.metrica(ev(metrics=ev(type="tts_metrics", ttfb=0.3)))
    m.usuario_mudou(ev(old_state="listening", new_state="speaking", created_at=13.0))
    m.agente_mudou(ev(old_state="speaking", new_state="listening", created_at=13.2))
    m.item_adicionado(ev(item=ev(role="user", text_content="o que é meiose", metrics={})))
    m.item_adicionado(ev(item=ev(role="assistant", text_content="Boa pergunta.", interrupted=True, metrics={"e2e_latency": 0.95})))
    m.fechar_todos()
    (linha,) = [json.loads(ln) for ln in (tmp_path / "m.jsonl").read_text().splitlines()]
    assert linha["texto_aluno"] == "o que é meiose"
    assert linha["ate_primeiro_texto_s"] == 0.6
    assert linha["texto_ao_audio_s"] == 0.4
    assert linha["total_s"] == 1.0
    assert linha["tts_ttfb_s"] == 0.3
    assert linha["transcricao_s"] == 0.4
    assert linha["e2e_sdk_s"] == 0.95
    assert linha["interrompida"] is True and linha["parada_s"] == 0.2


def test_eventos_reais_do_sdk(tmp_path):
    from livekit.agents import AgentSession, llm
    from livekit.agents.metrics import RealtimeModelMetrics, TTSMetrics
    from livekit.agents.voice.events import (
        AgentStateChangedEvent,
        ConversationItemAddedEvent,
        MetricsCollectedEvent,
        UserInputTranscribedEvent,
        UserStateChangedEvent,
    )

    sala = SalaFalsa()

    async def principal():
        session = AgentSession()
        m = Medicao(tmp_path / "m.jsonl")
        m.ligar(session)
        Transcricao(tmp_path / "t.jsonl", inicio=0.0).ligar(session)
        tutor = Tutor(instructions="x", canal=Canal(sala))
        session.on("user_state_changed", tutor._usuario_mudou)
        session.on("agent_state_changed", tutor._agente_mudou)
        session.emit("user_state_changed", UserStateChangedEvent(old_state="listening", new_state="speaking", created_at=10.0))
        session.emit("user_state_changed", UserStateChangedEvent(old_state="speaking", new_state="listening", created_at=11.0))
        session.emit("user_input_transcribed", UserInputTranscribedEvent(transcript="oi", is_final=True, created_at=11.3))
        rt = RealtimeModelMetrics(
            request_id="r", timestamp=11.1, ttft=0.5,
            input_token_details=RealtimeModelMetrics.InputTokenDetails(),
            output_token_details=RealtimeModelMetrics.OutputTokenDetails(),
        )
        session.emit("metrics_collected", MetricsCollectedEvent(metrics=rt))
        session.emit("agent_state_changed", AgentStateChangedEvent(old_state="thinking", new_state="speaking", created_at=12.0))
        tts = TTSMetrics(label="t", request_id="t", timestamp=12.0, ttfb=0.25, duration=1.0, audio_duration=1.0, cancelled=False, characters_count=5, streamed=True)
        session.emit("metrics_collected", MetricsCollectedEvent(metrics=tts))
        session.emit("agent_state_changed", AgentStateChangedEvent(old_state="speaking", new_state="listening", created_at=13.0))
        usuario = llm.ChatMessage(role="user", content=["oi"], created_at=10.0)
        tutor_msg = llm.ChatMessage(role="assistant", content=["Olá!"], created_at=12.0, metrics={"e2e_latency": 1.0})
        session.emit("conversation_item_added", ConversationItemAddedEvent(item=usuario))
        session.emit("conversation_item_added", ConversationItemAddedEvent(item=tutor_msg))
        m.fechar_todos()
        await asyncio.sleep(0)

    asyncio.run(principal())
    (linha,) = [json.loads(ln) for ln in (tmp_path / "m.jsonl").read_text().splitlines()]
    assert (linha["ate_primeiro_texto_s"], linha["tts_ttfb_s"], linha["total_s"], linha["e2e_sdk_s"]) == (0.6, 0.25, 1.0, 1.0)
    assert linha["texto_aluno"] == "oi" and linha["texto_tutor"] == "Olá!"
    transcricao = [json.loads(ln) for ln in (tmp_path / "t.jsonl").read_text().splitlines()]
    assert transcricao == [{"quem": "aluno", "texto": "oi", "instante_ms": 10000}, {"quem": "tutor", "texto": "Olá!", "instante_ms": 12000}]
    assert [p["estado"] for _, _, p in sala.enviados] == ["ouvindo", "pensando", "falando", "ouvindo"]


def test_tabela_mediana_p90():
    linhas = [{"turno": i, "texto_aluno": f"fala {i}", "total_s": float(i), "parada_s": None} for i in range(1, 11)]
    saida = tabela(linhas)
    assert "fala 10" in saida
    mediana = next(ln for ln in saida.splitlines() if "mediana" in ln)
    p90 = next(ln for ln in saida.splitlines() if "P90" in ln)
    assert "5.50" in mediana and "9.00" in p90
    assert percentil([1, 2, 3], 90) == 3


def test_transcricao(tmp_path):
    t = Transcricao(tmp_path / "t.jsonl", inicio=100.0)
    t.item_adicionado(ev(item=ev(role="user", text_content="oi", created_at=101.5)))
    t.item_adicionado(ev(item=ev(role="assistant", text_content="Olá, Ana!", created_at=102.0)))
    t.item_adicionado(ev(item=ev(role="system", text_content="x", created_at=103.0)))
    linhas = [json.loads(ln) for ln in (tmp_path / "t.jsonl").read_text().splitlines()]
    assert linhas == [
        {"quem": "aluno", "texto": "oi", "instante_ms": 1500},
        {"quem": "tutor", "texto": "Olá, Ana!", "instante_ms": 2000},
    ]


# ---------- Caderno: ilustração, folhas, foco e pacotes ----------

def ilustracao(id_="il", n_formas=2, n_pontos=3, area=None, **extra):
    formas = [{"tipo": "linha", "pontos": [[i * 3.14159, 50] for i in range(n_pontos)], "cor": "azul"} for _ in range(n_formas - 1)]
    formas.append({"tipo": "rotulo", "x": 10, "y": 90, "texto": "bloco"})
    el = {"id": id_, "tipo": "ilustracao", "conteudo": {"descricao": "bloco descendo a rampa", "formas": formas, **extra}}
    return {**el, "area": area} if area else el


def test_ilustracao_valida_e_limpa_so_o_contrato(aula):
    tutor, sala, _ = aula
    sujo = ilustracao()
    sujo["conteudo"]["estilo"] = "fill:red"
    sujo["conteudo"]["formas"][0]["onclick"] = "x"
    sujo["conteudo"]["formas"][0]["pontos"][1] = [3.14159, 49.96]
    assert validar_elemento(sujo) is None
    rodar(lambda: tutor.desenhar([sujo]))
    ((_, _, payload),) = sala.enviados
    assert payload["elementos"] == [{
        "id": "il", "tipo": "ilustracao",
        "conteudo": {
            "descricao": "bloco descendo a rampa",
            "formas": [
                {"tipo": "linha", "pontos": [[0, 50], [3.1, 50], [6.3, 50]], "cor": "azul"},
                {"tipo": "rotulo", "x": 10, "y": 90, "texto": "bloco"},
            ],
        },
    }]
    assert "il, ilustracao, em cima à esquerda: bloco descendo a rampa" in rodar(lambda: tutor.ver_quadro())


def _com(**mudar):
    el = ilustracao()
    c = el["conteudo"]
    for chave, valor in mudar.items():
        if chave == "forma0":
            c["formas"][0] = valor
        elif chave == "rotulo":
            c["formas"][-1] = {**c["formas"][-1], **valor}
        else:
            c[chave] = valor
    return el


@pytest.mark.parametrize(
    "elemento, trecho",
    [
        (_com(descricao=""), "descricao"),
        (_com(descricao="x" * 121), "120"),
        (_com(descricao="veja <b>isto</b>"), "sem marcação"),
        (_com(descricao="fonte https://exemplo.com"), "link"),
        (_com(formas=[]), "1 a 40"),
        (_com(formas=[{"tipo": "rotulo", "x": 1, "y": 1, "texto": "a"}] * 41), "1 a 40"),
        (_com(forma0={"tipo": "linha", "pontos": [[0, 0]]}), "2 a 48"),
        (_com(forma0={"tipo": "linha", "pontos": [[0, 0]] * 49}), "2 a 48"),
        (_com(forma0={"tipo": "linha", "pontos": [[0, 0], [101, 5]]}), "0 a 100"),
        (_com(forma0={"tipo": "linha", "pontos": [[0, 0], [-1, 5]]}), "0 a 100"),
        (_com(forma0={"tipo": "linha", "pontos": [[0, 0], [True, 5]]}), "0 a 100"),
        (_com(forma0={"tipo": "linha", "pontos": [[0, 0], [float("nan"), 5]]}), "0 a 100"),
        (_com(forma0={"tipo": "linha", "pontos": [[0, 0], [1, 2, 3]]}), "[x, y]"),
        (_com(forma0={"tipo": "linha", "pontos": [[0, 0], [1, 1]], "cor": "#ff0000"}), "cor deve ser"),
        (_com(forma0={"tipo": "circulo", "x": 5}), "r de 0,5 a 50"),
        (_com(forma0={"tipo": "caminho", "d": "M0 0 A 5 5 0 0 1 10 10"}), "M L H V C S Q T Z"),
        (_com(forma0={"tipo": "estrela"}), "caminho, circulo, linha ou rotulo"),
        (_com(forma0={"tipo": "circulo", "x": 5, "y": 5, "r": 3, "preenchimento": "roxo"}), "preenchimento deve ser"),
        (_com(forma0="M0 0 L10 10"), "objeto"),
        (_com(rotulo={"texto": "x" * 41}), "40"),
        (_com(rotulo={"texto": "<script>"}), "sem marcação"),
        (_com(rotulo={"x": 150}), "0 a 100"),
        ({"id": "il", "tipo": "ilustracao", "conteudo": {"descricao": "x"}}, "formas deve ser lista"),
    ],
)
def test_ilustracao_fora_do_contrato_e_recusada(aula, elemento, trecho):
    tutor, sala, _ = aula
    assert trecho in validar_elemento(elemento)
    with pytest.raises(ToolError, match="desenho inválido"):
        rodar(lambda: tutor.desenhar([elemento]))
    assert sala.enviados == []


def test_ilustracao_no_maximo_do_contrato_cabe_num_pacote(aula):
    tutor, sala, _ = aula
    formas = [{"tipo": "linha", "pontos": [[99.99, 99.99]] * 32, "cor": "vermelho"} for _ in range(20)]
    maxima = {"id": "grande", "tipo": "ilustracao", "conteudo": {"descricao": "ç" * 120, "formas": formas}}
    rodar(lambda: tutor.desenhar([maxima]))
    ((_, _, payload),) = sala.enviados
    assert ferramentas.tamanho(payload) <= ferramentas.LIMITE_PACOTE


def test_desenho_grande_demais_e_recusado(aula):
    tutor, sala, _ = aula
    with pytest.raises(ToolError, match="grande demais"):
        rodar(lambda: tutor.desenhar([{"id": "x", "tipo": "texto", "conteudo": {"texto": "palavra " * 3000}}]))
    assert sala.enviados == []


def test_colisao_abre_folha_avisa_o_foco_e_preserva_a_anterior(aula):
    tutor, sala, arquivo = aula
    rodar(lambda: tutor.desenhar([ELEMENTOS[0], ELEMENTOS[1]]))
    sala.enviados.clear()
    resultado = rodar(lambda: tutor.desenhar([{"id": "nova", "tipo": "texto", "area": "inf_esq", "conteudo": {"texto": "x"}}]))
    assert [p["tipo"] for _, _, p in sala.enviados] == ["desenhar", "focar_pagina"]
    assert sala.enviados[1][2]["pagina"] == 2
    assert [[e["elemento"]["id"] for e in f] for f in tutor.espelho.paginas] == [["t", "fases"], ["nova"]]
    assert resultado.startswith("desenhado. Caderno com 2 folhas: 1. Meiose, 2 elementos; 2. x, 1 elemento.")
    sala.enviados.clear()
    rodar(lambda: tutor.destacar("fases"))
    assert [(p["tipo"], p.get("pagina")) for _, _, p in sala.enviados] == [("destacar", None), ("focar_pagina", 1)]
    gravados = [json.loads(ln)["payload"]["tipo"] for ln in arquivo.read_text().splitlines()]
    assert gravados.count("focar_pagina") == 2


def test_focar_pagina_publica_e_valida(aula):
    tutor, sala, _ = aula
    rodar(lambda: tutor.desenhar([ELEMENTOS[1]]))
    rodar(lambda: tutor.desenhar([{**ELEMENTOS[2], "area": "esquerda", "id": "outra"}]))
    sala.enviados.clear()
    resultado = rodar(lambda: tutor.focar_pagina(1))
    (_, _, foto), (_, _, payload) = sala.enviados
    assert foto["tipo"] == "estado_completo" and foto["pagina"] == 1  # quadro reconectado também vê a folha antiga
    assert {k: v for k, v in payload.items() if k != "seq"} == {"tipo": "focar_pagina", "pagina": 1}
    assert resultado.startswith("folha 1 em foco.") and "Desenho novo vai para a folha 2." in resultado
    for ruim in (0, 3, True):
        with pytest.raises(ToolError, match="entre 1 e 2"):
            rodar(lambda: tutor.focar_pagina(ruim))
    assert len(sala.enviados) == 2
    sala.enviados.clear()
    rodar(lambda: tutor.desenhar([{"id": "y", "tipo": "texto", "conteudo": {"texto": "y"}}]))
    assert [(p["tipo"], p.get("pagina")) for _, _, p in sala.enviados] == [("desenhar", None), ("focar_pagina", 2)]
    assert tutor.espelho.pagina_de("y") == 2


def test_limpar_quadro_nao_cria_folha_vazia_espuria(aula):
    tutor, sala, _ = aula
    rodar(lambda: tutor.limpar_quadro())
    rodar(lambda: tutor.desenhar([ELEMENTOS[0]]))
    rodar(lambda: tutor.limpar_quadro())
    rodar(lambda: tutor.limpar_quadro())
    assert tutor.espelho.atual == 2
    assert [p["tipo"] for _, _, p in sala.enviados] == ["limpar_quadro", "desenhar", "limpar_quadro", "focar_pagina", "limpar_quadro"]


def test_reconexao_da_folha_atual_sem_folha_espuria(aula, monkeypatch):
    tutor, sala, _ = aula
    monkeypatch.setattr(ferramentas, "ATRASO_REPUBLICAR", 0)
    rodar(lambda: tutor.desenhar([ELEMENTOS[0], ELEMENTOS[1]]))
    rodar(lambda: tutor.limpar_quadro())
    rodar(lambda: tutor.desenhar([ELEMENTOS[2], ELEMENTOS[3]]))
    rodar(lambda: tutor.focar_pagina(1))
    antes = [[(e["elemento"], e["area"]) for e in f] for f in tutor.espelho.paginas]
    sala.enviados.clear()
    quadro = SimpleNamespace(identity="quadro-x", attributes={"papel": "quadro"})

    async def reconectar_tres_vezes():
        for _ in range(3):
            tutor.quadro_entrou(quadro)
            await asyncio.sleep(0.01)

    rodar(reconectar_tres_vezes)
    assert [(p["tipo"], p["pagina"]) for _, _, p in sala.enviados] == [("estado_completo", 2)] * 3
    assert [e["id"] for e in sala.enviados[0][2]["elementos"]] == ["cel", "eq"]
    assert [[(e["elemento"], e["area"]) for e in f] for f in tutor.espelho.paginas] == antes
    assert tutor.espelho.atual == 2 and tutor.espelho.foco == 2


def test_folha_pesada_vai_em_varios_pacotes_e_refaz_a_mesma_folha(aula, monkeypatch):
    from quadro_estado import Quadro

    tutor, sala, arquivo = aula
    monkeypatch.setattr(ferramentas, "ATRASO_REPUBLICAR", 0)
    areas = ["sup_esq", "sup_centro", "sup_dir", "inf_esq", "inf_centro", "inf_dir"]
    pesadas = [ilustracao(f"il{i}", n_formas=20, n_pontos=32, area=a) for i, a in enumerate(areas)]
    rodar(lambda: tutor.desenhar(pesadas))
    rodar(lambda: tutor.destacar("il0"))
    desenho = [p for _, _, p in sala.enviados]
    assert len(desenho) > 2 and all(p["tipo"] in ("desenhar", "destacar") for p in desenho)
    sala.enviados.clear()
    quadro = SimpleNamespace(identity="quadro-x", attributes={"papel": "quadro"})

    async def reconectar():
        tutor.quadro_entrou(quadro)
        await asyncio.sleep(0.01)

    rodar(reconectar)
    foto = [p for _, _, p in sala.enviados]
    assert len(foto) > 1 and foto[0]["tipo"] == "estado_completo" and foto[0]["pagina"] == 1
    assert all(p["tipo"] == "desenhar" for p in foto[1:])
    assert all(len(ferramentas._json(p).encode()) <= ferramentas.LIMITE_PACOTE for p in desenho + foto)
    seqs = [p["seq"] for p in desenho + foto]
    assert seqs == sorted(set(seqs))

    def folha(q):
        return [(e["elemento"], e["area"]) for e in q.paginas[-1]]

    cliente = Quadro()
    for p in foto:
        cliente.aplicar(p)
    assert cliente.atual == 1 and folha(cliente) == folha(tutor.espelho)
    revisao = Quadro()
    for ln in arquivo.read_text().splitlines():
        revisao.aplicar(json.loads(ln)["payload"])
    assert revisao.atual == 1 and folha(revisao) == folha(tutor.espelho)
    assert len(folha(tutor.espelho)) == 7


def test_partir_mantem_evento_pequeno_inteiro():
    pequeno = {"tipo": "desenhar", "elementos": [ELEMENTOS[0]]}
    assert ferramentas.partir(pequeno) == [pequeno]
    assert ferramentas.partir({"tipo": "limpar_quadro"}) == [{"tipo": "limpar_quadro"}]


def test_canal_nao_publica_pacote_acima_do_limite_do_livekit():
    sala = SalaFalsa()

    async def principal():
        Canal(sala).publicar("quadro", {"x": "a" * (16 * 1024)})
        Canal(sala).publicar("quadro", {"x": "a"})
        await asyncio.sleep(0)

    asyncio.run(principal())
    assert [p for _, _, p in sala.enviados] == [{"x": "a"}]


def test_normalizar_caminho_igual_ao_do_site():
    from ferramentas import normalizar_caminho
    assert normalizar_caminho("M10,10 C 20 0, 40 0, 50 10 Q 60 20 50 30 Z") == "M 10 10 C 20 0 40 0 50 10 Q 60 20 50 30 Z"
    assert normalizar_caminho("M 1e3 5 L 0.25 -40") == "M 110 5 L 0.3 -10"
    assert normalizar_caminho('M0 0 L10 10"/><script>') is None
    assert normalizar_caminho("L 1 1") is None


def test_ilustrar_encomenda_e_publica_sem_segurar_a_fala(aula, monkeypatch):
    import desenhista
    tutor, sala, _ = aula
    pedidos = []

    async def falso(pedido, contexto=""):
        pedidos.append((pedido, contexto))
        await asyncio.sleep(0)
        yield "corpo humano", (
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" onload="x()">'
            '<defs><linearGradient id="pele"><stop offset="0" stop-color="#f4b"/></linearGradient></defs>'
            '<path d="M50 10 C 60 10 60 25 50 25 Z" fill="url(#pele)" style="x"/><script>alert(1)</script>'
            '<image href="https://x"/><text x="70" y="60">ovário</text></svg>'), True

    monkeypatch.setattr(desenhista, "desenhar_aos_poucos", falso)

    async def fluxo():
        resposta = await tutor.ilustrar("corpo humano de frente, marcando os ovários", "esquerda", "corpo")
        assert "encomendado" in resposta
        for _ in range(5):
            await asyncio.sleep(0)
        return resposta

    rodar(fluxo)
    rascunho, el = [e for _, _, p in sala.enviados if p["tipo"] == "desenhar" for e in p["elementos"]]
    assert rascunho["id"] == el["id"] == "corpo", "o rascunho aparece na hora e o desenho cresce no mesmo lugar"
    assert el["area"] == "esquerda" and el["tipo"] == "ilustracao"
    svg = el["conteudo"]["svg"]
    assert svg[0] == "svg" and svg[1] == {"viewBox": "0 0 400 300"}
    assert [n[0] for n in svg[2:]] == ["defs", "path", "text"], "script e image ficam fora"
    assert svg[3][1] == {"d": "M50 10 C 60 10 60 25 50 25 Z", "fill": "url(#pele)"} and svg[4][2] == "ovário"
    assert pedidos[0][0] == "corpo humano de frente, marcando os ovários"
    with pytest.raises(ToolError):
        rodar(lambda: tutor.ilustrar("x"))


def test_visao_geral_mostra_as_folhas_do_assunto(aula):
    tutor, sala, _ = aula
    with pytest.raises(ToolError, match="uma folha"):
        rodar(lambda: tutor.visao_geral())
    rodar(lambda: tutor.desenhar([{"id": "t", "tipo": "titulo", "conteudo": {"texto": "Bhaskara"}}]))
    rodar(lambda: tutor.limpar_quadro())
    rodar(lambda: tutor.desenhar([{"id": "f", "tipo": "formula", "conteudo": {"tex": "x^2"}}]))
    sala.enviados.clear()
    assert "folhas 1 a 2" in rodar(lambda: tutor.visao_geral())
    (_, _, ev), *_ = sala.enviados
    assert ev["tipo"] == "visao_geral" and ev["de"] == 1 and ev["ate"] == 2
