import asyncio
import json
import logging
import math
import re
import time
import unicodedata
from pathlib import Path
from typing import Any

from livekit.agents import Agent, ToolError, function_tool

import desenhista
import svg_seguro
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
    "ilustracao": ("descricao",),
    "seta": ("de", "para"),
    "destaque": ("alvo",),
}
RESULTADOS = {"certa", "parcial", "errada"}
# Cenário atrás da coruja na câmera do bot (web/src/mascote/tipos.ts, FUNDOS): sai no tópico `mascote`.
FUNDOS = ("lousa", "quadro_branco", "projetor", "biblioteca", "nenhum")
_CENARIO_POR_DISCIPLINA = {
    **dict.fromkeys(("matematica", "fisica", "quimica"), "lousa"),
    **dict.fromkeys(("biologia", "ciencias"), "projetor"),
    **dict.fromkeys(
        ("portugues", "redacao", "literatura", "historia", "geografia", "filosofia", "sociologia", "ingles"), "biblioteca"
    ),
}
MODOS = {"guiado", "socratico", "explicativo"}
ATRASO_REPUBLICAR = 0.5
ATRASO_RESSINCRONIZAR = 2.0
MAX_RESSINCRONIZACOES = 5  # falhas seguidas de publicação; depois disso espera o quadro reconectar

# Ilustração (plano do caderno): caminhos, círculos, linhas e rótulos em 0 a 100, cor de paleta fixa.
CORES = {"tinta", "azul", "verde", "vermelho", "amarelo", "rosa"}
MAX_FORMAS, MAX_PONTOS, MAX_DESCRICAO, MAX_ROTULO, MAX_CAMINHO = 40, 48, 120, 40, 2400
_TOKENS_CAMINHO = re.compile(r"[MLHVCSQTZmlhvcsqtz]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?|[\s,]+|.")


def normalizar_caminho(d: Any) -> str | None:
    """Mesma regra de `normalizarCaminho` (web/src/quadro/estado.ts): só comandos M L H V C S Q T Z
    e números cortados em -10..110 com uma casa; arco ou qualquer outro caractere derruba o caminho."""
    if not isinstance(d, str) or not d.strip() or len(d) > MAX_CAMINHO:
        return None
    saida: list[str] = []
    for t in _TOKENS_CAMINHO.findall(d):
        if not t.strip(" \t\n\r,"):
            continue
        if re.fullmatch(r"[MLHVCSQTZmlhvcsqtz]", t):
            saida.append(t)
        elif re.match(r"-?(?:\d|\.\d)", t):
            try:
                n = float(t)
            except ValueError:
                return None
            if not math.isfinite(n):
                return None
            v = math.floor(min(110.0, max(-10.0, n)) * 10 + 0.5) / 10
            saida.append(str(int(v)) if v.is_integer() else str(v))
        else:
            return None
    return " ".join(saida) if len(saida) >= 3 and saida[0] in ("M", "m") else None
MARKUP = re.compile(r"[<>]|://|\bwww\.|\bjavascript:|\bdata:\w+/", re.I)

# LiveKit: pacote confiável vai até 15 KiB, e pacote maior pode derrubar o canal de dados
# sem erro (docs.livekit.io/transport/data/packets). Folga para cabeçalho e seq.
MAX_PACOTE_LIVEKIT = 15 * 1024
LIMITE_PACOTE = 12_000
LIMITE_ELEMENTO = 11_000


def _json(v: Any) -> str:
    return json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def tamanho(v: Any) -> int:
    return len(_json(v).encode("utf-8"))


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
    faltam = [c for c in OBRIGATORIOS[tipo] if c not in conteudo or (not conteudo[c] and not isinstance(conteudo[c], list))]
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
    if tipo == "ilustracao" and (erro := _validar_ilustracao(conteudo)):
        return f"{id_}: {erro}"
    if erro := _validar_tipos_do_conteudo(tipo, conteudo):
        return f"{id_}: {erro}"
    return None


def _finito(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)


def _so_texto(v: Any) -> bool:
    return v is None or isinstance(v, str)


def _faixa(v: Any) -> bool:
    return v is None or (isinstance(v, list) and len(v) == 2 and all(_finito(n) for n in v))


def _validar_tipos_do_conteudo(tipo: str, c: dict) -> str | None:
    """Tipos que a página do quadro assume sem checar (web/src/quadro/Quadro.tsx): um objeto, número ou lista
    no lugar de texto derruba a renderização do quadro inteiro, que é o que o Meet está transmitindo."""
    if tipo == "titulo" and not isinstance(c["texto"], str):
        return "texto do titulo deve ser texto"
    if tipo == "formula" and not (isinstance(c["tex"], str) and _so_texto(c.get("legenda"))):
        return "tex e legenda da formula devem ser texto"
    if tipo == "grafico_funcao":
        if not isinstance(c["expressao"], str) or not _so_texto(c.get("rotulo")):
            return "expressao e rotulo do grafico devem ser texto"
        if not (_faixa(c.get("x")) and _faixa(c.get("y"))):
            return "x e y do grafico devem ser [min, max] com números"
        pontos = c.get("pontos")
        if pontos is not None and not (
            isinstance(pontos, list)
            and all(isinstance(p, dict) and _finito(p.get("x")) and _finito(p.get("y")) and _so_texto(p.get("rotulo")) for p in pontos)
        ):
            return "pontos do grafico devem ser lista de {x, y, rotulo?} com números"
    if tipo == "diagrama":
        if not all(isinstance(n["id"], str) and isinstance(n["texto"], str) for n in c["nos"]):
            return "id e texto de cada no devem ser texto"
        ligacoes = c.get("ligacoes")
        if ligacoes is not None and not (
            isinstance(ligacoes, list)
            and all(isinstance(li, dict) and isinstance(li.get("de"), str) and isinstance(li.get("para"), str) and _so_texto(li.get("rotulo")) for li in ligacoes)
        ):
            return "ligacoes deve ser lista de {de, para, rotulo?} com ids de nos"
    if tipo == "figura":
        rotulos = c.get("rotulos")
        if not _so_texto(c.get("legenda")) or not (
            rotulos is None or (isinstance(rotulos, dict) and all(isinstance(v, str) for v in rotulos.values()))
        ):
            return "legenda deve ser texto e rotulos um objeto de textos"
        if any(c.get(k) is not None and not _finito(c[k]) for k in ("partes", "pintadas")):
            return "partes e pintadas devem ser números"
    if tipo == "seta" and not (isinstance(c["de"], str) and isinstance(c["para"], str) and _so_texto(c.get("rotulo"))):
        return "de, para e rotulo da seta devem ser texto"
    if tipo == "destaque" and not isinstance(c["alvo"], str):
        return "alvo do destaque deve ser o id de um elemento"
    return None


def _coordenada(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) and 0 <= v <= 100


def _texto_limpo(v: Any, limite: int) -> bool:
    return isinstance(v, str) and bool(v.strip()) and len(v) <= limite and not MARKUP.search(v)


def _validar_ilustracao(c: dict) -> str | None:
    if not _texto_limpo(c.get("descricao"), MAX_DESCRICAO):
        return f"descricao deve ser texto simples de até {MAX_DESCRICAO} caracteres, sem marcação nem link"
    if "svg" in c:
        try:
            svg_seguro.arvore(c["svg"])
        except svg_seguro.SvgInvalido as e:
            return f"svg: {e}"
        return None
    formas = c.get("formas")
    if not isinstance(formas, list) or not 1 <= len(formas) <= MAX_FORMAS:
        return f"formas deve ser lista de 1 a {MAX_FORMAS} formas"
    for i, f in enumerate(formas, 1):
        if not isinstance(f, dict):
            return f"forma {i} deve ser um objeto"
        for chave in ("cor", "preenchimento"):
            if f.get(chave) is not None and f[chave] not in CORES:
                return f"forma {i}: {chave} deve ser {', '.join(sorted(CORES))}"
        if f.get("tipo") == "linha":
            pontos = f.get("pontos")
            if not isinstance(pontos, list) or not 2 <= len(pontos) <= MAX_PONTOS:
                return f"forma {i}: linha precisa de 2 a {MAX_PONTOS} pontos"
            if not all(isinstance(p, list) and len(p) == 2 and all(_coordenada(v) for v in p) for p in pontos):
                return f"forma {i}: cada ponto é [x, y] com números de 0 a 100"
        elif f.get("tipo") == "caminho":
            if normalizar_caminho(f.get("d")) is None:
                return f"forma {i}: caminho precisa de d com M L H V C S Q T Z e números, até {MAX_CAMINHO} caracteres"
        elif f.get("tipo") == "circulo":
            if not (_coordenada(f.get("x")) and _coordenada(f.get("y")) and _coordenada(f.get("r")) and 0.5 <= f["r"] <= 50):
                return f"forma {i}: circulo precisa de x e y de 0 a 100 e r de 0,5 a 50"
        elif f.get("tipo") == "rotulo":
            if not (_coordenada(f.get("x")) and _coordenada(f.get("y"))):
                return f"forma {i}: rotulo precisa de x e y de 0 a 100"
            if not _texto_limpo(f.get("texto"), MAX_ROTULO):
                return f"forma {i}: texto do rotulo deve ter até {MAX_ROTULO} caracteres, sem marcação nem link"
        else:
            return f"forma {i}: tipo deve ser caminho, circulo, linha ou rotulo"
    return None


def _num(v: float) -> int | float:
    r = round(float(v), 1)
    return int(r) if r.is_integer() else r


def _limpar_ilustracao(c: dict) -> dict:
    """Só as chaves do contrato chegam à página: nada de estilo, markup ou campo extra do modelo."""
    if "svg" in c:
        return {"descricao": c["descricao"].strip(), "svg": svg_seguro.arvore(c["svg"])}
    formas = []
    for f in c["formas"]:
        if f["tipo"] == "linha":
            forma = {"tipo": "linha", "pontos": [[_num(x), _num(y)] for x, y in f["pontos"]]}
            if f.get("fechada") is True:
                forma["fechada"] = True
        elif f["tipo"] == "caminho":
            forma = {"tipo": "caminho", "d": normalizar_caminho(f["d"])}
        elif f["tipo"] == "circulo":
            forma = {"tipo": "circulo", "x": _num(f["x"]), "y": _num(f["y"]), "r": _num(f["r"])}
        else:
            formas.append({"tipo": "rotulo", "x": _num(f["x"]), "y": _num(f["y"]), "texto": f["texto"].strip()})
            continue
        for chave in ("cor", "preenchimento"):
            if f.get(chave):
                forma[chave] = f[chave]
        formas.append(forma)
    return {"descricao": c["descricao"].strip(), "formas": formas}


def limpar_elemento(el: dict) -> dict:
    conteudo = _limpar_ilustracao(el["conteudo"]) if el["tipo"] == "ilustracao" else el["conteudo"]
    limpo = {"id": el["id"], "tipo": el["tipo"], "conteudo": conteudo}
    if el.get("area"):
        limpo["area"] = el["area"]
    return limpo


def _encolher(el: dict) -> dict:
    """Tira os caminhos maiores até o desenho caber num pacote; rótulos e formas pequenas ficam.
    (Cortar a lista ao meio perdia os rótulos, que vêm no fim, e ainda podia passar do limite.)"""
    formas = el["conteudo"]["formas"]
    while tamanho(el) > LIMITE_ELEMENTO and len(formas) > 1:
        maior = max(range(len(formas)), key=lambda i: tamanho(formas[i]))
        if formas[maior]["tipo"] == "rotulo":
            break
        del formas[maior]
    return el


def partir(evento: dict) -> list[dict]:
    """Divide desenhar ou estado_completo grande em pacotes que cabem no canal.

    A foto continua sendo um estado_completo (com a primeira parte); o resto vai como desenhar
    com a área já escolhida, então a folha refeita é a mesma e nenhuma folha nova abre.
    """
    folga = len(',"seq":') + 16
    if evento.get("tipo") not in ("desenhar", "estado_completo") or tamanho(evento) + folga <= LIMITE_PACOTE:
        return [evento]
    partes: list[dict] = []
    atual = {**evento, "elementos": []}
    for el in evento.get("elementos", []):
        maior = {**atual, "elementos": [*atual["elementos"], el]}
        if atual["elementos"] and tamanho(maior) + folga > LIMITE_PACOTE:
            partes.append(atual)
            atual = {"tipo": "desenhar", "elementos": [el]}
            if evento["tipo"] == "estado_completo" and evento.get("pagina"):
                atual["pagina"] = evento["pagina"]
        else:
            atual = maior
    partes.append(atual)
    return partes


def _nome_da_disciplina(disciplina: Any) -> str:
    return unicodedata.normalize("NFD", str(disciplina or "")).encode("ascii", "ignore").decode().strip().lower()


def cenario_da_disciplina(disciplina: Any) -> str:
    """Fundo atrás do tutor pela matéria: exatas na lousa, biologia no projetor, humanas e línguas na biblioteca."""
    return _CENARIO_POR_DISCIPLINA.get(_nome_da_disciplina(disciplina), "quadro_branco")


class Canal:
    """Publica no canal de dados da sala sem bloquear a fala; sem sala, só registra."""

    def __init__(self, sala: Any = None):
        self.sala = sala
        self._seq = 0
        self._tarefas: set[asyncio.Task] = set()
        self.ao_falhar: Any = None  # chamado quando um pacote do quadro não chega à sala
        self._falhas_seguidas = 0

    def proximo_seq(self) -> int:
        self._seq = max(self._seq + 1, int(time.time() * 1000))
        return self._seq

    def publicar(self, topico: str, payload: dict) -> None:
        sala = self.sala
        if sala is None or not sala.isconnected():
            log.debug("sem sala, %s não publicado: %s", topico, payload)
            return
        dados = _json(payload)
        if len(dados.encode("utf-8")) > MAX_PACOTE_LIVEKIT:
            log.warning("%s com %d bytes não publicado: derrubaria o canal de dados", topico, len(dados.encode("utf-8")))
            return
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
            self._falhas_seguidas = 0
        except Exception as e:
            log.warning("publicar em %s falhou: %s", topico, type(e).__name__)
            self._falhas_seguidas += 1
            if topico == "quadro" and self.ao_falhar is not None and self._falhas_seguidas <= MAX_RESSINCRONIZACOES:
                self.ao_falhar()

    def quadro(self, evento: dict) -> list[dict]:
        """Publica e grava o evento, em mais de um pacote se não couber num só."""
        payloads = []
        for parte in partir(evento):
            payload = {**parte, "seq": self.proximo_seq()}
            self.publicar("quadro", payload)
            registrar({"evento": "quadro", "payload": payload})
            payloads.append(payload)
        return payloads

    def mascote(self, estado: str) -> None:
        self.publicar("mascote", {"estado": estado})

    def cenario(self, fundo: str) -> None:
        self.publicar("mascote", {"tipo": "cenario", "fundo": fundo})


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
        self.cenario = cenario_da_disciplina(self.plano.get("disciplina"))
        self.ilustracoes_a_caminho: set[str] = set()
        self.ilustracoes_falhas: dict[str, str] = {}
        self._ressinc_agendada = False
        self.canal.ao_falhar = self._ressincronizar_quadro

    def _avisar(self, instrucoes: str) -> None:
        """Fala uma orientação ao modelo agora, sem esperar o aluno (a fala em curso não é cortada)."""
        try:
            self.session.generate_reply(instructions=instrucoes)
        except Exception as e:
            log.debug("aviso ao tutor não falado: %s", type(e).__name__)

    def _avisar_desenho_pronto(self, id_: str, pedido: str) -> None:
        """Fala e desenho juntos: quando o desenho termina de aparecer, o tutor explica apontando as partes dele."""
        el = next((e["elemento"] for f in self.espelho.paginas for e in f if e["elemento"]["id"] == id_), None)
        rotulos: list[str] = []

        def coletar(no: Any) -> None:
            if isinstance(no, list) and len(no) >= 2:
                for f in no[2:]:
                    if isinstance(f, str) and no[0] in ("text", "tspan"):
                        rotulos.append(f)
                    else:
                        coletar(f)

        if el:
            coletar((el.get("conteudo") or {}).get("svg"))
        sessao = getattr(self, "_activity", None) and getattr(self, "session", None)
        if sessao is not None and getattr(sessao, "user_state", "") == "speaking":
            return  # o aluno está falando: não atropela; ele vê o desenho e o tutor fala dele na próxima vez
        partes = f" As partes nomeadas são: {', '.join(dict.fromkeys(rotulos))[:300]}." if rotulos else ""
        self._avisar(
            f"O desenho {id_} ({pedido}) acabou de aparecer no quadro.{partes} Agora explique a dúvida do aluno usando o desenho, "
            "apontando duas ou três partes pelo nome, em no máximo três frases curtas, e termine com uma pergunta curta. "
            "Não anuncie o desenho nem repita o pedido dele."
        )

    def _avisar_falha_do_desenho(self, id_: str, pedido: str) -> None:
        self._avisar(
            f"O desenho {id_} ({pedido}) não saiu no quadro. Diga ao aluno em uma frase que não deu para desenhar agora,"
            " não aponte para ele e explique falando ou com desenhar, usando um diagrama, texto ou figura simples."
        )

    def _ressincronizar_quadro(self) -> None:
        """Um pacote do quadro não chegou à sala: em instantes manda a foto da folha, para a página e o espelho voltarem a ser iguais."""
        if self._ressinc_agendada:
            return
        self._ressinc_agendada = True

        def foto() -> None:
            self._ressinc_agendada = False
            self.republicar_quadro()

        try:
            asyncio.get_running_loop().call_later(ATRASO_RESSINCRONIZAR, foto)
        except RuntimeError:
            self._ressinc_agendada = False

    async def tts_node(self, text: Any, model_settings: Any) -> Any:
        """Limpa o texto antes da voz (quebras de linha, markdown, reticências), pedaço a pedaço, sem atrasar."""
        from voz import limpar_para_voz

        async def limpo():
            async for pedaco in text:
                yield limpar_para_voz(pedaco) if "\n" not in pedaco or pedaco.strip() else " "

        return Agent.default.tts_node(self, limpo(), model_settings)

    def _mascote(self, estado: str) -> None:
        if estado != self._estado_mascote:
            self._estado_mascote = estado
            self.canal.mascote(estado)

    def publicar_cenario(self) -> None:
        """Manda o cenário atual: ao entrar na sala e quando a página do mascote entra ou reconecta."""
        self.canal.cenario(self.cenario)

    def _trocar_cenario(self, fundo: str) -> bool:
        if fundo == self.cenario:
            return False
        self.cenario = fundo
        registrar({"evento": "cenario", "fundo": fundo, "instante_s": round(time.time() - self.inicio)})
        self.publicar_cenario()
        return True

    def mascote_entrou(self, participante: Any, mudou: dict | None = None) -> bool:
        """Agenda o cenário quando a página do mascote entra, reconecta ou ganha o papel."""
        if papel(participante) != "mascote" or (mudou is not None and "papel" not in mudou):
            return False
        try:
            asyncio.get_running_loop().call_later(ATRASO_REPUBLICAR, self.publicar_cenario)
        except RuntimeError:
            self.publicar_cenario()
        return True

    def _no_quadro(self, evento: dict) -> str:
        """Publica, aplica no espelho e, se a escrita mudou a folha em foco, avisa com
        focar_pagina: o agente é a autoridade do foco e o Meet acompanha."""
        antes = self.espelho.foco
        for payload in self.canal.quadro(evento):
            self.espelho.aplicar(payload)
        if evento["tipo"] not in ("focar_pagina", "estado_completo") and self.espelho.foco != antes:
            self.espelho.aplicar(self.canal.quadro({"tipo": "focar_pagina", "pagina": self.espelho.foco})[0])
        return self.espelho.resumo()

    def republicar_quadro(self) -> None:
        """Foto da folha atual (estado_completo com pagina). Aplicada também no espelho, que
        assim continua igual ao que a página do quadro reconstrói: nenhuma folha nova abre."""
        for payload in self.canal.quadro(self.espelho.estado_completo()):
            self.espelho.aplicar(payload)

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
                log.warning("instruções não atualizadas (modo, tema ou redação ficam como estavam): %s", type(e).__name__)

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
        """Desenha na folha atual do caderno. Chame ANTES da frase que o desenho acompanha, sem anunciar o desenho.

        Args:
            elementos: lista de {id, tipo, conteudo, area?}, de preferência um só. tipo e conteudo: titulo {texto} · texto {itens: até 4 frases curtas} · formula {tex, legenda?} · grafico_funcao {expressao: "x^2 - 4", x?: [min,max], y?: [min,max], pontos?: [{x,y,rotulo?}]} · diagrama {forma: fluxo|ciclo|mapa, nos: [{id,texto}], ligacoes?: [{de,para,rotulo?}]} · figura {peca: celula|cromossomo|triangulo|atomo|fracao, rotulos?, legenda?, partes?, pintadas?}: só quando o assunto é exatamente essa peça genérica (triangulo é o triângulo retângulo da matemática); para qualquer outra coisa concreta use a ferramenta ilustrar · seta {de: id, para: id, rotulo?} · destaque {alvo: id, estilo?: circulo|caixa|sublinhado}. area (opcional): topo, sup_esq, sup_centro, sup_dir, inf_esq, inf_centro, inf_dir, esquerda, centro, direita, superior, inferior. Mesmo id corrige o elemento no lugar; id novo que não cabe na folha abre uma folha nova, sem apagar nada.
        """
        if not isinstance(elementos, list) or not elementos:
            raise ToolError("desenhar precisa de pelo menos um elemento")
        for el in elementos:
            if erro := validar_elemento(el):
                raise ToolError(f"desenho inválido: {erro}")
        limpos = [limpar_elemento(el) for el in elementos]
        for el in limpos:
            if tamanho(el) > LIMITE_ELEMENTO:
                raise ToolError(f"desenho inválido: {el['id']} é grande demais; use menos texto, formas ou pontos")
        return "desenhado. " + self._no_quadro({"tipo": "desenhar", "elementos": limpos})

    @function_tool
    async def ilustrar(self, o_que: str, area: str | None = None, id: str | None = None) -> str:
        """Desenha no quadro qualquer coisa concreta que o aluno pedir ou que a explicação precise (corpo humano, órgão, um tipo específico de célula, planta, objeto, mapa, cena). Um desenhista faz o traço em alguns segundos; continue falando enquanto isso, sem anunciar.

        Args:
            o_que: o que desenhar, específico e com as partes que devem ter nome, por exemplo "corpo humano de frente, marcando ovários e testículos".
            area: opcional; para desenho alto use uma coluna (esquerda, centro, direita), para largo uma linha (superior, inferior).
            id: opcional; o mesmo id de um desenho anterior o refaz no lugar.
        """
        pedido = o_que.strip() if isinstance(o_que, str) else ""
        if not 3 <= len(pedido) <= 300:
            raise ToolError("o_que deve descrever o desenho em 3 a 300 letras")
        if area is not None and area not in AREAS:
            raise ToolError(f"área inválida; use {', '.join(sorted(AREAS))}")
        id_ = id if isinstance(id, str) and re.fullmatch(r"[\w-]{1,40}", id or "") else f"il{int(time.time() * 1000) % 10_000_000}"
        contexto = f"{self.plano.get('disciplina', '')}: {self.plano.get('tema', '')}".strip(": ")

        def publicar(svg_texto: str, descricao: str) -> int:
            conteudo = {"descricao": descricao, "svg": svg_seguro.de_texto(svg_texto)}
            el = {"id": id_, "tipo": "ilustracao", "conteudo": conteudo, **({"area": area} if area else {})}
            if erro := validar_elemento(el):
                raise RuntimeError(erro)
            limpo = limpar_elemento(el)
            if tamanho(limpo) > LIMITE_ELEMENTO:
                raise RuntimeError(f"desenho com {tamanho(limpo)} bytes não cabe no canal")
            self._no_quadro({"tipo": "desenhar", "elementos": [limpo]})
            return tamanho(limpo)

        async def fazer() -> None:
            try:
                curto = re.sub(r"[<>&\"']", "", pedido)[:40]
                # Rascunho na hora: o aluno vê que o desenho começou, e ele cresce no mesmo lugar.
                publicar(
                    '<svg viewBox="0 0 400 300"><rect x="12" y="12" width="376" height="276" rx="18" fill="#fff7e6" '
                    'stroke="#c9a96a" stroke-width="2" stroke-dasharray="8 8"/>'
                    f'<text x="200" y="156" text-anchor="middle" font-size="15" fill="#556476">desenhando: {curto}…</text></svg>',
                    pedido[:MAX_DESCRICAO],
                )
                bytes_ = 0
                async for legenda, parcial, final in desenhista.desenhar_aos_poucos(pedido, contexto):
                    descricao = re.sub(r"[<>]", "", legenda or pedido).strip()[:MAX_DESCRICAO] or pedido[:MAX_DESCRICAO]
                    try:
                        bytes_ = publicar(parcial, descricao)
                    except (svg_seguro.SvgInvalido, RuntimeError):
                        if final:
                            raise
                registrar({"evento": "ilustracao", "id": id_, "bytes": bytes_})
                self._avisar_desenho_pronto(id_, pedido)
            except Exception as e:
                log.warning("ilustração %s não saiu: %s", id_, e)
                self.ilustracoes_falhas[id_] = pedido
                self._avisar_falha_do_desenho(id_, pedido)
            finally:
                self.ilustracoes_a_caminho.discard(id_)

        try:
            tarefa = asyncio.get_running_loop().create_task(fazer())
        except RuntimeError:
            raise ToolError("sem laço de eventos para desenhar")
        self.ilustracoes_a_caminho.add(id_)
        self.ilustracoes_falhas.pop(id_, None)
        self.canal._tarefas.add(tarefa)
        tarefa.add_done_callback(self.canal._tarefas.discard)
        return f"desenho {id_} encomendado: ele vai se montando no quadro em poucos segundos. Agora diga só uma frase curta com a ideia principal da resposta, sem descrever o desenho; quando ele terminar, você recebe um aviso para explicar apontando as partes."

    @function_tool
    async def limpar_quadro(self) -> str:
        """Começa uma folha limpa no caderno, ao mudar de assunto. As folhas anteriores ficam guardadas."""
        return "folha nova. " + self._no_quadro({"tipo": "limpar_quadro"})

    @function_tool
    async def ver_quadro(self) -> str:
        """Mostra o caderno: as folhas que existem e, da folha em foco, id, tipo, posição e conteúdo de cada elemento. Use quando o aluno apontar para algo do quadro."""
        linhas = [self.espelho.resumo()]
        if self.ilustracoes_a_caminho:
            linhas.append(f"Desenhos a caminho, ainda não aparecem: {', '.join(sorted(self.ilustracoes_a_caminho))}.")
        if self.ilustracoes_falhas:
            linhas.append("Desenhos que não saíram, não estão no quadro: " + "; ".join(f"{i} ({p})" for i, p in self.ilustracoes_falhas.items()) + ".")
        return "\n".join(linhas)

    @function_tool
    async def visao_geral(self, de: int | None = None, ate: int | None = None) -> str:
        """Afasta a câmera do quadro e mostra juntas as folhas do assunto, como um zoom para trás. Use para recapitular, ligar as partes ou quando o aluno pedir para ver tudo. O próximo desenho ou focar_pagina volta ao normal.

        Args:
            de: primeira folha (1-based); sem ela, a folha do último título.
            ate: última folha; sem ela, a última folha.
        """
        total = self.espelho.atual
        if total < 2:
            raise ToolError("só há uma folha; não há o que juntar")
        if de is None:
            titulos = [n for n, folha in enumerate(self.espelho.paginas, 1) if any(e["elemento"]["tipo"] == "titulo" for e in folha)]
            de = titulos[-1] if titulos and titulos[-1] < total else max(1, total - 5)
        ate = total if ate is None else ate
        if not (isinstance(de, int) and isinstance(ate, int) and 1 <= de < ate <= total):
            raise ToolError(f"use folhas entre 1 e {total}, com de menor que ate")
        de = max(de, ate - 8)
        self._no_quadro({"tipo": "visao_geral", "de": de, "ate": ate})
        return f"visão geral das folhas {de} a {ate} no quadro. Recapitule ligando as partes, apontando as folhas pelo assunto."

    @function_tool
    async def focar_pagina(self, pagina: int) -> str:
        """Mostra ao aluno uma folha do caderno, para voltar a algo de antes. O próximo desenho novo volta para a folha atual.

        Args:
            pagina: número da folha, começando em 1.
        """
        if isinstance(pagina, bool) or not isinstance(pagina, int) or not 1 <= pagina <= self.espelho.atual:
            raise ToolError(f"pagina deve estar entre 1 e {self.espelho.atual}")
        # A página do quadro pode ter reconectado sem as folhas antigas: a foto vai antes do foco.
        if pagina != self.espelho.atual:
            self._no_quadro(self.espelho.estado_completo(pagina))
        return f"folha {pagina} em foco. " + self._no_quadro({"tipo": "focar_pagina", "pagina": pagina})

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
        if _nome_da_disciplina(disciplina) != _nome_da_disciplina(self.plano.get("disciplina")):
            self._trocar_cenario(cenario_da_disciplina(disciplina))
        # Folha nova e roteiro limpo; as folhas do tema anterior continuam no caderno.
        self._no_quadro({"tipo": "limpar_quadro"})
        self.espelho.roteiro = None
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
            f"Tema agora: {tema}, de {disciplina}. Folha nova no caderno e roteiro limpo; as folhas anteriores ficam guardadas."
            " Para este tema você não tem o material da escola: diga isso ao aluno em uma frase e não invente capítulo nem página."
            f" Recomece o método pela sondagem: pergunte o que ele já sabe de {tema} e parta da resposta, uma ideia por vez, com desenho e checagem."
            + roteiro
        )

    @function_tool
    async def mudar_cenario(self, fundo: str) -> str:
        """Troca o cenário atrás do tutor na câmera quando a conversa pedir, por exemplo: redação → biblioteca,
        slide ou gráfico → projetor, conta no quadro → lousa. Não anuncie a troca.

        Args:
            fundo: lousa, quadro_branco, projetor, biblioteca ou nenhum.
        """
        fundo = (fundo or "").strip().lower()
        if fundo not in FUNDOS:
            raise ToolError(f"fundo deve ser {', '.join(FUNDOS)}")
        if not self._trocar_cenario(fundo):
            return f"o cenário já é {fundo}"
        return f"cenário agora: {fundo}"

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
