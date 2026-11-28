import pytest

import svg_seguro as S


def test_svg_texto_vira_arvore_so_com_a_lista_permitida():
    a = S.de_texto('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="9"><g onclick="x"><circle cx="5" cy="5" r="3" fill="url(#a)" style="a"/>'
                   '<rect x="1" y="1" width="2" height="2" fill="url(https://mal)"/><foreignObject/></g><text x="1" y="2">núcleo</text></svg>')
    assert a == ["svg", {"viewBox": "0 0 400 300"}, ["g", {}, ["circle", {"cx": "5", "cy": "5", "r": "3", "fill": "url(#a)"}],
                 ["rect", {"x": "1", "y": "1", "width": "2", "height": "2"}]], ["text", {"x": "1", "y": "2"}, "núcleo"]]


@pytest.mark.parametrize("ruim", [
    '<!DOCTYPE svg [<!ENTITY x "y">]><svg>&x;</svg>', "<svg><path", "<g/>", "", "x" * 30_000,
])
def test_svg_perigoso_ou_quebrado_e_recusado(ruim):
    with pytest.raises(S.SvgInvalido):
        S.de_texto(ruim)


def test_arvore_recusa_elemento_fora_da_lista_e_profundidade():
    with pytest.raises(S.SvgInvalido):
        S.arvore(["svg", {}, ["script", {}]])
    fundo = ["g", {}]
    for _ in range(20):
        fundo = ["g", {}, fundo]
    with pytest.raises(S.SvgInvalido):
        S.arvore(["svg", {}, fundo])


def test_corte_parcial_mostra_so_os_filhos_completos():
    import desenhista
    assert desenhista.corte_parcial('LEGENDA: x\n<svg viewBox="0 0 400 300"><defs><linearGradient id="a"><stop offset="0"/></linearGradient></defs><circle r="3"/><path d="M0') == (
        '<svg viewBox="0 0 400 300"><defs><linearGradient id="a"><stop offset="0"/></linearGradient></defs><circle r="3"/></svg>')
    assert desenhista.corte_parcial("<svg><g><circle/>") is None
    assert desenhista.legenda("LEGENDA: Zigoto humano\n<svg>") == "Zigoto humano"
    assert S.de_texto(desenhista.corte_parcial('<svg viewBox="0 0 400 300"><circle r="3"/><text x="1"')) == ["svg", {"viewBox": "0 0 400 300"}, ["circle", {"r": "3"}]]
