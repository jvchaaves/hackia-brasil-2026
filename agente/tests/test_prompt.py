import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import preferencias  # noqa: E402
import tutor_prompt  # noqa: E402

# D15 (web/src/quadro/tipos.ts)
AREAS = {"topo", "sup_esq", "sup_centro", "sup_dir", "inf_esq", "inf_centro", "inf_dir",
         "esquerda", "centro", "direita", "superior", "inferior"}
TIPOS = {"titulo", "texto", "formula", "grafico_funcao", "diagrama", "figura", "seta", "destaque"}
CHAVES_CONTEUDO = {
    "titulo": {"texto"},
    "texto": {"itens", "texto"},
    "formula": {"tex", "legenda"},
    "grafico_funcao": {"expressao", "x", "y", "pontos", "rotulo"},
    "diagrama": {"forma", "nos", "ligacoes"},
    "figura": {"peca", "rotulos", "legenda", "partes", "pintadas"},
    "seta": {"de", "para", "rotulo"},
    "destaque": {"alvo", "estilo"},
}
FERRAMENTAS = ["desenhar", "limpar_quadro", "destacar", "ilustrar", "ver_quadro", "mostrar_roteiro", "registrar_checagem",
               "salvar_progresso", "mudar_modo", "novo_tema", "alertar_responsavel", "encerrar_aula"]
PLANOS = ["meiose", "equacao-2-grau"]


def _aluno(**extra):
    base = {"nome": "Ana", "serie": "1º ano do ensino médio", "preferencias": [], "voz": "feminina", "modo": "guiado"}
    return {**base, **extra}


@pytest.mark.parametrize("nome", PLANOS)
def test_planos_carregam_e_desenhos_validos(nome):
    plano = preferencias.carregar_plano(nome)
    assert plano["tema"] and plano["objetivos"]
    blocos = plano["roteiro"]
    assert 4 <= len(blocos) <= 6
    assert [b["passo"] for b in blocos] == sorted(b["passo"] for b in blocos)
    assert {1, 2, 3, 5, 6} <= {b["passo"] for b in blocos}
    for b in blocos:
        d = b["desenho_previsto"]
        assert d["tipo"] in TIPOS, b["bloco_id"]
        assert d["area"] in AREAS, b["bloco_id"]
        assert isinstance(d["conteudo"], dict) and set(d["conteudo"]) <= CHAVES_CONTEUDO[d["tipo"]], b["bloco_id"]
        c = b["checagem"]
        assert c["pergunta"] and c["resposta_esperada"] and c["erros_comuns"]
        assert len(c["dicas"]) == 3
    assert any(set(b.get("pratica", {})) == {"resolvido", "guiado", "sozinho"} for b in blocos)
    assert all(p in preferencias.PREFERENCIAS for p in plano["preferencias"])


def test_carregar_plano_padrao_nao_depende_do_diretorio(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    assert preferencias.carregar_plano()["tema"] == "Meiose"


def test_instrucoes_tem_aluno_tema_ferramentas_e_cvv():
    t = tutor_prompt.montar_instrucoes(preferencias.carregar_plano(), _aluno())
    assert "Ana" in t and "Meiose" in t
    for f in FERRAMENTAS:
        assert f in t, f
    assert "CVV" in t and "188" in t
    assert "capítulo 4" in t
    assert 1200 <= len(t.split()) <= 2200, len(t.split())


def test_ferramentas_do_prompt_existem_no_agente():
    from ferramentas import Tutor

    nomes = {f.info.name for f in Tutor(instructions="x").tools}
    assert set(FERRAMENTAS) <= nomes


def test_plano_e_mapa_nao_roteiro():
    t = tutor_prompt.montar_instrucoes(preferencias.carregar_plano(), _aluno())
    assert "não com uma aula pronta" in t and "não ordem fixa" in t and "o que ele precisa hoje" in t
    assert "NESTA ORDEM" not in t and "Siga o roteiro do plano" not in t
    assert "Erros comuns" not in t
    assert "Desenho sugerido" in t and "Checagem sugerida" in t
    assert "Um elemento por vez" in t and "nunca o quadro inteiro" in t


def test_aluno_aponta_para_o_quadro():
    t = tutor_prompt.montar_instrucoes(preferencias.carregar_plano(), _aluno())
    assert "ver_quadro" in t and "destacar nele" in t and "esse aqui?" in t
    assert "nada se apaga" in t and "mesmo id" in t


def test_outro_tema_na_mesma_chamada():
    t = tutor_prompt.montar_instrucoes(preferencias.carregar_plano(), _aluno())
    assert "marcar outra aula" not in t
    assert "mesmo de outra matéria" in t and "novo_tema" in t and "resuma em uma frase" in t
    novo = tutor_prompt.montar_instrucoes({"tema": "frações", "disciplina": "Matemática", "sem_material": True}, _aluno())
    assert "Sem material da escola" in novo and "não invente capítulo nem página" in novo
    assert "Ponte com a escola" not in novo and "frações" in novo


def test_saudacao_sem_ordem_fixa():
    s = tutor_prompt.saudacao(preferencias.carregar_plano(), _aluno(preferencias=["avisar_mudancas"]))
    assert "praticar e resumir" not in s and "pelo que ele precisar" in s


def test_cvv_188_e_aviso_de_gravacao():
    t = tutor_prompt.montar_instrucoes({"tema": "frações"}, _aluno())
    assert "CVV" in t and "188" in t and "alertar_responsavel" in t
    s = tutor_prompt.saudacao(preferencias.carregar_plano(), _aluno())
    assert "gravada e transcrita" in s and "Ana" in s and "capítulo 4" in s


@pytest.mark.parametrize("pref", preferencias.PREFERENCIAS)
def test_cada_preferencia_muda_o_prompt(pref):
    plano = preferencias.carregar_plano()
    sem = tutor_prompt.montar_instrucoes(plano, _aluno())
    com = tutor_prompt.montar_instrucoes(plano, _aluno(preferencias=[pref]))
    marca = tutor_prompt.INSTRUCOES_PREFERENCIA[pref]
    assert marca in com
    assert marca not in sem
    assert "PREFERÊNCIAS DE APRENDIZAGEM" not in sem
    for outra in preferencias.PREFERENCIAS:
        if outra != pref:
            assert tutor_prompt.INSTRUCOES_PREFERENCIA[outra] not in com


def test_preferencias_do_plano_quando_aluno_nao_traz():
    plano = {**preferencias.carregar_plano(), "preferencias": ["mais_tempo"]}
    t = tutor_prompt.montar_instrucoes(plano, {"nome": "Ana"})
    assert tutor_prompt.INSTRUCOES_PREFERENCIA["mais_tempo"] in t
    t = tutor_prompt.montar_instrucoes(plano, _aluno(preferencias=[]))
    assert tutor_prompt.INSTRUCOES_PREFERENCIA["mais_tempo"] not in t


def test_roteiro_visivel_entra_na_saudacao():
    plano = preferencias.carregar_plano()
    assert "mostrar_roteiro" not in tutor_prompt.saudacao(plano, _aluno())
    assert "mostrar_roteiro" in tutor_prompt.saudacao(plano, _aluno(preferencias=["roteiro_visivel"]))


def test_saudacao_retomada_usa_a_ordem_dos_blocos_do_plano():
    plano = {"roteiro": [{"bloco_id": "b2"}, {"bloco_id": "b7"}, {"bloco_id": "b3"}]}
    retomada = tutor_prompt.saudacao(plano, _aluno(), {"bloco_id": "b2"})
    assert "último bloco concluído foi [b2]" in retomada
    assert "siga com o bloco [b7]" in retomada
    assert "Cumprimente" not in retomada


def test_saudacao_retomada_atualiza_roteiro_visivel():
    plano = {"roteiro": [{"bloco_id": "b2", "titulo": "Revisão"}, {"bloco_id": "b7", "titulo": "Prática"}]}
    retomada = tutor_prompt.saudacao(plano, _aluno(preferencias=["roteiro_visivel"]), {"bloco_id": "b2"})
    assert 'mostrar_roteiro com passos ["Revisão", "Prática"] e atual 1' in retomada


def test_saudacao_retomada_depois_do_ultimo_bloco_encaminha_para_o_fecho():
    plano = {"roteiro": [{"bloco_id": "b2"}]}
    retomada = tutor_prompt.saudacao(plano, _aluno(), {"bloco_id": "b2"})
    assert "siga para o encerramento" in retomada
    assert "Cumprimente" not in retomada


def test_saudacao_com_bloco_desconhecido_preserva_a_abertura_padrao():
    plano = {"roteiro": [{"bloco_id": "b2"}]}
    assert tutor_prompt.saudacao(plano, _aluno(), {"bloco_id": "outro"}) == tutor_prompt.saudacao(plano, _aluno())


def test_plano_minimo_nao_quebra():
    plano = {"tema": "frações", "objetivos": ["..."]}
    aluno = _aluno(serie="6º ano do ensino fundamental")
    t = tutor_prompt.montar_instrucoes(plano, aluno)
    assert "frações" in t and "Plano mínimo" in t and "ensino fundamental" in t
    assert tutor_prompt.saudacao(plano, aluno)
    assert tutor_prompt.montar_instrucoes({}, {})
    assert tutor_prompt.saudacao({}, {})


def test_conteudo_em_texto_do_preparador_e_contexto_agente():
    plano = {
        "tema": "frações",
        "contexto_agente": "Nota do preparador XYZ.",
        "roteiro": [{"bloco_id": "b1", "passo": 3, "desenho_previsto": {"tipo": "figura", "conteudo": "pizza em 4", "area": "sup_esq"}}],
    }
    t = tutor_prompt.montar_instrucoes(plano, _aluno())
    assert "pizza em 4" in t and "crie os três degraus" in t
    assert "Nota do preparador XYZ." in tutor_prompt.montar_instrucoes({"tema": "frações", "contexto_agente": "Nota do preparador XYZ."}, _aluno())


def test_serie_e_modo():
    plano = preferencias.carregar_plano("equacao-2-grau")
    t = tutor_prompt.montar_instrucoes(plano, _aluno())
    assert "NÍVEL: ensino fundamental" in t
    assert "MODO ATUAL: socrático" in tutor_prompt.montar_instrucoes(plano, _aluno(modo="socratico"))


def test_eagerness():
    assert preferencias.eagerness(["mais_tempo"]) == "low"
    assert preferencias.eagerness(["pausas", "mais_tempo"]) == "low"
    assert preferencias.eagerness(["pausas"]) == "high"
    assert preferencias.eagerness([]) == "high"


def test_aluno_padrao_e_variaveis(monkeypatch):
    monkeypatch.delenv("TUTOR_PREFERENCIAS", raising=False)
    monkeypatch.delenv("TUTOR_ALUNO", raising=False)
    monkeypatch.delenv("TUTOR_MODO", raising=False)
    monkeypatch.delenv("TUTOR_VOZ", raising=False)
    a = preferencias.aluno_padrao()
    assert a == {"nome": "Ana", "serie": "1º ano do ensino médio", "preferencias": [], "voz": "feminina", "modo": "guiado"}
    monkeypatch.setenv("TUTOR_PREFERENCIAS", "mais_tempo, um_passo_por_vez,inventada")
    monkeypatch.setenv("TUTOR_ALUNO", "Caio")
    a = preferencias.aluno_padrao()
    assert a["nome"] == "Caio" and a["preferencias"] == ["mais_tempo", "um_passo_por_vez"]


def test_conjuntos_prontos():
    assert len(preferencias.PREFERENCIAS) == 8
    assert set(preferencias.CONJUNTOS) == {"foco", "previsivel", "leitura"}
    assert preferencias.normalizar("Previsível") == ["roteiro_visivel", "avisar_mudancas", "linguagem_literal", "menos_estimulo"]
    assert preferencias.normalizar({"pausas": True, "mais_tempo": False}) == ["pausas"]
