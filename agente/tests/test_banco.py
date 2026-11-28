import asyncio
import logging
import sys
import time
from pathlib import Path

from aiohttp import web
from aiohttp.test_utils import TestServer

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import banco as banco_mod  # noqa: E402
from banco import Banco  # noqa: E402

AULA = "3f2b8c1e-6a4d-4e2b-9c1a-7d5e8f9a0b1c"
CHAVE = "chave-secreta-de-servico-NAO-LOGAR"
URL = "https://projeto.supabase.co"


class Transporte:
    """Responde com a sequência de status dada (ou exceções); depois, 201."""

    def __init__(self, respostas=(), atraso=0.0):
        self.respostas = list(respostas)
        self.atraso = atraso
        self.pedidos = []

    async def __call__(self, metodo, url, cabecalhos, corpo):
        self.pedidos.append((metodo, url, cabecalhos, corpo))
        if self.atraso:
            await asyncio.sleep(self.atraso)
        r = self.respostas.pop(0) if self.respostas else 201
        if isinstance(r, Exception):
            raise r
        return r


def novo(transporte, **kw):
    kw.setdefault("backoff_s", 0.001)
    return Banco(URL, CHAVE, AULA, transporte=transporte, **kw)


def rodar(coro):
    return asyncio.run(coro)


# ---- do_ambiente ----

def test_do_ambiente_sem_variaveis(monkeypatch):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SERVICE_ROLE_KEY", raising=False)
    assert Banco.do_ambiente(AULA) is None


def test_do_ambiente_aula_que_nao_e_uuid(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", URL)
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", CHAVE)
    for aula in (None, "", "teste", "demo-123", AULA + "x"):
        assert Banco.do_ambiente(aula) is None


def test_do_ambiente_com_tudo(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", URL + "/")
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", CHAVE)
    b = Banco.do_ambiente(AULA.upper())
    assert b is not None and b.aula_id == AULA and b.base == URL + "/rest/v1"
    assert CHAVE not in repr(b)


def test_do_ambiente_avisa_uma_vez(monkeypatch, caplog):
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.setattr(banco_mod, "_avisado", False)
    with caplog.at_level(logging.INFO, logger="tutor.banco"):
        Banco.do_ambiente(AULA)
        Banco.do_ambiente(AULA)
    assert len([r for r in caplog.records if r.name == "tutor.banco"]) == 1


# ---- mapeamento ----

def enviar_e_fechar(eventos, falas=()):
    t = Transporte()
    b = novo(t)

    async def corpo():
        for ev in eventos:
            b.enviar(ev)
        for f in falas:
            b.fala(*f)
        await b.fechar()

    rodar(corpo())
    return t.pedidos


def test_alerta_vira_evento_que_o_whatsapp_consome():
    [(metodo, url, cab, corpo)] = enviar_e_fechar(
        [{"evento": "alerta", "tipo": "autolesao", "trecho": "eu queria sumir", "revisao_humana": True}])
    assert metodo == "POST" and url == f"{URL}/rest/v1/eventos"
    assert corpo["tipo"] == "aula.alerta_responsavel" and corpo["aula_id"] == AULA
    assert len(corpo["id"]) == 36  # id do cliente: retry não duplica o alerta
    d = corpo["dados"]
    assert d["tipo"] == "risco" and d["tipo_agente"] == "autolesao"
    assert d["trecho"] == "eu queria sumir" and d["revisao_humana"] is True
    assert d["aula_id"] == AULA and d["instante"].endswith("+00:00")
    assert cab["apikey"] == CHAVE and cab["Authorization"] == f"Bearer {CHAVE}"
    assert cab["Prefer"] == "return=minimal"


def test_categorias_do_alerta():
    pedidos = enviar_e_fechar([{"evento": "alerta", "tipo": t, "trecho": "x"} for t in ("sofrimento", "violencia")])
    assert [p[3]["dados"]["tipo"] for p in pedidos] == ["sofrimento", "seguranca"]


def test_checagem_vira_duvida():
    [(metodo, url, _, corpo)] = enviar_e_fechar([{
        "evento": "checagem", "pergunta": "Quantas cromátides?", "resultado": "parcial",
        "dicas_usadas": 2, "nota": "confundiu com cromossomos"}])
    assert (metodo, url) == ("POST", f"{URL}/rest/v1/aula_duvidas")
    assert set(corpo) == {"id", "aula_id", "topico", "nota"}
    assert corpo["topico"] == "Quantas cromátides?"
    assert corpo["nota"] == "parcial · dicas usadas: 2 · confundiu com cromossomos"


def test_checagem_certa_nao_vira_duvida():
    pedidos = enviar_e_fechar([
        {"evento": "checagem", "pergunta": "a", "resultado": "certa", "dicas_usadas": 0},
        {"evento": "checagem", "pergunta": "b", "resultado": "errada", "dicas_usadas": 3},
    ])
    assert [p[3]["topico"] for p in pedidos] == ["b"]


def test_evento_nao_mapeado_nao_gera_warning(caplog):
    with caplog.at_level(logging.WARNING, logger="tutor.banco"):
        pedidos = enviar_e_fechar([{"evento": "novo_tema", "disciplina": "Matemática", "tema": "frações"}] * 3
                                  + [{"evento": "modo", "modo": "guiado"}])
    assert pedidos == [] and caplog.text == ""


def test_progresso_atualiza_a_aula():
    [(metodo, url, _, corpo)] = enviar_e_fechar([{"evento": "progresso", "bloco_id": "b2", "instante_s": 312}])
    assert (metodo, url) == ("PATCH", f"{URL}/rest/v1/aulas?id=eq.{AULA}")
    p = corpo["progresso"]
    assert p["bloco_id"] == "b2" and p["instante_s"] == 312 and p["atualizado_em"]


def test_quadro_persiste_com_seq_que_cabe_no_integer():
    seq = int(time.time() * 1000)
    payload = {"tipo": "limpar_quadro", "seq": seq}
    [(metodo, url, cab, corpo)] = enviar_e_fechar([{"evento": "quadro", "payload": payload}])
    assert (metodo, url) == ("POST", f"{URL}/rest/v1/quadro_eventos")
    assert corpo["payload"] == payload and corpo["aula_id"] == AULA
    assert 0 <= corpo["seq"] <= 2**31 - 1 and corpo["seq"] == seq - banco_mod.EPOCA_SEQ_MS
    assert "ignore-duplicates" in cab["Prefer"]


def test_fala_vira_linha_da_transcricao():
    [(metodo, url, _, corpo)] = enviar_e_fechar([], [("aluno", "não entendi", 1520)])
    assert (metodo, url) == ("POST", f"{URL}/rest/v1/aula_transcricao")
    assert {k: corpo[k] for k in ("aula_id", "quem", "texto", "instante_ms")} == {
        "aula_id": AULA, "quem": "aluno", "texto": "não entendi", "instante_ms": 1520}


def test_ignora_o_resto():
    pedidos = enviar_e_fechar(
        [{"evento": "modo", "modo": "guiado"}, {"evento": "encerrar_aula", "instante_s": 9}, {"x": 1}],
        [("sistema", "oi", 0), ("tutor", "", 0)])
    assert pedidos == []


# ---- não bloqueia, prioridade, retry ----

def test_enviar_nao_bloqueia():
    t = Transporte(atraso=0.5)
    b = novo(t)

    async def corpo():
        inicio = time.perf_counter()
        for _ in range(20):
            b.enviar({"evento": "checagem", "pergunta": "p", "resultado": "errada", "dicas_usadas": 0})
        gasto = time.perf_counter() - inicio
        await b.fechar(limite_s=0.1)
        return gasto

    assert rodar(corpo()) < 0.05


def test_sem_loop_nao_quebra():
    b = novo(Transporte())
    b.enviar({"evento": "alerta", "tipo": "sofrimento", "trecho": "x"})
    b.fala("aluno", "oi", 0)


def test_alerta_sai_antes_dos_itens_comuns():
    pedidos = enviar_e_fechar(
        [{"evento": "checagem", "pergunta": "p", "resultado": "errada", "dicas_usadas": 0},
         {"evento": "progresso", "bloco_id": "b1", "instante_s": 1},
         {"evento": "alerta", "tipo": "violencia", "trecho": "x"}],
        [("aluno", "oi", 10)])
    assert pedidos[0][1].endswith("/eventos")
    assert len(pedidos) == 4


def test_retry_em_5xx_e_rede_ate_3_vezes_e_desiste(caplog):
    t = Transporte([503, ConnectionError("caiu"), asyncio.TimeoutError(), 201])
    b = novo(t)

    async def corpo():
        b.enviar({"evento": "alerta", "tipo": "sofrimento", "trecho": "x"})
        b.enviar({"evento": "progresso", "bloco_id": "b1", "instante_s": 1})
        await b.fechar()

    with caplog.at_level(logging.DEBUG, logger="tutor.banco"):
        rodar(corpo())
    assert len(t.pedidos) == 4  # 3 do alerta + 1 do progresso
    assert all(p[1].endswith("/eventos") for p in t.pedidos[:3])
    assert "ALERTA AO RESPONSÁVEL NÃO GRAVADO" in caplog.text
    assert CHAVE not in caplog.text


def test_retry_recupera_e_409_conta_como_gravado(caplog):
    t = Transporte([500, 409])
    b = novo(t)

    async def corpo():
        b.enviar({"evento": "alerta", "tipo": "sofrimento", "trecho": "x"})
        await b.fechar()

    with caplog.at_level(logging.WARNING, logger="tutor.banco"):
        rodar(corpo())
    assert len(t.pedidos) == 2 and caplog.text == ""


def test_4xx_nao_repete():
    t = Transporte([400])
    rodar(_um(novo(t), {"evento": "checagem", "pergunta": "p", "resultado": "errada", "dicas_usadas": 0}))
    assert len(t.pedidos) == 1


def test_timeout_por_tentativa():
    t = Transporte(atraso=1.0)
    b = novo(t, timeout_s=0.05)
    inicio = time.perf_counter()
    rodar(_um(b, {"evento": "progresso", "bloco_id": "b1", "instante_s": 1}))
    assert len(t.pedidos) == 3 and time.perf_counter() - inicio < 0.8


async def _um(b, ev):
    b.enviar(ev)
    await b.fechar()


# ---- HTTP de verdade contra servidor local ----

def test_http_contra_servidor_local(caplog):
    recebidos = []
    falhas = {"n": 1}

    async def tratar(req: web.Request):
        if falhas["n"]:
            falhas["n"] -= 1
            return web.Response(status=502, text="gateway")
        recebidos.append((req.method, req.path_qs, dict(req.headers), await req.json()))
        return web.Response(status=201 if req.method == "POST" else 204)

    async def corpo():
        app = web.Application()
        app.router.add_route("*", "/{caminho:.*}", tratar)
        servidor = TestServer(app)
        await servidor.start_server()
        try:
            b = Banco(str(servidor.make_url("")), CHAVE, AULA, backoff_s=0.001)
            b.enviar({"evento": "alerta", "tipo": "sofrimento", "trecho": "x"})
            b.enviar({"evento": "progresso", "bloco_id": "b1", "instante_s": 5})
            b.fala("tutor", "Vamos lá", 0)
            await b.fechar()
        finally:
            await servidor.close()

    with caplog.at_level(logging.DEBUG, logger="tutor.banco"):
        rodar(corpo())
    assert [r[:2] for r in recebidos] == [
        ("POST", "/rest/v1/eventos"),
        ("PATCH", f"/rest/v1/aulas?id=eq.{AULA}"),
        ("POST", "/rest/v1/aula_transcricao"),
    ]
    cab = recebidos[0][2]
    assert cab["apikey"] == CHAVE and cab["Authorization"] == f"Bearer {CHAVE}"
    assert recebidos[0][3]["tipo"] == "aula.alerta_responsavel"
    assert CHAVE not in caplog.text
