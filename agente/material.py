"""Prova ou lista que o aluno manda pelo site durante a chamada (V17).

A rota POST /api/aulas/<id>/material lê as questões e manda para a sala `aula_<id>` pelo
servidor (sendData, entrega confiável, tópico `material`), em pacotes JSON de até 12 KB:
{"tipo": "material", "id", "parte", "total", "titulo", "questoes": [{numero, enunciado, alternativas?, tem_figura}]}.

Este módulo é puro: junta os pacotes, guarda os materiais da aula e monta os textos para o modelo.
"""

from __future__ import annotations

import json
from typing import Any

TOPICO = "material"
MAX_PENDENTES = 10
MAX_PARTES = 50
PALAVRAS_ENUNCIADO = 40
PALAVRAS_ALTERNATIVA = 12


def decodificar(payload: bytes) -> dict | None:
    """Bytes do canal de dados → pacote (dict com tipo "material"); qualquer outra coisa → None."""
    try:
        dados = json.loads(bytes(payload).decode("utf-8"))
    except (UnicodeDecodeError, ValueError, TypeError):
        return None
    return dados if isinstance(dados, dict) and dados.get("tipo") == "material" else None


def _inteiro(v: Any) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def _questao_valida(q: Any) -> bool:
    if not isinstance(q, dict):
        return False
    alternativas = q.get("alternativas", [])
    return (
        _inteiro(q.get("numero"))
        and isinstance(q.get("enunciado"), str)
        and bool(q["enunciado"].strip())
        and isinstance(q.get("tem_figura"), bool)
        and isinstance(alternativas, list)
        and all(isinstance(a, str) for a in alternativas)
    )


def _pacote_valido(p: Any) -> bool:
    if not isinstance(p, dict) or p.get("tipo") != "material":
        return False
    parte, total, pid = p.get("parte"), p.get("total"), p.get("id")
    return (
        isinstance(pid, str)
        and 0 < len(pid) <= 64
        and _inteiro(parte)
        and _inteiro(total)
        and 1 <= parte <= total <= MAX_PARTES
        and isinstance(p.get("titulo"), str)
        and isinstance(p.get("questoes"), list)
        and all(_questao_valida(q) for q in p["questoes"])
    )


def _palavras(texto: str, limite: int) -> str:
    partes = texto.split()
    return " ".join(partes) if len(partes) <= limite else " ".join(partes[:limite]) + "…"


def _questoes(material: dict) -> list[dict]:
    return material.get("questoes") or []


def _contagem(n: int) -> str:
    return "1 questão" if n == 1 else f"{n} questões"


class Materiais:
    """Materiais da aula, na ordem em que chegaram. `receber` junta os pacotes por `id`."""

    def __init__(self) -> None:
        self.materiais: list[dict] = []
        self._pendentes: dict[str, dict[int, dict]] = {}
        self._completos: set[str] = set()

    @property
    def ultimo(self) -> dict | None:
        return self.materiais[-1] if self.materiais else None

    def receber(self, pacote: Any) -> dict | None:
        """Guarda uma parte. Devolve o material completo quando chega a última; senão None.

        Pacote inválido, repetido, de material já completo ou com `total` diferente das outras partes: ignorado.
        """
        if not _pacote_valido(pacote):
            return None
        pid = pacote["id"]
        if pid in self._completos:
            return None
        partes = self._pendentes.get(pid)
        if partes is None:
            if len(self._pendentes) >= MAX_PENDENTES:
                self._pendentes.pop(next(iter(self._pendentes)))
            partes = self._pendentes[pid] = {}
        elif next(iter(partes.values()))["total"] != pacote["total"] or pacote["parte"] in partes:
            return None
        partes[pacote["parte"]] = pacote
        if len(partes) < pacote["total"]:
            return None
        del self._pendentes[pid]
        ordenadas = [partes[i] for i in range(1, pacote["total"] + 1)]
        return self.guardar({
            "id": pid,
            "titulo": ordenadas[0]["titulo"].strip() or "Material da aula",
            "questoes": [q for p in ordenadas for q in p["questoes"]],
        })

    def guardar(self, material: dict) -> dict | None:
        """Guarda um material já inteiro (ex.: `dados` do evento `aula.material_enviado` lido do banco)."""
        pid = material.get("id")
        questoes = material.get("questoes")
        if not isinstance(pid, str) or not pid or pid in self._completos:
            return None
        if not isinstance(questoes, list) or not questoes or not all(_questao_valida(q) for q in questoes):
            return None
        self._completos.add(pid)
        completo = {"id": pid, "titulo": str(material.get("titulo") or "Material da aula"), "questoes": questoes}
        self.materiais.append(completo)
        return completo

    def descrever(self) -> str:
        """Texto da ferramenta `ver_material()`: os materiais da aula, o mais recente por último."""
        if not self.materiais:
            return "O aluno ainda não mandou prova nem lista nesta aula. Ele pode mandar pelo site, em /aulas/<id>/material."
        return "\n\n".join(resumo(m) for m in self.materiais)


def resumo(material: dict) -> str:
    """Título e cada questão em até ~40 palavras, com as alternativas. Curto, para o contexto do modelo."""
    questoes = _questoes(material)
    linhas = [f"Material: {material.get('titulo') or 'Material da aula'} ({_contagem(len(questoes))})"]
    for q in questoes:
        linha = f"Questão {q['numero']}: {_palavras(q['enunciado'], PALAVRAS_ENUNCIADO)}"
        alternativas = q.get("alternativas") or []
        if alternativas:
            linha += " | Alternativas: " + "; ".join(_palavras(a, PALAVRAS_ALTERNATIVA) for a in alternativas)
        if q.get("tem_figura"):
            linha += " | Tem figura que você não vê."
        linhas.append(linha)
    return "\n".join(linhas)


def questao_completa(material: dict, numero: int) -> str | None:
    """Enunciado inteiro de uma questão (o resumo corta em ~40 palavras)."""
    for q in _questoes(material):
        if q["numero"] == numero:
            texto = f"Questão {numero}: {q['enunciado']}"
            if q.get("alternativas"):
                texto += "\n" + "\n".join(q["alternativas"])
            return texto
    return None


def instrucao_ao_receber(material: dict) -> str:
    """Instrução para `session.generate_reply(instructions=...)` quando o material chega."""
    n = len(_questoes(material))
    return (
        "O aluno acabou de mandar pelo site uma prova ou lista. Interrompa com naturalidade o que estava fazendo e,"
        f" em UMA frase curta, diga que recebeu \"{material.get('titulo') or 'o material'}\", que leu {_contagem(n)}"
        " e pergunte por qual questão ele quer começar. Não comece a resolver antes de ele escolher.\n"
        "Depois, trabalhe UMA questão por vez, com o método da tutoria guiada:\n"
        "- Antes de trabalhar nela, escreva no quadro (desenhar, tipo titulo ou texto) o enunciado resumido da questão.\n"
        "- O aluno tenta primeiro: pergunte o que ele já sabe ou como começaria.\n"
        "- Se ele travar ou errar, suba a escada de dicas um degrau por vez: uma pista, depois uma pergunta que estreita"
        " o caminho, depois parte do raciocínio. Nunca entregue a resposta pronta nem a letra certa.\n"
        "- Se a questão tem figura que você não viu, peça ao aluno que descreva a figura antes de seguir.\n"
        "- Ao fechar uma questão, confira o entendimento e pergunte se vão para a próxima.\n"
        "Se precisar rever as questões, chame ver_material().\n\n"
        + resumo(material)
    )


# ---- Ligação com a sessão (fica aqui para o agent.py só chamar `ligar`) ----

_TAREFAS: set = set()


def ferramenta_ver_material(materiais: Materiais):
    """Ferramenta `ver_material` do tutor, presa a esta aula."""
    from livekit.agents import function_tool

    @function_tool
    async def ver_material(numero: int | None = None) -> str:
        """Mostra a prova ou lista que o aluno mandou pelo site. Sem número, o resumo de todas as questões; com número, o enunciado inteiro daquela questão do material mais recente.

        Args:
            numero: número da questão, para ler o enunciado completo.
        """
        if numero is not None and materiais.ultimo is not None:
            completa = questao_completa(materiais.ultimo, numero)
            if completa:
                return completa
            return f"Não há questão {numero} no material. " + resumo(materiais.ultimo)
        return materiais.descrever()

    return ver_material


def ligar(sala: Any, session: Any, agente: Any, materiais: Materiais | None = None) -> Materiais:
    """Ouve o tópico `material` (só o que o servidor manda) e avisa o tutor quando um material fica completo."""
    import asyncio
    import logging

    log = logging.getLogger("tutor.material")
    materiais = materiais or Materiais()

    async def adicionar_ferramenta() -> None:
        try:
            await agente.update_tools([*agente.tools, ferramenta_ver_material(materiais)])
        except Exception as e:
            log.warning("ver_material não registrada: %s", e)

    def ao_receber(pacote: Any) -> None:
        if getattr(pacote, "topic", None) != TOPICO or getattr(pacote, "participant", None) is not None:
            return  # só a rota do site (server SDK) entrega material
        completo = materiais.receber(decodificar(pacote.data))
        if completo is None:
            return
        log.info("material %s recebido: %d questões", completo["id"], len(completo["questoes"]))
        try:
            session.generate_reply(instructions=instrucao_ao_receber(completo))
        except Exception as e:
            log.warning("aviso do material falhou: %s", e)

    sala.on("data_received", ao_receber)
    try:
        tarefa = asyncio.get_running_loop().create_task(adicionar_ferramenta())
        _TAREFAS.add(tarefa)  # mantém a referência viva até terminar
        tarefa.add_done_callback(_TAREFAS.discard)
    except RuntimeError:
        pass
    return materiais
