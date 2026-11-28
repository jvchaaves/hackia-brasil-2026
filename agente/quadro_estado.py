"""Espelho do caderno no agente: as mesmas regras de web/src/quadro/caderno.ts (D15 + caderno).

O quadro virou um caderno de folhas numeradas a partir de 1. Cada folha é a grade de sempre
(topo + seis células, no máximo seis elementos). Nada é apagado para abrir espaço:

- id novo vai para a última folha; se cobre célula ocupada ou não cabe (grade cheia ou seis
  elementos), abre a folha seguinte, e a anterior fica como estava;
- mesmo id corrige no lugar, na folha onde ele está; muda de área só se a nova estiver livre;
- seta e destaque vão para a folha mais nova que tem os alvos; sem ela, não entram;
- `focar_pagina` só muda a folha em foco; o foco também vai para onde a última escrita entrou;
- `limpar_quadro` abre folha limpa (sem folha vazia em cima de folha vazia);
- `estado_completo {pagina: N}` é a foto de UMA folha (sem `pagina`: folha 1): cria as folhas
  que faltam antes dela, troca só ela, preserva as outras e nunca abre folha;
- `desenhar {pagina: N}` é a continuação de uma foto grande: entra na folha N ou é descartado.
"""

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
MAX_PAGINAS = 100  # mesmo teto do web: protege de pagina absurda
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
    if tipo == "ilustracao":
        return _corta(c.get("descricao", ""))
    if tipo == "seta":
        return _corta(f"de {c.get('de')} para {c.get('para')}" + (f", {c['rotulo']}" if c.get("rotulo") else ""))
    if tipo == "destaque":
        return f"{c.get('estilo') or 'destaque'} em {c.get('alvo')}"
    return _corta(c.get("texto", ""))


def _ocupadas(lista: list[dict]) -> dict[str, str]:
    return {c: e["elemento"]["id"] for e in lista if e["area"] for c in CELULAS[e["area"]]}


def _remover(lista: list[dict], ids: set[str]) -> list[dict]:
    """Tira os ids e tudo o que aponta para eles (setas e destaques órfãos)."""
    restantes = [e for e in lista if e["elemento"]["id"] not in ids]
    vivos = {e["elemento"]["id"] for e in restantes}
    return [e for e in restantes if all(a in vivos for a in _alvos(e["elemento"]))]


def _alvos(el: dict) -> list:
    c = el.get("conteudo") or {}
    if el.get("tipo") == "seta":
        return [c.get("de"), c.get("para")]
    if el.get("tipo") == "destaque":
        return [c.get("alvo")]
    return []


def _area_livre(el: dict, lista: list[dict]) -> str | None:
    """Área onde o elemento entra na folha sem cobrir ninguém; None se não couber."""
    if len([e for e in lista if e["area"]]) >= MAX_ELEMENTOS:
        return None
    ocupadas = _ocupadas(lista)
    if el.get("area") in CELULAS:
        return None if any(c in ocupadas for c in CELULAS[el["area"]]) else el["area"]
    if el.get("tipo") == "titulo":
        return None if "topo" in ocupadas else "topo"
    return next((c for c in ORDEM_AUTOMATICA if c not in ocupadas), None)


def _numero(n: object) -> int | None:
    """Folha 1-based dentro do teto, ou None."""
    return n if isinstance(n, int) and not isinstance(n, bool) and 1 <= n <= MAX_PAGINAS else None


class Quadro:
    def __init__(self) -> None:
        self.paginas: list[list[dict]] = [[]]
        self.foco = 1
        self.roteiro: dict | None = None
        self.preferencias: dict = {}
        self._contador = 0

    @property
    def elementos(self) -> list[dict]:
        """Elementos da folha em foco."""
        return self.paginas[self.foco - 1]

    @property
    def virgem(self) -> bool:
        """Nada foi desenhado nem configurado: o agente acabou de entrar na sala."""
        return len(self.paginas) == 1 and not self.paginas[0] and self.roteiro is None and not self.preferencias

    @property
    def atual(self) -> int:
        """Número da folha onde vai o próximo desenho novo (a última)."""
        return len(self.paginas)

    def ids(self) -> list[str]:
        return [e["elemento"]["id"] for folha in self.paginas for e in folha]

    def pagina_de(self, id_: str) -> int | None:
        """Folha mais nova que tem o id."""
        return next((n for n in range(self.atual, 0, -1) if any(e["elemento"]["id"] == id_ for e in self.paginas[n - 1])), None)

    def _entrada(self, el: dict, area: str | None) -> dict:
        self._contador += 1
        return {"elemento": el, "area": area, "ordem": self._contador}

    def _garantir(self, n: int) -> None:
        while len(self.paginas) < n:
            self.paginas.append([])

    def _corrigir(self, folha: list[dict], el: dict) -> list[dict]:
        """Mesmo id: troca o conteúdo no lugar. Muda de área só se a nova estiver livre; nunca tira vizinho."""
        i = next(i for i, e in enumerate(folha) if e["elemento"]["id"] == el["id"])
        area = folha[i]["area"]
        if area and el.get("area") in CELULAS and el["area"] != area:
            outros = _ocupadas([e for e in folha if e["elemento"]["id"] != el["id"]])
            if not any(c in outros for c in CELULAS[el["area"]]):
                area = el["area"]
        folha = list(folha)
        folha[i] = self._entrada(el, area)
        return _remover(folha, set())

    def _colocar(self, el: dict, fixa: int | None = None) -> None:
        """Põe um elemento no caderno. `fixa`: folha de um pacote de reposição; aí entra nela ou é descartado."""
        id_ = el["id"]
        onde = self.pagina_de(id_)
        if el["tipo"] in SOBREPOSTOS:
            if onde is not None:
                self.paginas[onde - 1] = _remover(self.paginas[onde - 1], {id_})
            alvos = _alvos(el)

            def tem(n: int) -> bool:
                principais = {e["elemento"]["id"] for e in self.paginas[n - 1] if e["area"]}
                return all(a in principais for a in alvos)

            n = next((k for k in ([fixa] if fixa else range(self.atual, 0, -1)) if tem(k)), None)
            if n is not None:
                self.paginas[n - 1].append(self._entrada(el, None))
                self.foco = n
            return
        if onde is not None:
            era_principal = any(e["elemento"]["id"] == id_ and e["area"] for e in self.paginas[onde - 1])
            if era_principal and fixa in (None, onde):
                self.paginas[onde - 1] = self._corrigir(self.paginas[onde - 1], el)
                self.foco = onde
                return
            self.paginas[onde - 1] = _remover(self.paginas[onde - 1], {id_})
        n = fixa or self.atual
        area = _area_livre(el, self.paginas[n - 1])
        if area is None:
            if fixa is not None or self.atual >= MAX_PAGINAS:
                return  # não cabe: descartado, ninguém é apagado
            self.paginas.append([])
            n, area = self.atual, _area_livre(el, [])
            if area is None:
                return
        self.paginas[n - 1].append(self._entrada(el, area))
        self.foco = n

    def _foto(self, ev: dict) -> None:
        n = 1 if ev.get("pagina") is None else _numero(ev["pagina"])
        if n is None:
            return
        folha: list[dict] = []
        for el in ev.get("elementos", []):
            if any(e["elemento"]["id"] == el["id"] for e in folha):
                folha = self._corrigir(folha, el)
            elif el.get("tipo") in SOBREPOSTOS:
                folha.append(self._entrada(el, None))
            elif area := _area_livre(el, folha):
                folha.append(self._entrada(el, area))
        folha = _remover(folha, set())
        ids = {e["elemento"]["id"] for e in folha}
        self._garantir(n)
        # a foto manda: o mesmo id em outra folha sai de lá (mesmo id = um lugar só)
        self.paginas = [folha if k == n else _remover(f, ids) for k, f in enumerate(self.paginas, 1)]
        self.foco = n
        self.roteiro = ev.get("roteiro")
        if ev.get("preferencias") is not None:
            self.preferencias = ev["preferencias"]

    def aplicar(self, ev: dict) -> None:
        tipo = ev.get("tipo")
        if tipo == "desenhar":
            if ev.get("pagina") is None:
                for el in ev.get("elementos", []):
                    self._colocar(el)
            elif (n := _numero(ev["pagina"])) is not None:
                self._garantir(n)
                for el in ev.get("elementos", []):
                    self._colocar(el, n)
                self.foco = n
        elif tipo == "limpar_quadro":
            if self.paginas[-1] and self.atual < MAX_PAGINAS:
                self.paginas.append([])
            self.foco = self.atual
        elif tipo == "destacar":
            conteudo = {"alvo": ev["id"], **({"estilo": ev["estilo"]} if ev.get("estilo") else {})}
            self._colocar({"id": f"destaque-{ev['id']}", "tipo": "destaque", "conteudo": conteudo})
        elif tipo == "remover":
            ids = set(ev.get("ids", []))
            self.paginas = [_remover(folha, ids) for folha in self.paginas]
        elif tipo == "focar_pagina":
            if (n := _numero(ev.get("pagina"))) is not None and n <= self.atual:
                self.foco = n
        elif tipo == "roteiro":
            self.roteiro = {"passos": ev["passos"], "atual": ev["atual"]}
        elif tipo == "preferencias":
            self.preferencias = {**self.preferencias, **(ev.get("preferencias") or {})}
        elif tipo == "estado_completo":
            self._foto(ev)

    def estado_completo(self, pagina: int | None = None) -> dict:
        """Foto de uma folha (a atual, se não disser qual), para a página do quadro que entra ou
        reconecta. As outras folhas não vão junto (pacote pequeno); o caderno inteiro sai dos
        eventos gravados."""
        n = pagina or self.atual
        elementos = [{**e["elemento"], "area": e["area"]} if e["area"] else e["elemento"] for e in self.paginas[n - 1]]
        ev: dict = {"tipo": "estado_completo", "pagina": n, "elementos": elementos, "roteiro": self.roteiro}
        if self.preferencias:
            ev["preferencias"] = self.preferencias
        return ev

    def _rotulo(self, folha: list[dict]) -> str:
        if not folha:
            return "vazia"
        titulo = next((e["elemento"] for e in folha if e["elemento"]["tipo"] == "titulo"), None)
        principal = titulo or next((e["elemento"] for e in folha if e["area"]), folha[0]["elemento"])
        n = len([e for e in folha if e["area"]])
        return f"{_corta(resumo_conteudo(principal), 4)}, {n} elemento{'s' if n != 1 else ''}"

    def resumo(self) -> str:
        linhas = []
        if self.atual > 1:
            indice = "; ".join(f"{n}. {self._rotulo(f)}" for n, f in enumerate(self.paginas, 1))
            linhas.append(f"Caderno com {self.atual} folhas: {indice}.")
            linhas.append(f"Em foco a folha {self.foco}." + (f" Desenho novo vai para a folha {self.atual}." if self.foco != self.atual else ""))
        folha = self.elementos
        if not folha:
            linhas.append("Quadro vazio." if self.atual == 1 else f"Folha {self.foco} vazia.")
        else:
            def chave(e: dict) -> tuple:
                return (1, e["ordem"]) if not e["area"] else (0, LEITURA.index(CELULAS[e["area"]][0]), e["ordem"])

            linhas.append("Quadro agora, em ordem de leitura:" if self.atual == 1 else f"Folha {self.foco}, em ordem de leitura:")
            for e in sorted(folha, key=chave):
                el = e["elemento"]
                onde = f", {POSICAO[e['area']]}" if e["area"] else ""
                linhas.append(f"- {el['id']}, {el['tipo']}{onde}: {resumo_conteudo(el)}")
        if self.roteiro:
            passos, atual = self.roteiro["passos"], self.roteiro["atual"]
            linhas.append(f"Roteiro no canto, passo atual: {passos[atual] if 0 <= atual < len(passos) else atual}.")
        return "\n".join(linhas)
