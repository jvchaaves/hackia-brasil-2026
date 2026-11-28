import asyncio

import pytest

from test_banco import AULA, CHAVE, URL, Transporte, novo
from banco import Banco

SITE = "https://tutor.example.test"
SEGREDO = "cron-de-teste"
FALA = f"{URL}/rest/v1/aula_transcricao"
INICIAR = f"{URL}/rest/v1/rpc/iniciar_sessao_transcricao"
FINALIZAR = f"{URL}/rest/v1/rpc/finalizar_transcricao"
WORKER = f"{SITE}/api/workers/pos-aula"
CONTEXTO = {"plano": {"tema": "Fotossíntese"}, "progresso": {"bloco_id": "b2"}}


@pytest.fixture(autouse=True)
def configurar_agente(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", URL)
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", CHAVE)
    monkeypatch.setenv("URL_PUBLICA", SITE + "/")
    monkeypatch.setenv("CRON_SECRET", SEGREDO)


@pytest.fixture
def aberturas(monkeypatch):
    pedidos = []

    async def requisitar(self, metodo, url, cabecalhos, corpo, *, ler_json):
        assert (metodo, url, ler_json, cabecalhos["Prefer"]) == ("POST", INICIAR, True, "return=representation")
        pedidos.append(corpo)
        return 200, CONTEXTO

    monkeypatch.setattr(Banco, "_requisitar", requisitar)
    return pedidos


def test_fecha_depois_da_ultima_fala_e_dispara_uma_vez(monkeypatch, aberturas):
    transporte = Transporte([201, 201, 204, 202])
    monkeypatch.setattr(Banco, "_http", staticmethod(transporte))
    banco = Banco.do_ambiente(AULA)
    assert banco is not None

    async def encerrar():
        assert await banco.iniciar_sessao() == CONTEXTO
        banco.fala("aluno", "o que é fotossíntese?", 1000)
        banco.fala("tutor", "vamos pensar na luz", 2000)
        await banco.fechar()
        await banco.fechar()

    asyncio.run(encerrar())
    assert [url for _, url, _, _ in transporte.pedidos] == [FALA, FALA, FINALIZAR, WORKER]
    assert len(aberturas) == 1 and aberturas[0]["p_aula_id"] == AULA
    assert transporte.pedidos[-2][3] == aberturas[0]
    assert transporte.pedidos[-1] == (
        "POST", WORKER, {"Authorization": f"Bearer {SEGREDO}", "Prefer": "respond-async"}, None,
    )


@pytest.mark.parametrize("respostas,atraso,limite", [
    ([201, 400], 0, 1),
    ([], 1, 0.01),
])
def test_fala_nao_gravada_impede_confirmacao(respostas, atraso, limite, aberturas):
    transporte = Transporte(respostas, atraso=atraso)
    banco = novo(transporte)

    async def encerrar():
        assert await banco.iniciar_sessao() == CONTEXTO
        banco.fala("aluno", "pergunta", 1000)
        banco.fala("tutor", "resposta", 2000)
        await banco.fechar(limite_s=limite)

    asyncio.run(encerrar())
    assert transporte.pedidos and all(p[1] == FALA for p in transporte.pedidos)


def test_sem_segredo_disparo_fica_para_o_cron(monkeypatch, aberturas):
    monkeypatch.delenv("CRON_SECRET")
    transporte = Transporte([204])
    banco = novo(transporte)

    async def encerrar():
        assert await banco.iniciar_sessao() == CONTEXTO
        await banco.fechar()

    asyncio.run(encerrar())
    assert [url for _, url, _, _ in transporte.pedidos] == [FINALIZAR]


def test_sessao_anterior_nao_dispara_worker(aberturas):
    transporte = Transporte([409])
    banco = novo(transporte)

    async def encerrar():
        assert await banco.iniciar_sessao() == CONTEXTO
        await banco.fechar()

    asyncio.run(encerrar())
    assert [url for _, url, _, _ in transporte.pedidos] == [FINALIZAR]


def test_sessao_recusada_na_abertura_nao_confirma(monkeypatch):
    async def requisitar(*args, **kwargs):
        return 200, None

    monkeypatch.setattr(Banco, "_requisitar", requisitar)
    transporte = Transporte()
    banco = novo(transporte)

    async def encerrar():
        assert await banco.iniciar_sessao() is None
        await banco.fechar()

    asyncio.run(encerrar())
    assert transporte.pedidos == []
