import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from quadro_estado import MAX_ELEMENTOS, Quadro, resumo_conteudo  # noqa: E402


def texto(id_, area=None):
    return {"id": id_, "tipo": "texto", "conteudo": {"texto": id_}, **({"area": area} if area else {})}


def desenhar(*elementos):
    return {"tipo": "desenhar", "elementos": list(elementos)}


def quadro(*eventos):
    q = Quadro()
    for ev in eventos:
        q.aplicar(ev)
    return q


def test_titulo_no_topo_e_texto_preenche_a_grade_em_ordem():
    q = quadro(desenhar({"id": "t", "tipo": "titulo", "conteudo": {"texto": "Meiose"}}, texto("a"), texto("b")))
    assert [e["area"] for e in q.elementos] == ["topo", "sup_esq", "sup_centro"]


def test_area_ocupada_o_novo_substitui_o_antigo():
    q = quadro(desenhar(texto("a", "esquerda")), desenhar(texto("b", "inf_esq")))
    assert q.ids() == ["b"]


def test_mesmo_id_substitui():
    q = quadro(desenhar(texto("a", "sup_esq"), texto("b")), desenhar(texto("a", "inf_dir")))
    assert q.ids() == ["b", "a"] and q.elementos[1]["area"] == "inf_dir"


def test_nunca_passa_de_6_e_o_titulo_fica():
    q = quadro(desenhar({"id": "t", "tipo": "titulo", "conteudo": {"texto": "x"}}))
    for i in range(10):
        q.aplicar(desenhar(texto(f"e{i}")))
    assert len([e for e in q.elementos if e["area"]]) <= MAX_ELEMENTOS
    assert "t" in q.ids() and "e9" in q.ids()


def test_limite_de_6_some_o_mais_antigo_mesmo_com_area_livre():
    q = quadro(desenhar({"id": "t", "tipo": "titulo", "conteudo": {"texto": "x"}}, *[texto(f"e{i}") for i in range(6)]))
    assert q.ids() == ["t", "e1", "e2", "e3", "e4", "e5"]


def test_seta_e_destaque_somem_com_o_alvo():
    q = quadro(desenhar(texto("a"), texto("b"), {"id": "s", "tipo": "seta", "conteudo": {"de": "a", "para": "b"}}))
    q.aplicar({"tipo": "destacar", "id": "b"})
    assert len(q.elementos) == 4 and "destaque-b" in q.ids()
    q.aplicar({"tipo": "remover", "ids": ["b"]})
    assert q.ids() == ["a"]


def test_destaque_de_alvo_inexistente_nao_entra():
    assert quadro({"tipo": "destacar", "id": "x"}).ids() == []


def test_limpar_mantem_roteiro_e_estado_completo_reinicia():
    q = quadro(desenhar(texto("a")), {"tipo": "roteiro", "passos": ["A", "B"], "atual": 1}, {"tipo": "limpar_quadro"})
    assert q.ids() == [] and q.roteiro == {"passos": ["A", "B"], "atual": 1}
    q.aplicar({"tipo": "estado_completo", "elementos": [texto("z")]})
    assert q.ids() == ["z"] and q.roteiro is None
    q.aplicar(desenhar(texto("y")))
    assert q.ids() == ["z", "y"]


def test_estado_completo_reproduz_o_mesmo_quadro():
    q = quadro(
        desenhar({"id": "t", "tipo": "titulo", "conteudo": {"texto": "x"}}, *[texto(f"e{i}") for i in range(8)]),
        {"tipo": "destacar", "id": "e7", "estilo": "circulo"},
        {"tipo": "roteiro", "passos": ["A"], "atual": 0},
    )
    copia = quadro(q.estado_completo())

    def foto(qd):
        return [(e["elemento"]["id"], e["elemento"]["conteudo"], e["area"]) for e in qd.elementos]

    assert foto(copia) == foto(q) and len(foto(q)) == 7
    assert copia.resumo() == q.resumo()
    assert copia.roteiro == q.roteiro


def test_resumo_posicoes_e_conteudos():
    q = quadro(
        desenhar(
            {"id": "f", "tipo": "formula", "area": "inf_dir", "conteudo": {"tex": "\\Delta = b^2 - 4ac", "legenda": "discriminante"}},
            {"id": "g", "tipo": "grafico_funcao", "area": "direita", "conteudo": {"expressao": "x^2 - 4"}},
            {"id": "t", "tipo": "titulo", "conteudo": {"texto": "Equação do segundo grau"}},
        ),
        {"tipo": "destacar", "id": "g"},
    )
    assert q.resumo().splitlines() == [
        "Quadro agora, em ordem de leitura:",
        "- t, titulo, no topo: Equação do segundo grau",
        "- g, grafico_funcao, coluna da direita: y = x^2 - 4",
        "- destaque-g, destaque: destaque em g",
    ]
    longo = {"tipo": "titulo", "conteudo": {"texto": "um dois três quatro cinco seis sete oito nove dez"}}
    assert resumo_conteudo(longo) == "um dois três quatro cinco seis sete oito…"
    assert resumo_conteudo({"tipo": "figura", "conteudo": {"peca": "fracao", "partes": 4}}) == "fracao"
