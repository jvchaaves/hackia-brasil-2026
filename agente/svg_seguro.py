"""SVG do desenhista convertido numa árvore segura para o quadro.

O modelo escreve SVG de verdade (como os artefatos de chat fazem), mas o que vai para a página
é uma árvore JSON `["tag", {atributos}, filho, ...]` só com elementos e atributos de desenho.
Nada de script, estilo, link, imagem externa ou evento. O site confere a mesma lista de novo
(web/src/quadro/svg-seguro.ts) antes de desenhar.
"""

import re
import xml.etree.ElementTree as ET
from typing import Any

ELEMENTOS = {
    "svg", "g", "path", "circle", "ellipse", "rect", "line", "polyline", "polygon", "text", "tspan",
    "defs", "linearGradient", "radialGradient", "stop",
}
ATRIBUTOS = {
    "d", "cx", "cy", "r", "rx", "ry", "x", "y", "x1", "y1", "x2", "y2", "dx", "dy", "width", "height", "points",
    "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "stroke-dasharray", "opacity",
    "fill-opacity", "stroke-opacity", "fill-rule", "transform", "font-size", "font-weight", "text-anchor",
    "dominant-baseline", "id", "offset", "stop-color", "stop-opacity", "gradientUnits", "gradientTransform",
    "fx", "fy", "viewBox",
}
MAX_NOS, MAX_PROFUNDIDADE, MAX_TEXTO, MAX_VALOR, MAX_FONTE = 600, 12, 60, 4000, 20_000
_PROIBIDO = re.compile(r"[<>\"'`\\]|javascript|expression|@import|data:|https?:|//", re.I)
_URL_LOCAL = re.compile(r"^url\(#[A-Za-z][\w-]{0,40}\)$")
_ID = re.compile(r"^[A-Za-z][\w-]{0,40}$")


class SvgInvalido(ValueError):
    pass


def _local(nome: str) -> str:
    return nome.rsplit("}", 1)[-1]


def _valor_ok(nome: str, valor: str) -> bool:
    if not isinstance(valor, str) or len(valor) > MAX_VALOR:
        return False
    if nome == "id":
        return bool(_ID.fullmatch(valor))
    if "url(" in valor:
        return bool(_URL_LOCAL.fullmatch(valor.strip()))
    return not _PROIBIDO.search(valor)


def _texto_ok(texto: str) -> bool:
    return len(texto) <= MAX_TEXTO and not re.search(r"[<>]|https?:|javascript", texto, re.I)


def arvore(no: Any, profundidade: int = 0, conta: list[int] | None = None) -> list:
    """Valida uma árvore já em JSON (do agente ou do site) e devolve a versão limpa; erro levanta SvgInvalido."""
    conta = conta if conta is not None else [0]
    if not isinstance(no, list) or len(no) < 2 or not isinstance(no[0], str) or not isinstance(no[1], dict):
        raise SvgInvalido("nó fora do formato [tag, atributos, ...filhos]")
    tag = no[0]
    if tag not in ELEMENTOS:
        raise SvgInvalido(f"elemento {tag} não permitido")
    if profundidade > MAX_PROFUNDIDADE:
        raise SvgInvalido("árvore funda demais")
    conta[0] += 1
    if conta[0] > MAX_NOS:
        raise SvgInvalido("desenho com elementos demais")
    atributos = {k: v for k, v in no[1].items() if k in ATRIBUTOS and isinstance(v, (str, int, float)) and not isinstance(v, bool)}
    atributos = {k: str(v) for k, v in atributos.items() if _valor_ok(k, str(v))}
    filhos: list = []
    for f in no[2:]:
        if isinstance(f, str):
            t = " ".join(f.split())
            if t and tag in ("text", "tspan") and _texto_ok(t):
                filhos.append(t)
        else:
            filhos.append(arvore(f, profundidade + 1, conta))
    return [tag, atributos, *filhos]


def de_texto(svg: str) -> list:
    """SVG em texto → árvore limpa com raiz <svg viewBox>. Recusa DOCTYPE e entidades (sem expansão de entidade)."""
    if not isinstance(svg, str) or not svg.strip() or len(svg) > MAX_FONTE:
        raise SvgInvalido("svg vazio ou grande demais")
    if re.search(r"<!DOCTYPE|<!ENTITY|<\?xml-stylesheet", svg, re.I):
        raise SvgInvalido("svg com DOCTYPE ou entidade")
    try:
        raiz = ET.fromstring(svg.strip())
    except ET.ParseError as e:
        raise SvgInvalido(f"svg mal formado: {e}") from e

    def converter(el: ET.Element) -> list:
        tag = _local(el.tag)
        no: list = [tag, {_local(k): v for k, v in el.attrib.items()}]
        if el.text and el.text.strip():
            no.append(el.text)
        for filho in el:
            if _local(filho.tag) in ELEMENTOS:
                no.append(converter(filho))
            if filho.tail and filho.tail.strip():
                no.append(filho.tail)
        return no

    bruto = converter(raiz)
    if bruto[0] != "svg":
        raise SvgInvalido("a raiz precisa ser <svg>")
    bruto[1] = {k: v for k, v in bruto[1].items() if k == "viewBox"} or {"viewBox": "0 0 400 300"}
    return arvore(bruto)
