"""Espelho do quadro no agente, com as mesmas regras de web/src/quadro/estado.ts (D15)."""

CELULAS = {
    "topo": ["topo"],
    "sup_esq": ["sup_esq"], "sup_centro": ["sup_centro"], "sup_dir": ["sup_dir"],
    "inf_esq": ["inf_esq"], "inf_centro": ["inf_centro"], "inf_dir": ["inf_dir"],
    "esquerda": ["sup_esq", "inf_esq"], "centro": ["sup_centro", "inf_centro"], "direita": ["sup_dir", "inf_dir"],
    "superior": ["sup_esq", "sup_centro", "sup_dir"], "inferior": ["inf_esq", "inf_centro", "inf_dir"],
}
ORDEM_AUTOMATICA = ["sup_esq", "sup_centro", "sup_dir", "inf_esq", "inf_centro", "inf_dir"]
LEITURA = ["topo", *ORDEM_AUTOMATICA]
MAX_ELEMENTOS = 6
SOBREPOSTOS = {"seta", "destaque"}
POSICAO = {
    "topo": "no topo", "sup_esq": "em cima à esquerda", "sup_centro": "em cima no meio", "sup_dir": "em cima à direita",
    "inf_esq": "embaixo à esquerda", "inf_centro": "embaixo no meio", "inf_dir": "embaixo à direita",
    "esquerda": "coluna da esquerda", "centro": "coluna do meio", "direita": "coluna da direita",
    "superior": "linha de cima inteira", "inferior": "linha de baixo inteira",
}


def _corta(texto: str, n: int = 8) -> str:
    palavras = str(texto).split()
    return " ".join(palavras[:n]) + ("…" if len(palavras) > n else "")


def resumo_conteudo(el: dict) -> str:
    c, tipo = el.get("conteudo") or {}, el.get("tipo")
    if tipo == "texto":
        itens = c.get("itens")
        if isinstance(itens, list) and itens:
            return "; ".join(f"{i}. {_corta(t, 4)}" for i, t in enumerate(itens, 1))
        return _corta(c.get("texto", ""))
    if tipo == "formula":
        return _corta(f"{c.get('tex', '')}" + (f", {c['legenda']}" if c.get("legenda") else ""))
    if tipo == "grafico_funcao":
        return _corta(f"y = {c.get('expressao', '')}" + (f", {c['rotulo']}" if c.get("rotulo") else ""))
    if tipo == "diagrama":
        nos = " → ".join(str(n.get("texto", "")) for n in c.get("nos", []) if isinstance(n, dict))
        return _corta(f"{c.get('forma', '')}: {nos}")
    if tipo == "figura":
        return _corta(f"{c.get('peca', '')}" + (f", {c['legenda']}" if c.get("legenda") else ""))
    if tipo == "seta":
        return _corta(f"de {c.get('de')} para {c.get('para')}" + (f", {c['rotulo']}" if c.get("rotulo") else ""))
    if tipo == "destaque":
        return f"{c.get('estilo') or 'destaque'} em {c.get('alvo')}"
    return _corta(c.get("texto", ""))


class Quadro:
    def __init__(self) -> None:
        self.elementos: list[dict] = []
        self.roteiro: dict | None = None
        self.preferencias: dict = {}
        self._contador = 0

    def ids(self) -> list[str]:
        return [e["elemento"]["id"] for e in self.elementos]

    def _ocupadas(self, lista: list[dict]) -> dict[str, str]:
        return {c: e["elemento"]["id"] for e in lista if e["area"] for c in CELULAS[e["area"]]}

    @staticmethod
    def _remover(lista: list[dict], ids: set[str]) -> list[dict]:
        restantes = [e for e in lista if e["elemento"]["id"] not in ids]
        vivos = {e["elemento"]["id"] for e in restantes}

        def vivo(e: dict) -> bool:
            el = e["elemento"]
            c = el.get("conteudo") or {}
            if el["tipo"] == "seta":
                return c.get("de") in vivos and c.get("para") in vivos
            if el["tipo"] == "destaque":
                return c.get("alvo") in vivos
            return True

        return [e for e in restantes if vivo(e)]

    def _escolher_area(self, el: dict, lista: list[dict]) -> str:
        if el.get("area") in CELULAS:
            return el["area"]
        if el["tipo"] == "titulo":
            return "topo"
        ocupadas = self._ocupadas(lista)
        livre = next((c for c in ORDEM_AUTOMATICA if c not in ocupadas), None)
        if livre:
            return livre
        antigos = sorted((e for e in lista if e["area"] and e["area"] != "topo"), key=lambda e: e["ordem"])
        return CELULAS[antigos[0]["area"]][0] if antigos else "sup_esq"

    def _adicionar(self, el: dict) -> None:
        lista = self._remover(self.elementos, {el["id"]})
        if el["tipo"] in SOBREPOSTOS:
            lista.append({"elemento": el, "area": None, "ordem": self._contador})
            self._contador += 1
            self.elementos = self._remover(lista, set())
            return
        area = self._escolher_area(el, lista)
        ocupadas = self._ocupadas(lista)
        lista = self._remover(lista, {ocupadas[c] for c in CELULAS[area] if c in ocupadas})
        lista.append({"elemento": el, "area": area, "ordem": self._contador})
        self._contador += 1
        while len(principais := [e for e in lista if e["area"]]) > MAX_ELEMENTOS:
            antigo = min((e for e in principais if e["area"] != "topo"), key=lambda e: e["ordem"])
            lista = self._remover(lista, {antigo["elemento"]["id"]})
        self.elementos = lista

    def aplicar(self, ev: dict) -> None:
        tipo = ev.get("tipo")
        if tipo == "desenhar":
            for el in ev.get("elementos", []):
                self._adicionar(el)
        elif tipo == "limpar_quadro":
            self.elementos = []
        elif tipo == "destacar":
            conteudo = {"alvo": ev["id"], **({"estilo": ev["estilo"]} if ev.get("estilo") else {})}
            self._adicionar({"id": f"destaque-{ev['id']}", "tipo": "destaque", "conteudo": conteudo})
        elif tipo == "remover":
            self.elementos = self._remover(self.elementos, set(ev.get("ids", [])))
        elif tipo == "roteiro":
            self.roteiro = {"passos": ev["passos"], "atual": ev["atual"]}
        elif tipo == "preferencias":
            self.preferencias = {**self.preferencias, **(ev.get("preferencias") or {})}
        elif tipo == "estado_completo":
            self.elementos, self._contador = [], 0
            self.roteiro = ev.get("roteiro")
            if ev.get("preferencias") is not None:
                self.preferencias = ev["preferencias"]
            for el in ev.get("elementos", []):
                self._adicionar(el)

    def estado_completo(self) -> dict:
        elementos = [{**e["elemento"], "area": e["area"]} if e["area"] else e["elemento"] for e in self.elementos]
        ev: dict = {"tipo": "estado_completo", "elementos": elementos, "roteiro": self.roteiro}
        if self.preferencias:
            ev["preferencias"] = self.preferencias
        return ev

    def resumo(self) -> str:
        if not self.elementos:
            linhas = ["Quadro vazio."]
        else:
            def chave(e: dict) -> tuple:
                return (1, e["ordem"]) if not e["area"] else (0, LEITURA.index(CELULAS[e["area"]][0]), e["ordem"])

            linhas = ["Quadro agora, em ordem de leitura:"]
            for e in sorted(self.elementos, key=chave):
                el = e["elemento"]
                onde = f", {POSICAO[e['area']]}" if e["area"] else ""
                linhas.append(f"- {el['id']}, {el['tipo']}{onde}: {resumo_conteudo(el)}")
        if self.roteiro:
            passos, atual = self.roteiro["passos"], self.roteiro["atual"]
            linhas.append(f"Roteiro no canto, passo atual: {passos[atual] if 0 <= atual < len(passos) else atual}.")
        return "\n".join(linhas)
