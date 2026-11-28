import asyncio

import pytest

from test_banco import AULA, CHAVE, URL, Transporte, novo
from banco import Banco

SITE = "https://tutor.example.test"
SEGREDO = "cron-de-teste"
FALA = f"{URL}/rest/v1/aula_transcricao"
FINALIZAR = f"{URL}/rest/v1/rpc/finalizar_transcricao"
WORKER = f"{SITE}/api/workers/pos-aula"


@pytest.fixture(autouse=True)
def configurar_agente(monkeypatch):
    monkeypatch.setenv("SUPABASE_URL", URL)
    monkeypatch.setenv("SUPABASE_SERVICE_ROLE_KEY", CHAVE)
    monkeypatch.setenv("URL_PUBLICA", SITE + "/")
    monkeypatch.setenv("CRON_SECRET", SEGREDO)


def test_fecha_depois_da_ultima_fala_e_dispara_uma_vez(monkeypatch):
    transporte = Transporte([201, 201, 204, 202])
    monkeypatch.setattr(Banco, "_http", staticmethod(transporte))
    banco = Banco.do_ambiente(AULA)
    assert banco is not None

    async def encerrar():
        banco.fala("aluno", "o que é fotossíntese?", 1000)
        banco.fala("tutor", "vamos pensar na luz", 2000)
        await banco.fechar()
        await banco.fechar()

    asyncio.run(encerrar())
    assert [url for _, url, _, _ in transporte.pedidos] == [FALA, FALA, FINALIZAR, WORKER]
    assert transporte.pedidos[-2][3] == {"p_aula_id": AULA}
    assert transporte.pedidos[-1] == (
        "POST", WORKER, {"Authorization": f"Bearer {SEGREDO}", "Prefer": "respond-async"}, None,
    )


@pytest.mark.parametrize("respostas,atraso,limite", [
    ([201, 400], 0, 1),
    ([], 1, 0.01),
])
def test_fala_nao_gravada_impede_confirmacao(respostas, atraso, limite):
    transporte = Transporte(respostas, atraso=atraso)
    banco = novo(transporte, finalizar_ao_fechar=True)

    async def encerrar():
        banco.fala("aluno", "pergunta", 1000)
        banco.fala("tutor", "resposta", 2000)
        await banco.fechar(limite_s=limite)

    asyncio.run(encerrar())
    assert transporte.pedidos and all(p[1] == FALA for p in transporte.pedidos)


def test_sem_segredo_disparo_fica_para_o_cron(monkeypatch):
    monkeypatch.delenv("CRON_SECRET")
    transporte = Transporte([204])
    banco = novo(transporte, finalizar_ao_fechar=True)
    asyncio.run(banco.fechar())
    assert [url for _, url, _, _ in transporte.pedidos] == [FINALIZAR]


def test_rpc_recusada_nao_dispara_worker():
    transporte = Transporte([409])
    banco = novo(transporte, finalizar_ao_fechar=True)
    asyncio.run(banco.fechar())
    assert [url for _, url, _, _ in transporte.pedidos] == [FINALIZAR]
