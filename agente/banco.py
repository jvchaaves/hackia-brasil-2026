"""Leva os eventos da aula ao Supabase sem atrasar a voz.

`enviar` e `fala` só enfileiram; um trabalhador em segundo plano grava pelo
REST do Supabase (PostgREST) com a chave de serviço. O alerta ao responsável
fura a fila. Falha definitiva vira warning no log e nada mais.
"""

import asyncio
import itertools
import logging
import os
import random
import re
import uuid
from datetime import datetime, timezone
from typing import Any, Awaitable, Callable

log = logging.getLogger("tutor.banco")

UUID = re.compile(r"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}", re.I)
TENTATIVAS = 3
TIMEOUT_S = 4.0
BACKOFF_S = 0.5
LIMITE_FILA = 2000
PRIORIDADE_ALERTA, PRIORIDADE_COMUM = 0, 1
# O agente fala em sofrimento|autolesao|violencia; o worker do WhatsApp
# (web/src/whatsapp/envios.ts) só reconhece sofrimento|risco|seguranca.
CATEGORIA_ALERTA = {"sofrimento": "sofrimento", "autolesao": "risco", "violencia": "seguranca"}
# quadro_eventos.seq é integer; o seq do canal é milissegundo de relógio
# (não cabe). Guardamos ms desde esta época: cresce igual e cabe por ~24 dias.
EPOCA_SEQ_MS = 1_795_824_000_000  # 2026-11-28T00:00:00Z
INT4_MAX = 2**31 - 1

# (metodo, url, cabecalhos, corpo json) -> status HTTP; levanta em erro de rede.
Transporte = Callable[[str, str, dict, Any], Awaitable[int]]

_avisado = False


def _agora() -> str:
    return datetime.now(timezone.utc).isoformat()


class Banco:
    def __init__(self, url: str, chave: str, aula_id: str, transporte: Transporte | None = None,
                 tentativas: int = TENTATIVAS, backoff_s: float = BACKOFF_S, timeout_s: float = TIMEOUT_S):
        self.base = url.rstrip("/") + "/rest/v1"
        self.aula_id = aula_id
        self._cabecalhos = {
            "apikey": chave,
            "Authorization": f"Bearer {chave}",
            "Content-Type": "application/json",
            "Prefer": "return=minimal",
        }
        self._transporte = transporte or self._http
        self.tentativas, self.backoff_s, self.timeout_s = tentativas, backoff_s, timeout_s
        self._fila: asyncio.PriorityQueue | None = None
        self._trabalhador: asyncio.Task | None = None
        self._sessao: Any = None
        self._contador = itertools.count()
        self._fechado = False
        self._perdeu_fala = False
        self._sessao_transcricao_id: str | None = None

    def __repr__(self) -> str:
        return f"Banco(aula_id={self.aula_id!r})"

    @classmethod
    def do_ambiente(cls, aula_id: str | None) -> "Banco | None":
        global _avisado
        url, chave = os.getenv("SUPABASE_URL"), os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        motivo = None
        if not url or not chave:
            motivo = "faltam SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY"
        elif not aula_id or not UUID.fullmatch(aula_id):
            motivo = f"aula {aula_id!r} não é UUID (console ou sala de teste)"
        if motivo:
            if not _avisado:
                _avisado = True
                log.info("aula fica só nos logs locais: %s", motivo)
            return None
        return cls(url, chave, aula_id.lower())

    async def iniciar_sessao(self) -> dict | None:
        sessao_id = self._sessao_transcricao_id or str(uuid.uuid4())
        dados = None

        async def receber(metodo, url, cabecalhos, corpo):
            nonlocal dados
            cabecalhos["Prefer"] = "return=representation"
            status, dados = await self._requisitar(metodo, url, cabecalhos, corpo, ler_json=True)
            return status

        ok = await self._gravar(PRIORIDADE_COMUM, "POST", "rpc/iniciar_sessao_transcricao", {
            "p_aula_id": self.aula_id, "p_sessao_id": sessao_id,
        }, transporte=receber)
        if not ok or not isinstance(dados, dict):
            return None
        self._sessao_transcricao_id = sessao_id
        return dados

    # ---- entrada (não bloqueia) ----

    def enviar(self, evento: dict) -> None:
        nome = evento.get("evento") or evento.get("tipo")
        try:
            pedido = self._mapear(nome, evento)
        except Exception as e:
            (log.warning if nome == "alerta" else log.debug)("evento %s não mapeado para o banco: %s", nome, e)
            return
        if pedido:
            self._enfileirar(PRIORIDADE_ALERTA if nome == "alerta" else PRIORIDADE_COMUM, pedido)
        else:
            log.debug("evento %s fica só no log local", nome)

    def fala(self, quem: str, texto: str, instante_ms: int) -> None:
        if quem not in ("aluno", "tutor") or not texto:
            return
        entrou = self._enfileirar(PRIORIDADE_COMUM, ("POST", "aula_transcricao", {
            "id": str(uuid.uuid4()), "aula_id": self.aula_id, "quem": quem,
            "texto": texto, "instante_ms": max(0, int(instante_ms)),
        }))
        if not entrou:
            self._perdeu_fala = True

    async def fechar(self, limite_s: float = 8.0) -> None:
        if self._fechado:
            return
        self._fechado = True
        try:
            if self._fila is not None and self._trabalhador is not None:
                try:
                    await asyncio.wait_for(self._fila.join(), limite_s)
                except asyncio.TimeoutError:
                    self._perdeu_fala = True
                    log.warning("banco: gravação não terminou antes do fim da aula %s", self.aula_id)
                finally:
                    self._trabalhador.cancel()
                    await asyncio.gather(self._trabalhador, return_exceptions=True)
            if self._sessao_transcricao_id and not self._perdeu_fala:
                ok = await self._gravar(PRIORIDADE_COMUM, "POST", "rpc/finalizar_transcricao", {
                    "p_aula_id": self.aula_id,
                    "p_sessao_id": self._sessao_transcricao_id,
                })
                if ok:
                    await self._disparar_pos_aula()
        finally:
            if self._sessao is not None:
                await self._sessao.close()
                self._sessao = None

    async def _disparar_pos_aula(self) -> None:
        site, segredo = os.getenv("URL_PUBLICA"), os.getenv("CRON_SECRET")
        if not site or not segredo:
            log.info("pós-aula %s aguarda cron: URL_PUBLICA ou CRON_SECRET ausente", self.aula_id)
            return
        url = site.rstrip("/") + "/api/workers/pos-aula"
        cabecalhos = {"Authorization": f"Bearer {segredo}", "Prefer": "respond-async"}
        try:
            status = await asyncio.wait_for(self._transporte("POST", url, cabecalhos, None), self.timeout_s)
            if status == 202:
                return
            log.warning("pós-aula %s aguarda cron: gatilho retornou HTTP %d", self.aula_id, status)
        except Exception as e:
            log.warning("pós-aula %s aguarda cron: %s", self.aula_id, type(e).__name__)

    # ---- mapeamento evento -> tabela ----

    def _mapear(self, nome: str | None, ev: dict) -> tuple[str, str, dict] | None:
        if nome == "alerta":
            tipo = str(ev.get("tipo") or "")
            return ("POST", "eventos", {
                "id": str(uuid.uuid4()),
                "tipo": "aula.alerta_responsavel",
                "aula_id": self.aula_id,
                "dados": {
                    "aula_id": self.aula_id,
                    "tipo": CATEGORIA_ALERTA.get(tipo, tipo),
                    "tipo_agente": tipo,
                    "trecho": str(ev.get("trecho") or ""),
                    "instante": _agora(),
                    "revisao_humana": True,
                },
            })
        if nome == "checagem":
            if ev.get("resultado") == "certa":
                return None  # aula_duvidas é a lista de dúvidas do aluno: acerto não entra
            partes = [str(ev.get("resultado") or "?"), f"dicas usadas: {ev.get('dicas_usadas', 0)}"]
            if ev.get("nota"):
                partes.append(str(ev["nota"]))
            return ("POST", "aula_duvidas", {
                "id": str(uuid.uuid4()), "aula_id": self.aula_id,
                "topico": str(ev.get("pergunta") or "(sem pergunta)"), "nota": " · ".join(partes),
            })
        if nome == "progresso":
            filtro = f"aulas?id=eq.{self.aula_id}"
            if self._sessao_transcricao_id:
                filtro += f"&transcricao_sessao_id=eq.{self._sessao_transcricao_id}"
            return ("PATCH", filtro, {"progresso": {
                "bloco_id": ev.get("bloco_id"), "instante_s": ev.get("instante_s"), "atualizado_em": _agora(),
            }})
        if nome == "quadro":
            payload = ev.get("payload")
            if not isinstance(payload, dict) or not isinstance(payload.get("seq"), int):
                return None
            seq = payload["seq"]
            if seq > INT4_MAX:
                seq -= EPOCA_SEQ_MS
            if not 0 <= seq <= INT4_MAX:
                log.debug("seq %s fora do integer, quadro não persistido", payload["seq"])
                return None
            return ("POST", "quadro_eventos", {"aula_id": self.aula_id, "seq": seq, "payload": payload})
        return None

    # ---- fila e trabalhador ----

    def _enfileirar(self, prioridade: int, pedido: tuple[str, str, dict]) -> bool:
        if self._fechado:
            return False
        try:
            loop = asyncio.get_running_loop()
        except RuntimeError:
            log.debug("sem loop, %s não enviado ao banco", pedido[1])
            return False
        if self._fila is None:
            self._fila = asyncio.PriorityQueue()
        if prioridade != PRIORIDADE_ALERTA and self._fila.qsize() >= LIMITE_FILA:
            log.warning("fila do banco cheia, %s descartado", pedido[1])
            return False
        self._fila.put_nowait((prioridade, next(self._contador), pedido))
        if self._trabalhador is None or self._trabalhador.done():
            self._trabalhador = loop.create_task(self._trabalhar())
        return True

    async def _trabalhar(self) -> None:
        assert self._fila is not None
        while True:
            prioridade, _, pedido = await self._fila.get()
            ok = False
            try:
                ok = await self._gravar(prioridade, *pedido)
            except Exception as e:  # nunca derruba o trabalhador
                log.warning("banco: erro inesperado em %s: %s", pedido[1], type(e).__name__)
            finally:
                if not ok and pedido[1] == "aula_transcricao":
                    self._perdeu_fala = True
                self._fila.task_done()

    async def _gravar(self, prioridade: int, metodo: str, caminho: str, corpo: dict,
                      *, transporte: Transporte | None = None) -> bool:
        tabela = caminho.split("?", 1)[0]
        url = f"{self.base}/{caminho}"
        cabecalhos = dict(self._cabecalhos)
        if metodo == "POST" and tabela == "quadro_eventos":
            cabecalhos["Prefer"] = "return=minimal,resolution=ignore-duplicates"
        enviar = transporte or self._transporte
        motivo = ""
        for tentativa in range(1, self.tentativas + 1):
            try:
                status = await asyncio.wait_for(enviar(metodo, url, cabecalhos, corpo), self.timeout_s)
                # 409: o id já existe, ou seja, uma tentativa anterior chegou.
                if 200 <= status < 300 or (status == 409 and not caminho.startswith("rpc/")):
                    return True
                motivo = f"HTTP {status}"
                if status != 429 and status < 500:
                    break  # erro do pedido: repetir não adianta
            except (asyncio.TimeoutError, OSError) as e:
                motivo = type(e).__name__
            except Exception as e:
                motivo = type(e).__name__
                if not _erro_de_rede(e):
                    break
            if tentativa < self.tentativas:
                espera = self.backoff_s * 2 ** (tentativa - 1)
                await asyncio.sleep(espera + random.uniform(0, espera))
        if prioridade == PRIORIDADE_ALERTA:
            log.warning("ALERTA AO RESPONSÁVEL NÃO GRAVADO no banco (aula %s): %s", self.aula_id, motivo)
        else:
            log.warning("banco: %s não gravado (%s)", tabela, motivo)
        return False

    async def _http(self, metodo: str, url: str, cabecalhos: dict, corpo: Any) -> int:
        status, _ = await self._requisitar(metodo, url, cabecalhos, corpo)
        return status

    async def _requisitar(self, metodo: str, url: str, cabecalhos: dict, corpo: Any,
                         *, ler_json: bool = False) -> tuple[int, Any]:
        import aiohttp

        if self._sessao is None or self._sessao.closed:
            self._sessao = aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=self.timeout_s))
        async with self._sessao.request(metodo, url, headers=cabecalhos, json=corpo, allow_redirects=False) as resp:
            if resp.status >= 400:
                corpo_erro = (await resp.text())[:200]
                log.debug("banco %s %s -> %s %s", metodo, url.split("/rest/v1/", 1)[-1], resp.status, corpo_erro)
            dados = await resp.json() if ler_json and 200 <= resp.status < 300 else None
            return resp.status, dados


def _erro_de_rede(e: Exception) -> bool:
    try:
        import aiohttp

        return isinstance(e, aiohttp.ClientError)
    except ImportError:
        return False
