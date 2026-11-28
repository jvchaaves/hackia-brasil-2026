import asyncio
import json
import logging
import time
from pathlib import Path
from typing import Any

from livekit.agents import Agent, ToolError, function_tool

from quadro_estado import Quadro
from tutor_prompt import PASSOS_PADRAO, montar_instrucoes
from voz import papel

log = logging.getLogger("tutor.ferramentas")

AREAS = {
    "topo", "sup_esq", "sup_centro", "sup_dir", "inf_esq", "inf_centro", "inf_dir",
    "esquerda", "centro", "direita", "superior", "inferior",
}
ESTILOS = {"circulo", "caixa", "sublinhado"}
PECAS = {"celula", "cromossomo", "triangulo", "atomo", "fracao"}
FORMAS = {"fluxo", "ciclo", "mapa"}
OBRIGATORIOS = {
    "titulo": ("texto",),
    "texto": (),
    "formula": ("tex",),
    "grafico_funcao": ("expressao",),
    "diagrama": ("forma", "nos"),
    "figura": ("peca",),
    "seta": ("de", "para"),
    "destaque": ("alvo",),
}
RESULTADOS = {"certa", "parcial", "errada"}
MODOS = {"guiado", "socratico", "explicativo"}
ATRASO_REPUBLICAR = 0.5

_arquivo_aula: Path | None = None
_banco: Any = None


def abrir_registro(caminho: Path) -> None:
    global _arquivo_aula
    caminho.parent.mkdir(parents=True, exist_ok=True)
    _arquivo_aula = caminho


def ligar_banco(banco: Any) -> None:
    global _banco
    _banco = banco


def registrar(evento: dict) -> None:
    if _arquivo_aula is not None:
        try:
            with _arquivo_aula.open("a", encoding="utf-8") as f:
                f.write(json.dumps({"ts": round(time.time(), 3), **evento}, ensure_ascii=False) + "\n")
        except OSError as e:
            log.warning("registro da aula falhou: %s", e)
    if _banco is not None:
        try:
            _banco.enviar(evento)
        except Exception as e:
            log.warning("envio ao banco falhou: %s", e)


def validar_elemento(el: Any) -> str | None:
    if not isinstance(el, dict):
        return "cada elemento deve ser um objeto"
    id_, tipo, conteudo, area = el.get("id"), el.get("tipo"), el.get("conteudo"), el.get("area")
    if not isinstance(id_, str) or not id_.strip():
        return "elemento sem id"
    if tipo not in OBRIGATORIOS:
        return f"{id_}: tipo inválido; use {', '.join(OBRIGATORIOS)}"
    if area is not None and area not in AREAS:
        return f"{id_}: área inválida; use {', '.join(sorted(AREAS))}"
    if not isinstance(conteudo, dict):
        return f"{id_}: conteudo deve ser um objeto"
    faltam = [c for c in OBRIGATORIOS[tipo] if not conteudo.get(c)]
    if faltam:
        return f"{id_}: conteudo de {tipo} precisa de {', '.join(faltam)}"
    if tipo == "texto":
        itens, texto = conteudo.get("itens"), conteudo.get("texto")
        if itens is None and not isinstance(texto, str):
            return f"{id_}: texto precisa de itens ou texto"
        if itens is not None and (not isinstance(itens, list) or len(itens) > 4 or not all(isinstance(i, str) for i in itens)):
            return f"{id_}: itens deve ser lista de até 4 frases curtas"
    if tipo == "diagrama":
        if conteudo["forma"] not in FORMAS:
            return f"{id_}: forma deve ser fluxo, ciclo ou mapa"
        nos = conteudo["nos"]
        if not isinstance(nos, list) or not all(isinstance(n, dict) and n.get("id") and n.get("texto") for n in nos):
            return f"{id_}: nos deve ser lista de {{id, texto}}"
    if tipo == "figura" and conteudo["peca"] not in PECAS:
        return f"{id_}: peca deve ser uma de {', '.join(sorted(PECAS))}"
    if tipo == "destaque" and conteudo.get("estilo") not in (None, *ESTILOS):
        return f"{id_}: estilo deve ser circulo, caixa ou sublinhado"
    return None


def limpar_elemento(el: dict) -> dict:
    limpo = {"id": el["id"], "tipo": el["tipo"], "conteudo": el["conteudo"]}
    if el.get("area"):
        limpo["area"] = el["area"]
    return limpo


class Canal:
    """Publica no canal de dados da sala sem bloquear a fala; sem sala, só registra."""

    def __init__(self, sala: Any = None):
        self.sala = sala
        self._seq = 0
        self._tarefas: set[asyncio.Task] = set()

    def proximo_seq(self) -> int:
        self._seq = max(self._seq + 1, int(time.time() * 1000))
        return self._seq

    def publicar(self, topico: str, payload: dict) -> None:
        sala = self.sala
        if sala is None or not sala.isconnected():
            log.debug("sem sala, %s não publicado: %s", topico, payload)
            return
        dados = json.dumps(payload, ensure_ascii=False)
        try:
            tarefa = asyncio.get_running_loop().create_task(self._enviar(topico, dados))
        except RuntimeError:
            log.debug("sem loop, %s não publicado", topico)
            return
        self._tarefas.add(tarefa)
        tarefa.add_done_callback(self._tarefas.discard)

    async def _enviar(self, topico: str, dados: str) -> None:
        try:
            await asyncio.wait_for(self.sala.local_participant.publish_data(dados, reliable=True, topic=topico), 5)
        except Exception as e:
            log.debug("publicar em %s falhou: %s", topico, e)

    def quadro(self, evento: dict) -> dict:
        payload = {**evento, "seq": self.proximo_seq()}
        self.publicar("quadro", payload)
        registrar({"evento": "quadro", "payload": payload})
        return payload

    def mascote(self, estado: str) -> None:
        self.publicar("mascote", {"estado": estado})


class Tutor(Agent):
    def __init__(self, *, instructions: str, canal: Canal | None = None, plano: dict | None = None, aluno: dict | None = None):
        super().__init__(instructions=instructions)
        self.canal = canal or Canal()
        self.plano = plano or {}
        self.aluno = aluno or {}
        self.inicio = time.time()
        self.encerrando = False
        self.espelho = Quadro()
        self._estado_mascote: str | None = None

    def _mascote(self, estado: str) -> None:
        if estado != self._estado_mascote:
            self._estado_mascote = estado
            self.canal.mascote(estado)

    def _no_quadro(self, evento: dict) -> str:
        self.espelho.aplicar(self.canal.quadro(evento))
        return self.espelho.resumo()

    def republicar_quadro(self) -> None:
        self.canal.quadro(self.espelho.estado_completo())

    def quadro_entrou(self, participante: Any, mudou: dict | None = None) -> bool:
        """Agenda o estado_completo quando a página do quadro entra, reconecta ou ganha o papel."""
        if papel(participante) != "quadro" or (mudou is not None and "papel" not in mudou):
            return False
        try:
            asyncio.get_running_loop().call_later(ATRASO_REPUBLICAR, self.republicar_quadro)
        except RuntimeError:
            self.republicar_quadro()
        return True

    def _atualizar_instrucoes(self) -> None:
        async def atualizar() -> None:
            try:
                await self.update_instructions(montar_instrucoes(self.plano, self.aluno))
            except Exception as e:
                log.debug("instruções não atualizadas: %s", e)

        try:
            tarefa = asyncio.get_running_loop().create_task(atualizar())
        except RuntimeError:
            return
        self.canal._tarefas.add(tarefa)
        tarefa.add_done_callback(self.canal._tarefas.discard)

    async def on_enter(self) -> None:
        self.session.on("user_state_changed", self._usuario_mudou)
        self.session.on("agent_state_changed", self._agente_mudou)

    def _usuario_mudou(self, ev: Any) -> None:
        if ev.new_state == "speaking":
            self._mascote("ouvindo")
        elif ev.old_state == "speaking":
            self._mascote("pensando")

    def _agente_mudou(self, ev: Any) -> None:
        if ev.new_state == "speaking":
            self._mascote("falando")
        elif ev.new_state == "thinking":
            self._mascote("pensando")
        elif ev.old_state == "speaking":
            self._mascote("ouvindo")
            if self.encerrando:
                self.session.shutdown()

    @function_tool
    async def desenhar(self, elementos: list[dict[str, Any]]) -> str:
        """Desenha no quadro. Chame ANTES de falar a frase que o desenho acompanha.

        Args:
            elementos: lista de {id, tipo, conteudo, area?}, de preferência um só. tipo e conteudo: titulo {texto} · texto {itens: até 4 frases curtas} · formula {tex, legenda?} · grafico_funcao {expressao: "x^2 - 4", x?: [min,max], y?: [min,max], pontos?: [{x,y,rotulo?}]} · diagrama {forma: fluxo|ciclo|mapa, nos: [{id,texto}], ligacoes?: [{de,para,rotulo?}]} · figura {peca: celula|cromossomo|triangulo|atomo|fracao, rotulos?, legenda?, partes?, pintadas?} · seta {de: id, para: id, rotulo?} · destaque {alvo: id, estilo?: circulo|caixa|sublinhado}. area (opcional): topo, sup_esq, sup_centro, sup_dir, inf_esq, inf_centro, inf_dir, esquerda, centro, direita, superior, inferior. Mesmo id substitui o elemento.
        """
        if not isinstance(elementos, list) or not elementos:
            raise ToolError("desenhar precisa de pelo menos um elemento")
        for el in elementos:
            if erro := validar_elemento(el):
                raise ToolError(f"desenho inválido: {erro}")
        return "desenhado. " + self._no_quadro({"tipo": "desenhar", "elementos": [limpar_elemento(el) for el in elementos]})

    @function_tool
    async def limpar_quadro(self) -> str:
        """Apaga tudo do quadro, ao mudar de assunto."""
        return "quadro limpo. " + self._no_quadro({"tipo": "limpar_quadro"})

    @function_tool
    async def ver_quadro(self) -> str:
        """Mostra o que está no quadro agora: id, tipo, posição e conteúdo de cada elemento. Use quando o aluno apontar para algo do quadro."""
        return self.espelho.resumo()

    @function_tool
    async def apagar(self, ids: list[str]) -> str:
        """Apaga do quadro só os elementos indicados.

        Args:
            ids: ids dos elementos a apagar.
        """
        existentes = [i for i in ids if isinstance(i, str) and i in self.espelho.ids()] if isinstance(ids, list) else []
        if not existentes:
            raise ToolError("nenhum desses ids está no quadro. " + self.espelho.resumo())
        return "apagado. " + self._no_quadro({"tipo": "remover", "ids": existentes})

    @function_tool
    async def destacar(self, id: str, estilo: str | None = None) -> str:
        """Destaca um elemento já desenhado, para apontar para ele enquanto fala.

        Args:
            id: id do elemento.
            estilo: circulo, caixa ou sublinhado.
        """
        if not id:
            raise ToolError("informe o id do elemento")
        if estilo is not None and estilo not in ESTILOS:
            raise ToolError("estilo deve ser circulo, caixa ou sublinhado")
        if id not in self.espelho.ids():
            raise ToolError(f"{id} não está no quadro. " + self.espelho.resumo())
        evento = {"tipo": "destacar", "id": id}
        if estilo:
            evento["estilo"] = estilo
        return "destacado. " + self._no_quadro(evento)

    @function_tool
    async def mostrar_roteiro(self, passos: list[str], atual: int) -> str:
        """Mostra o roteiro da aula no canto do quadro, com o passo atual marcado.

        Args:
            passos: nomes curtos dos passos.
            atual: índice do passo atual, começando em 0.
        """
        if not passos or not all(isinstance(p, str) for p in passos):
            raise ToolError("passos deve ser lista de textos curtos")
        if not 0 <= atual < len(passos):
            raise ToolError(f"atual deve estar entre 0 e {len(passos) - 1}")
        return "roteiro atualizado. " + self._no_quadro({"tipo": "roteiro", "passos": passos, "atual": atual})

    @function_tool
    async def registrar_checagem(self, pergunta: str, resultado: str, dicas_usadas: int, nota: str = "") -> str:
        """Registra a resposta do aluno a uma pergunta de checagem.

        Args:
            pergunta: a pergunta feita.
            resultado: certa, parcial ou errada.
            dicas_usadas: quantas dicas da escada foram dadas (0 a 3).
            nota: o que o aluno acertou ou onde errou, em uma frase.
        """
        if resultado not in RESULTADOS:
            raise ToolError("resultado deve ser certa, parcial ou errada")
        if not 0 <= dicas_usadas <= 3:
            raise ToolError("dicas_usadas deve ser de 0 a 3")
        registrar({"evento": "checagem", "pergunta": pergunta, "resultado": resultado, "dicas_usadas": dicas_usadas, "nota": nota})
        if resultado == "certa" and "menos_estimulo" not in self.aluno.get("preferencias", []):
            self._mascote("comemorando")
        return "registrado"

    @function_tool
    async def salvar_progresso(self, bloco_id: str) -> str:
        """Salva o bloco do roteiro concluído, para retomar se a chamada cair.

        Args:
            bloco_id: id do bloco concluído.
        """
        roteiro = self.plano.get("roteiro") if isinstance(self.plano.get("roteiro"), list) else []
        validos = {b.get("bloco_id") for b in roteiro if isinstance(b, dict)} - {None}
        if validos and bloco_id not in validos:
            raise ToolError(f"bloco_id inválido; use {', '.join(sorted(validos))}")
        registrar({"evento": "progresso", "bloco_id": bloco_id, "instante_s": round(time.time() - self.inicio)})
        return "progresso salvo"

    @function_tool
    async def mudar_modo(self, modo: str) -> str:
        """Troca o jeito de conduzir a aula.

        Args:
            modo: guiado, socratico ou explicativo.
        """
        if modo not in MODOS:
            raise ToolError("modo deve ser guiado, socratico ou explicativo")
        self.aluno["modo"] = modo
        registrar({"evento": "modo", "modo": modo})
        self._atualizar_instrucoes()
        return f"modo {modo} a partir de agora"

    @function_tool
    async def novo_tema(self, disciplina: str, tema: str) -> str:
        """Troca para outro assunto na mesma chamada, de qualquer matéria. Antes, feche o tema atual com o resumo do aluno.

        Args:
            disciplina: matéria do novo tema, como Matemática.
            tema: o novo assunto, como frações.
        """
        disciplina, tema = (disciplina or "").strip(), (tema or "").strip()
        if not disciplina or not tema:
            raise ToolError("informe a disciplina e o tema")
        registrar({"evento": "novo_tema", "disciplina": disciplina, "tema": tema, "instante_s": round(time.time() - self.inicio)})
        self.espelho = Quadro()
        self.republicar_quadro()
        self.plano = {
            "tema": tema, "disciplina": disciplina, "sem_material": True,
            **{k: self.plano[k] for k in ("serie", "preferencias", "modo") if k in self.plano},
        }
        self._atualizar_instrucoes()
        prefs = self.aluno.get("preferencias")
        roteiro = ""
        if "roteiro_visivel" in (prefs if prefs is not None else self.plano.get("preferencias") or []):
            roteiro = f" Chame mostrar_roteiro com passos {json.dumps(PASSOS_PADRAO, ensure_ascii=False)} e atual 1."
        return (
            f"Tema agora: {tema}, de {disciplina}. Quadro e roteiro limpos."
            " Para este tema você não tem o material da escola: diga isso ao aluno em uma frase e não invente capítulo nem página."
            f" Recomece o método pela sondagem: pergunte o que ele já sabe de {tema} e parta da resposta, uma ideia por vez, com desenho e checagem."
            + roteiro
        )

    @function_tool
    async def alertar_responsavel(self, tipo: str, trecho: str) -> str:
        """Avisa o responsável e a escola diante de sinal de sofrimento do aluno.

        Args:
            tipo: sofrimento, autolesao ou violencia.
            trecho: a fala exata do aluno.
        """
        registrar({"evento": "alerta", "tipo": tipo, "trecho": trecho, "revisao_humana": True})
        self._mascote("cuidado")
        return "responsável e escola avisados; continue acolhendo e lembre do CVV, 188"

    @function_tool
    async def encerrar_aula(self) -> str:
        """Encerra a aula. Depois de chamar, despeça-se em uma frase."""
        registrar({"evento": "encerrar_aula", "instante_s": round(time.time() - self.inicio)})
        self.encerrando = True
        try:
            asyncio.get_running_loop().call_later(20, self.session.shutdown)
        except RuntimeError as e:
            log.debug("sem sessão para encerrar: %s", e)
        return "aula encerrada; despeça-se do aluno em uma frase curta"
