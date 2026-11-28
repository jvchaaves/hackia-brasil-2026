import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from quadro_estado import MAX_ELEMENTOS, Quadro, resumo_conteudo  # noqa: E402


def texto(id_, area=None, t=None):
    return {"id": id_, "tipo": "texto", "conteudo": {"texto": t or id_}, **({"area": area} if area else {})}


def titulo(id_, t="Meiose"):
    return {"id": id_, "tipo": "titulo", "conteudo": {"texto": t}}


def desenhar(*elementos):
    return {"tipo": "desenhar", "elementos": list(elementos)}


def quadro(*eventos):
    q = Quadro()
    for ev in eventos:
        q.aplicar(ev)
    return q


def folhas(q):
    """Cada folha como lista de (id, area, conteudo), na ordem da folha."""
    return [[(e["elemento"]["id"], e["area"], e["elemento"]["conteudo"]) for e in f] for f in q.paginas]


def ids_por_folha(q):
    return [[e["elemento"]["id"] for e in f] for f in q.paginas]


def test_titulo_no_topo_e_texto_preenche_a_grade_em_ordem():
    q = quadro(desenhar(titulo("t"), texto("a"), texto("b")))
    assert [e["area"] for e in q.elementos] == ["topo", "sup_esq", "sup_centro"]
    assert q.atual == 1 and q.foco == 1


def test_colisao_de_area_abre_folha_e_preserva_o_desenho_anterior():
    q = quadro(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")))
    assert ids_por_folha(q) == [["a"], ["b"]]
    assert folhas(q)[0] == [("a", "esquerda", {"texto": "a"})]
    assert q.foco == 2 and q.ids() == ["a", "b"]


def test_titulo_novo_com_topo_ocupado_abre_folha():
    q = quadro(desenhar(titulo("t1"), texto("a")), desenhar(titulo("t2", "Fases")))
    assert ids_por_folha(q) == [["t1", "a"], ["t2"]]


def test_falta_de_espaco_abre_folha_sem_apagar_nada():
    q = quadro(desenhar(titulo("t"), *[texto(f"e{i}") for i in range(6)]))
    assert ids_por_folha(q) == [["t", "e0", "e1", "e2", "e3", "e4"], ["e5"]]
    assert len([e for e in q.paginas[0] if e["area"]]) == MAX_ELEMENTOS
    for i in range(6, 14):
        q.aplicar(desenhar(texto(f"e{i}")))
    assert sorted(q.ids()) == sorted(["t", *[f"e{i}" for i in range(14)]])
    assert all(len([e for e in f if e["area"]]) <= MAX_ELEMENTOS for f in q.paginas)
    assert q.atual == 3 and q.foco == 3


def test_mesmo_id_corrige_no_lugar_mesmo_em_folha_anterior():
    q = quadro(desenhar(texto("a", "sup_esq"), texto("b")), desenhar(texto("c", "esquerda")))
    assert q.atual == 2 and q.foco == 2
    q.aplicar(desenhar(texto("a", t="a corrigido")))
    assert folhas(q)[0] == [("a", "sup_esq", {"texto": "a corrigido"}), ("b", "sup_centro", {"texto": "b"})]
    assert q.atual == 2 and q.foco == 1
    q.aplicar(desenhar(texto("a", "inf_dir")))
    assert folhas(q)[0][0][:2] == ("a", "inf_dir") and q.atual == 2


def test_mesmo_id_para_area_ocupada_corrige_no_lugar_sem_tirar_vizinho():
    q = quadro(desenhar(texto("a", "sup_esq"), texto("b", "sup_centro"), {"id": "s", "tipo": "seta", "conteudo": {"de": "a", "para": "b"}}))
    q.aplicar(desenhar(texto("a", "superior")))
    assert ids_por_folha(q) == [["a", "b", "s"]]
    assert q.paginas[0][0]["area"] == "sup_esq"


def test_seta_e_destaque_ficam_na_folha_do_alvo():
    q = quadro(desenhar(texto("a"), texto("b")), {"tipo": "limpar_quadro"}, desenhar(texto("c")))
    q.aplicar({"tipo": "destacar", "id": "a", "estilo": "circulo"})
    assert ids_por_folha(q) == [["a", "b", "destaque-a"], ["c"]] and q.foco == 1
    q.aplicar(desenhar({"id": "s", "tipo": "seta", "conteudo": {"de": "a", "para": "c"}}))
    assert "s" not in q.ids()
    q.aplicar(desenhar({"id": "s2", "tipo": "seta", "conteudo": {"de": "a", "para": "b"}}))
    assert ids_por_folha(q)[0] == ["a", "b", "destaque-a", "s2"]
    q.aplicar({"tipo": "remover", "ids": ["b"]})
    assert ids_por_folha(q) == [["a", "destaque-a"], ["c"]]


def test_destaque_de_alvo_inexistente_nao_entra():
    assert quadro({"tipo": "destacar", "id": "x"}).ids() == []


def test_limpar_abre_folha_limpa_sem_folha_vazia_espuria():
    q = quadro({"tipo": "limpar_quadro"}, {"tipo": "limpar_quadro"})
    assert q.atual == 1
    q = quadro(desenhar(texto("a")), {"tipo": "roteiro", "passos": ["A", "B"], "atual": 1}, {"tipo": "limpar_quadro"}, {"tipo": "limpar_quadro"})
    assert ids_por_folha(q) == [["a"], []] and q.foco == 2
    assert q.roteiro == {"passos": ["A", "B"], "atual": 1}
    q.aplicar(desenhar(texto("b")))
    assert ids_por_folha(q) == [["a"], ["b"]]


def test_focar_pagina_so_muda_o_foco_e_desenho_novo_volta_para_a_folha_atual():
    q = quadro(desenhar(texto("a", "esquerda")), desenhar(texto("b", "esquerda")))
    q.aplicar({"tipo": "focar_pagina", "pagina": 1})
    assert q.foco == 1 and [e["elemento"]["id"] for e in q.elementos] == ["a"]
    for ruim in (0, 3, "1", True, None):
        q.aplicar({"tipo": "focar_pagina", "pagina": ruim})
        assert q.foco == 1
    q.aplicar(desenhar(texto("c")))
    assert ids_por_folha(q) == [["a"], ["b", "c"]] and q.foco == 2


def test_estado_completo_sem_pagina_troca_so_a_folha_1():
    q = quadro(desenhar(texto("a", "esquerda")), desenhar(texto("b", "esquerda")), {"tipo": "roteiro", "passos": ["A"], "atual": 0})
    q.aplicar({"tipo": "estado_completo", "elementos": [texto("z")]})
    assert ids_por_folha(q) == [["z"], ["b"]] and q.roteiro is None and q.foco == 1


def caderno_de_tres_folhas():
    return quadro(
        desenhar(titulo("t"), *[texto(f"e{i}") for i in range(6)]),
        {"tipo": "destacar", "id": "e5", "estilo": "circulo"},
        {"tipo": "roteiro", "passos": ["A", "B"], "atual": 1},
        {"tipo": "limpar_quadro"},
        desenhar(titulo("t2", "Fases"), {"id": "f", "tipo": "formula", "area": "direita", "conteudo": {"tex": "2n \\to n"}}),
        {"tipo": "focar_pagina", "pagina": 1},
    )


def test_estado_completo_e_a_folha_atual_com_numero():
    q = caderno_de_tres_folhas()
    foto = q.estado_completo()
    assert foto["pagina"] == 3 == q.atual
    assert [e["id"] for e in foto["elementos"]] == ["t2", "f"]
    assert foto["elementos"][1]["area"] == "direita" and foto["roteiro"] == {"passos": ["A", "B"], "atual": 1}


def test_reconexao_nao_cria_folha_espuria():
    q = caderno_de_tres_folhas()
    antes = folhas(q)
    for _ in range(3):
        q.aplicar(q.estado_completo())
    assert folhas(q) == antes and q.atual == 3 and q.foco == 3


def test_pagina_do_quadro_que_reconecta_fica_igual_na_folha_atual_e_segue_igual():
    vivo = caderno_de_tres_folhas()
    novo = quadro(vivo.estado_completo())
    assert novo.atual == 3 and novo.paginas[:2] == [[], []]
    assert folhas(novo)[2] == folhas(vivo)[2]
    assert novo.resumo() == quadro(vivo.estado_completo()).resumo()
    seguintes = [desenhar(texto("g")), desenhar(texto("h", "inf_dir")), desenhar(titulo("t3", "Prática"))]
    for ev in seguintes:
        vivo.aplicar(ev)
        novo.aplicar(ev)
    assert novo.atual == vivo.atual == 4
    assert folhas(novo)[2:] == folhas(vivo)[2:]


def test_revisao_refaz_o_caderno_dos_eventos_em_ordem():
    eventos = [
        desenhar(titulo("t"), texto("a", "esquerda")),
        desenhar(texto("b", "inf_esq")),
        {"tipo": "destacar", "id": "a"},
        desenhar(texto("a", t="a corrigido")),
        {"tipo": "limpar_quadro"},
        desenhar({"id": "il", "tipo": "ilustracao", "area": "superior", "conteudo": {"descricao": "rampa", "formas": [{"tipo": "linha", "pontos": [[0, 100], [100, 0]]}]}}),
        {"tipo": "focar_pagina", "pagina": 1},
    ]
    vivo = Quadro()
    gravados = []
    for i, ev in enumerate(eventos):
        vivo.aplicar(ev)
        gravados.append(ev)
        if i == 3:  # a página do quadro reconecta no meio da aula
            foto = vivo.estado_completo()
            vivo.aplicar(foto)
            gravados.append(foto)
    revisao = quadro(*gravados)
    assert folhas(revisao) == folhas(vivo)
    assert ids_por_folha(revisao) == [["t", "a", "destaque-a"], ["b"], ["il"]]
    assert folhas(revisao)[0][1] == ("a", "esquerda", {"texto": "a corrigido"})


def test_resumo_com_uma_folha_continua_curto():
    q = quadro(
        desenhar(
            {"id": "f", "tipo": "formula", "area": "inf_dir", "conteudo": {"tex": "\\Delta = b^2 - 4ac", "legenda": "discriminante"}},
            {"id": "g", "tipo": "grafico_funcao", "area": "sup_dir", "conteudo": {"expressao": "x^2 - 4"}},
            {"id": "t", "tipo": "titulo", "conteudo": {"texto": "Equação do segundo grau"}},
        ),
        {"tipo": "destacar", "id": "g"},
    )
    assert q.resumo().splitlines() == [
        "Quadro agora, em ordem de leitura:",
        "- t, titulo, no topo: Equação do segundo grau",
        "- g, grafico_funcao, em cima à direita: y = x^2 - 4",
        "- f, formula, embaixo à direita: \\Delta = b^2 - 4ac, discriminante",
        "- destaque-g, destaque: destaque em g",
    ]
    assert Quadro().resumo() == "Quadro vazio."
    longo = {"tipo": "titulo", "conteudo": {"texto": "um dois três quatro cinco seis sete oito nove dez"}}
    assert resumo_conteudo(longo) == "um dois três quatro cinco seis sete oito…"
    assert resumo_conteudo({"tipo": "figura", "conteudo": {"peca": "fracao", "partes": 4}}) == "fracao"
    assert resumo_conteudo({"tipo": "ilustracao", "conteudo": {"descricao": "plano inclinado com bloco", "formas": []}}) == "plano inclinado com bloco"


def test_resumo_traz_indice_leve_e_a_folha_em_foco():
    q = caderno_de_tres_folhas()
    linhas = q.resumo().splitlines()
    assert linhas[0] == "Caderno com 3 folhas: 1. Meiose, 6 elementos; 2. e5, 1 elemento; 3. Fases, 2 elementos."
    assert linhas[1] == "Em foco a folha 1. Desenho novo vai para a folha 3."
    assert linhas[2] == "Folha 1, em ordem de leitura:"
    assert "- e0, texto, em cima à esquerda: e0" in linhas
    assert "f, formula" not in q.resumo()
    assert linhas[-1] == "Roteiro no canto, passo atual: B."
    q.aplicar({"tipo": "limpar_quadro"})
    assert q.resumo().splitlines()[:3] == [
        "Caderno com 4 folhas: 1. Meiose, 6 elementos; 2. e5, 1 elemento; 3. Fases, 2 elementos; 4. vazia.",
        "Em foco a folha 4.",
        "Folha 4 vazia.",
    ]
