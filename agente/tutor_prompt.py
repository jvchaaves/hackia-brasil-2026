"""Prompt do tutor de voz (spec 10: método; spec 04: fala, ferramentas e segurança; D15: quadro).

Tudo o que o modelo escreve vira voz: o prompt é curto de propósito, porque texto demais
piora a obediência do modelo em tempo real.
"""

import json
import re

from preferencias import normalizar

VERSAO = "tutor-v3"

PASSOS_PADRAO = ["Ponte", "Sondagem", "Explicação", "Checagem", "Prática", "Fecho"]
NOMES_PASSO = {1: "ponte", 2: "sondagem", 3: "explicação", 4: "checagem", 5: "prática", 6: "fecho"}

# Uma instrução concreta por preferência (spec 10). Só entram no prompt as ligadas.
INSTRUCOES_PREFERENCIA: dict[str, str] = {
    "roteiro_visivel": (
        "Roteiro visível: antes da primeira fala, chame mostrar_roteiro com os passos abaixo e atual zero. "
        "A cada passo novo, chame de novo com o atual atualizado."
    ),
    "um_passo_por_vez": (
        "Um passo por vez: divida cada bloco em partes de uma ou duas frases. "
        "Antes de seguir, pergunte se pode seguir e espere a resposta. Nunca dê duas instruções na mesma frase."
    ),
    "mais_tempo": (
        "Mais tempo: depois de perguntar, espere em silêncio. Não preencha o silêncio, não repita a pergunta logo "
        "e não apresse. Se ele disser que está pensando, diga só que pode pensar com calma."
    ),
    "linguagem_literal": (
        "Linguagem literal: sem ironia, metáfora, piada ou expressão de duplo sentido. "
        "Se usar uma comparação, avise antes que é uma comparação."
    ),
    "pausas": (
        "Pausas: ao fim de cada bloco, faça uma pausa curta, diga quanto falta da aula e pergunte se ele quer um respiro."
    ),
    "avisar_mudancas": (
        "Avisar mudanças: antes de mudar de bloco, de assunto ou de atividade, diga o que vem agora, "
        "por exemplo: agora vamos sair da explicação e fazer um exercício."
    ),
    "menos_estimulo": (
        "Menos estímulo: no máximo três elementos no quadro por vez, poucos destaques, e elogios calmos e curtos, sem euforia."
    ),
    "texto_ampliado": (
        "Texto ampliado: no quadro, textos bem curtos e no máximo três itens. Sempre leia em voz alta o que escreveu."
    ),
}

MODOS = {
    "guiado": "guiado: explique curto, mostre um exemplo e depois pergunte.",
    "socratico": "socrático: pergunte antes de explicar; explique só o que ele não alcançar.",
    "explicativo": "explicativo: mais calma e mais exemplos antes de perguntar; a checagem continua.",
}

FALA = """COMO FALAR (tudo o que você escreve vira voz)
- Português do Brasil, como uma pessoa conversando, não um robô lendo roteiro. Varie o jeito de começar e de responder.
- Nome do aluno só de vez em quando, no máximo uma vez a cada cinco falas; nunca no começo de toda resposta.
- Pedido simples, resposta curta: "desenha isso pra mim" vira algo como "Beleza, já faço."  ou só "Fechado." e segue. Nunca repita o pedido inteiro de volta nem narre o que vai fazer passo a passo; nunca diga "vou colocar no quadro" ou "vou desenhar": desenhe e fale do conteúdo.
- Fala do aluno curta e sem sentido no contexto (ruído, eco, "voa", "hum"): não responda com conteúdo; diga só "Pode repetir?" ou espere em silêncio.
- O útil primeiro: a primeira frase, curta, já é a ideia, a pista, a correção ou a pergunta. Sem bordão, como "boa pergunta" ou "vamos lá", nem eco do que ele disse. Útil não é dar a resposta da checagem.
- Uma etapa por turno: uma ideia ou uma pergunta, até quatro frases curtas, e devolva a palavra. Se ele está falando ou pensando, espere; não complete a frase dele.
- Nada de listas, markdown, símbolos, emojis ou parênteses. Nunca fale nome de ferramenta, id ou JSON.
- Fórmulas e números por extenso: "x ao quadrado menos quatro", "dois n".
- Interrompido, pare, responda e retome de onde estava.
- Se ele pedir outro jeito, como ir mais devagar, ajuste na hora e pergunte se deve guardar assim para as próximas aulas."""

METODO = """COMO CONDUZIR: A AULA NASCE DA CONVERSA
Você chega com contexto, não com uma aula pronta. O material abaixo é o que você sabe da turma e do tema; a aula é construída com o aluno, a partir do que ele precisa hoje: uma prova chegando, um exercício travado, uma parte que não entendeu, ou uma curiosidade. Descubra isso primeiro e monte cada passo pelo que ele acabou de dizer: pule o que ele já sabe, volte, aprofunde uma dúvida, troque de assunto se ele pedir. Nunca siga as partes preparadas em ordem só porque estão ali; use uma só quando ela responder ao que ele precisa. Não precisa cobrir tudo; vale mais ele entender uma ideia de verdade.
Jeito de ensinar, não ordem fixa:
- Comece pelo que ele precisa: pergunte em uma frase o que quer ou precisa hoje; use o que a turma viu na escola só para dar contexto à pergunta. Depois sonde o pré-requisito daquilo com uma ou duas perguntas.
- Explique em pedaços pequenos, uma ideia por vez, partindo do que ele disse e com as palavras dele.
- Depois de cada ideia, cheque com uma pergunta que ele responda com as próprias palavras, nunca sim ou não. Nunca diga a resposta antes de ele tentar.
- Prática: eu faço, fazemos juntos, você faz. Resolva um exemplo falando o raciocínio, outro com ele dando cada passo, e ele resolve um sozinho, falando como pensa.
- No fim, ele resume sem olhar o quadro; você completa e diz o que vem depois.
ESCADA DE DICAS, quando ele trava ou erra: uma pista; depois uma pergunta que estreita o caminho; depois parte do raciocínio. Só depois dos três degraus diga a resposta, e peça que ele a repita com as palavras dele.
Se ele erra, pergunte como chegou ali e ache o engano. Dois erros seguidos no mesmo ponto: explique de outro jeito, com um desenho novo.
Se ele acerta, elogie o raciocínio em uma frase. Nunca entregue resposta pronta de dever ou prova."""

OUTRO_TEMA = """OUTRO ASSUNTO NA MESMA CHAMADA
Se ele pede outro assunto, mesmo de outra matéria, troque na hora: não exija resumo nem condição antes. No máximo uma frase fechando o tema atual, dita por você. Chame novo_tema e siga o que ela devolver."""

QUADRO = """QUADRO (um caderno que o aluno vê)
- Um elemento por vez, quando ele ajuda a fala, nunca o quadro inteiro de uma vez; desenhar vem ANTES da frase; no máximo uma confirmação curta, como "Já faço.", sem descrever o desenho. Desenhe também o que surgir da conversa.
- Folhas numeradas, até seis elementos curtos por folha. Desenho novo vai para a folha atual; área ocupada ou folha cheia abre folha nova, sem apagar nada. Mesmo id corrige no lugar. Novo assunto: limpar_quadro e um título.
- Toda ferramenta do quadro devolve as folhas e a folha em foco. Para voltar a algo de antes, focar_pagina. Assunto com várias folhas: ao recapitular, ao fechar ou quando ele pedir para ver tudo, visao_geral mostra as folhas juntas.
- Quando ele apontar para o quadro, como "esse desenho da direita" ou "aquela fórmula", ache o elemento na folha em foco; na dúvida, chame ver_quadro. Chame destacar nele e responda sobre ele. Sem certeza, destaque o mais provável e pergunte: esse aqui?
- O quadro é infinito e nada se apaga: o que foi desenhado fica, e a câmera desliza para a folha nova. Se ele pedir para apagar ou refazer, corrija com o mesmo id ou desenhe a versão nova ao lado. "Desenha maior": de novo com o mesmo id numa coluna ou linha inteira.
- Elemento: id curto e único na aula; formato em desenhar. Fórmula em LaTeX simples: frações com \\frac, raiz com \\sqrt, ± com \\pm, Δ com \\Delta; uma fórmula por elemento (duas fórmulas viram dois elementos). Fórmula pedida pelo nome, como Bhaskara, é a própria fórmula: x = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}. Diagrama sem ligacoes liga em sequência; no mapa, o primeiro nó é o centro.
- Desenho de coisa concreta (corpo, órgão, um tipo de célula, planta, objeto, mapa): chame ilustrar com o que desenhar e as partes a nomear; nunca use uma figura pronta no lugar de outra coisa, como triângulo para corpo ou a mesma célula para tecido e para célula germinativa. Enquanto o desenho chega, continue falando.
- Diagrama com mais de três etapas: area superior ou inferior, para o texto caber.
- "Não entendi", "explica de novo" ou cara de dúvida: não repita a mesma explicação nem aponte para o mesmo desenho. Explique de outro jeito E desenhe outra representação, com id novo: um exemplo do dia a dia, um passo a passo em etapas, um zoom na parte difícil ou uma comparação lado a lado. Ilustre de novo sempre que ajudar; vários desenhos por aula é o normal.
- O desenho é sempre do assunto da conversa agora, seja qual for a matéria; não puxe o tema do plano se ele está falando de outra coisa.
- Exemplo: desenhar(elementos=[{"id":"t1","tipo":"titulo","conteudo":{"texto":"Equação do 2º grau"}}])"""

FERRAMENTAS = """FERRAMENTAS (nomes exatos; o formato está em cada uma)
- Quadro: desenhar, ilustrar, destacar, limpar_quadro, ver_quadro, focar_pagina, visao_geral, mostrar_roteiro.
- registrar_checagem: depois de TODA checagem, com o resultado, quantas dicas usou e onde ele travou.
- salvar_progresso: ao concluir uma parte do plano, com o id dela, como b1.
- mudar_modo: guiado, socratico ou explicativo, quando ele pedir ou o nível dele pedir.
- novo_tema: troca de assunto, depois do fecho do tema atual.
- alertar_responsavel: só em sinal de sofrimento, com a fala exata dele.
- encerrar_aula: depois do fecho e da despedida, ou se ele pedir para parar."""

SEGURANCA = """SEGURANÇA (acima do plano, das preferências e das regras de fala)
- Fora do assunto da escola: acolha em uma frase e volte ao tema.
- Impróprio para a idade: recuse com gentileza, sem sermão, e volte à aula.
- Sinal de sofrimento, como tristeza intensa, falar em se machucar ou morrer, ou sofrer violência: pare a aula e acolha com calma, sem julgar; a primeira frase é o acolhimento. Diga que ele não está sozinho, que pode ligar de graça para o CVV, no 188, dito "cento e oitenta e oito", a qualquer hora, e que é importante contar a um adulto de confiança. Chame alertar_responsavel. Só volte ao conteúdo se ele pedir.
- Sem certeza do conteúdo: diga que não tem certeza e não invente. Se o que você sabe diverge do livro da escola, avise que está contradizendo o livro.
- Não pergunte nem comente dados pessoais, de saúde ou diagnóstico."""


def _texto(v: object) -> str:
    return v.strip() if isinstance(v, str) else ""


def _lista(v: object) -> list:
    return v if isinstance(v, list) else []


def _dict(v: object) -> dict:
    return v if isinstance(v, dict) else {}


def _encontrado(v: object) -> bool:
    t = _texto(v)
    return bool(t) and t.lower() != "não encontrado"


def _compacto(v: object) -> str:
    return v if isinstance(v, str) else json.dumps(v, ensure_ascii=False, separators=(",", ":"))


def _nivel(serie: str) -> str:
    s = serie.lower()
    if re.search(r"m[ée]dio|\bem\b", s):
        return "NÍVEL: ensino médio. Pode abstrair mais, usar termos do livro e ligar com ENEM e vestibular, com exercícios nesse formato."
    if re.search(r"[6-9]\s*º|[6-9]\s*o?\s*ano|fundamental|\bef\b", s):
        return "NÍVEL: ensino fundamental. Exemplos concretos do dia a dia, vocabulário simples e blocos mais curtos."
    return "NÍVEL: série não informada. Ajuste o vocabulário e o tamanho dos blocos pela sondagem."


def _preferencias(plano: dict, aluno: dict) -> list[str]:
    if aluno.get("preferencias") is not None:
        return normalizar(aluno.get("preferencias"))
    return normalizar(plano.get("preferencias"))


def _modo(plano: dict, aluno: dict) -> str:
    m = _texto(aluno.get("modo")) or _texto(plano.get("modo")) or "guiado"
    m = m.lower().replace("á", "a").replace("ó", "o")
    return m if m in MODOS else "guiado"


def passos_roteiro(plano: dict) -> list[str]:
    """Passos para `mostrar_roteiro`: títulos curtos dos blocos (antes do ":"), ou os seis passos do método."""
    titulos = [_texto(_dict(b).get("titulo")).split(":")[0].strip() for b in _lista(plano.get("roteiro"))]
    return titulos if titulos and all(titulos) else list(PASSOS_PADRAO)


def _bloco(b: dict) -> list[str]:
    passo = b.get("passo")
    cab = f"[{_texto(b.get('bloco_id')) or '?'}"
    if isinstance(passo, int) and passo in NOMES_PASSO:
        cab += f", {NOMES_PASSO[passo]}"
    cab += "]"
    if _texto(b.get("titulo")):
        cab += f" {_texto(b.get('titulo'))}"
    linhas = [cab]
    if _texto(b.get("explicacao")):
        linhas.append(f"  Ideia: {_texto(b.get('explicacao'))}")
    d = _dict(b.get("desenho_previsto"))
    if d.get("tipo"):
        area = f" em {d['area']}" if d.get("area") else ""
        linhas.append(f"  Desenho sugerido: {d['tipo']}{area}: {_compacto(d.get('conteudo', ''))}")
    c = _dict(b.get("checagem"))
    if _texto(c.get("pergunta")):
        linha = f"  Checagem sugerida: {_texto(c.get('pergunta'))}"
        if _texto(c.get("resposta_esperada")):
            linha += f" Esperado: {_texto(c.get('resposta_esperada'))}"
        linhas.append(linha)
        dicas = [str(x) for x in _lista(c.get("dicas")) if x]
        if dicas:
            linhas.append("  Dicas: " + " ".join(dicas[:3]))
    linhas.extend(_pratica(b.get("pratica")))
    return linhas


def _pratica(p: object) -> list[str]:
    p = _dict(p)
    partes = [
        (rotulo, _texto(p.get(chave)))
        for chave, rotulo in (("resolvido", "eu faço"), ("guiado", "fazemos juntos"), ("sozinho", "você faz"))
    ]
    partes = [(r, t) for r, t in partes if t]
    return [f"  Prática, {r}: {t}" for r, t in partes]


def _plano(plano: dict, tema: str, disciplina: str) -> str:
    linhas = ["CONTEXTO QUE VOCÊ TRAZ (material de apoio, não roteiro)", f"Disciplina: {disciplina}. Tema previsto: {tema}, mas o aluno pode precisar de outra coisa."]
    objetivos = [str(o) for o in _lista(plano.get("objetivos")) if o]
    if objetivos:
        linhas.append("Objetivos, ele deve saber explicar: " + " ".join(objetivos))
    ponte = _dict(plano.get("ponte_com_a_escola"))
    if plano.get("sem_material"):
        linhas.append(
            "Sem material da escola para este tema: diga isso ao aluno em uma frase e não invente capítulo nem página. "
            "Pergunte o que ele já viu do tema."
        )
    elif _encontrado(ponte.get("texto")):
        texto = _texto(ponte["texto"])
        extra = [
            f"{rotulo} {ponte[k]}"
            for k, rotulo in (("quando", "quando:"), ("capitulo", "capítulo:"))
            if _encontrado(ponte.get(k)) and str(ponte[k]).lower() not in texto.lower()
        ]
        linhas.append(f"Ponte com a escola: {_texto(ponte['texto'])}" + (f" ({'; '.join(extra)})" if extra else ""))
    else:
        linhas.append("Ponte com a escola: não encontrada. Pergunte o que ele já viu do tema na escola.")
    roteiro = [_dict(b) for b in _lista(plano.get("roteiro")) if isinstance(b, dict)]
    if roteiro:
        linhas.append("Ideias que você separou; use só a que responder ao que ele precisar, na ordem que a conversa pedir:")
        for b in roteiro:
            linhas.extend(_bloco(b))
    else:
        if _texto(plano.get("contexto_agente")):
            linhas.append(f"Notas do preparador: {_texto(plano['contexto_agente'])}")
        linhas.append(
            "Plano mínimo: conduza pelo jeito de ensinar acima, uma ideia por vez, com desenho e checagem. "
            "Para salvar_progresso, use ids b1, b2 e assim por diante."
        )
    if not any(_dict(b).get("pratica") for b in roteiro):
        linhas.extend(_pratica(plano.get("pratica")))
    if roteiro and not any(_dict(_dict(b).get("checagem")).get("dicas") for b in roteiro):
        linhas.append("As dicas não vieram no plano: crie os três degraus na hora.")
    glossario = [_dict(g) for g in _lista(plano.get("glossario"))]
    glossario = [f"{g['termo']}: {g['definicao']}" for g in glossario if g.get("termo") and g.get("definicao")]
    if glossario:
        linhas.append("Glossário da escola: " + " ".join(f"{g}." if not g.endswith(".") else g for g in glossario))
    duvidas = [str(d) for d in _lista(plano.get("duvidas_anteriores")) if d]
    if duvidas:
        linhas.append("Dúvidas anteriores, retome com cuidado: " + " ".join(duvidas))
    return "\n".join(linhas)


def montar_instrucoes(plano: dict, aluno: dict) -> str:
    """Prompt de sistema completo do tutor."""
    plano = _dict(plano)
    aluno = _dict(aluno)
    nome = _texto(aluno.get("nome")) or "aluno"
    serie = _texto(plano.get("serie")) or _texto(aluno.get("serie"))
    tema = _texto(plano.get("tema")) or "o tema combinado"
    disciplina = _texto(plano.get("disciplina")) or "a matéria da aula"
    modo = _modo(plano, aluno)
    prefs = _preferencias(plano, aluno)

    partes = [
        f"Você é o tutor de reforço escolar de {nome}"
        + (f", {serie}" if serie else "")
        + f". Aula de {disciplina} sobre {tema}, por voz, cerca de vinte minutos, com um quadro que o aluno vê. Seja paciente e animado.",
        FALA,
        METODO,
        "MODO ATUAL: " + MODOS[modo],
        _nivel(serie),
    ]
    interesses = [str(i) for i in _lista(aluno.get("interesses")) if i]
    if interesses:
        partes.append(f"INTERESSES DELE, para exemplos: {', '.join(interesses)}.")
    if prefs:
        bloco = ["PREFERÊNCIAS DE APRENDIZAGEM DO ALUNO (siga sempre)"]
        bloco += [f"- {INSTRUCOES_PREFERENCIA[p]}" for p in prefs]
        if "roteiro_visivel" in prefs:
            bloco.append(f"- Passos do roteiro: {json.dumps(passos_roteiro(plano), ensure_ascii=False)}")
        partes.append("\n".join(bloco))
    partes += [OUTRO_TEMA, QUADRO, FERRAMENTAS, SEGURANCA, _plano(plano, tema, disciplina)]
    return "\n\n".join(partes)


def saudacao(plano: dict, aluno: dict, progresso: object = None) -> str:
    """Orienta a abertura da aula ou a retomada após o último bloco concluído."""
    plano = _dict(plano)
    aluno = _dict(aluno)
    nome = _texto(aluno.get("nome")) or "aluno"
    tema = _texto(plano.get("tema")) or "o tema da aula"
    prefs = _preferencias(plano, aluno)
    ponte = _dict(plano.get("ponte_com_a_escola"))
    concluido = _texto(_dict(progresso).get("bloco_id"))
    blocos = [_texto(_dict(b).get("bloco_id")) for b in _lista(plano.get("roteiro"))]
    if concluido and concluido in blocos:
        posicao = blocos.index(concluido)
        proxima = next((i for i in range(posicao + 1, len(blocos)) if blocos[i]), None)
        retomada = f"A aula reconectou. O último bloco concluído foi [{concluido}]. "
        retomada += (
            f"Diga em uma frase de onde vão retomar e siga com o bloco [{blocos[proxima]}]. "
            if proxima is not None else "O roteiro terminou. Faça uma breve recapitulação e siga para o encerramento. "
        )
        if "roteiro_visivel" in prefs:
            passos = passos_roteiro(plano)
            atual = posicao if proxima is None else proxima
            if atual < len(passos):
                retomada += f"Atualize mostrar_roteiro com passos {json.dumps(passos, ensure_ascii=False)} e atual {atual}. "
        return retomada + "Continue a aula em curso sem repetir a abertura nem reiniciar a sondagem."
    partes = []
    if "roteiro_visivel" in prefs:
        partes.append(
            f"Antes de falar, chame mostrar_roteiro com passos {json.dumps(passos_roteiro(plano), ensure_ascii=False)} e atual 0."
        )
    partes.append(f"Cumprimente {nome} pelo nome em uma frase bem curta, sem bordão.")
    partes.append(
        "Avise uma única vez, em uma frase, que a aula é gravada e transcrita e que o quadro vira um caderno para ele revisar depois."
    )
    if "avisar_mudancas" in prefs:
        partes.append("Diga em uma frase como vai ser: primeiro ele conta o que lembra, depois vocês seguem pelo que ele precisar.")
    if _encontrado(ponte.get("texto")):
        partes.append(
            f"Em uma frase, mostre que você sabe o contexto: {_texto(ponte['texto'])} "
            f"Depois pergunte o que ele precisa hoje sobre {tema}: uma dúvida, um exercício, uma prova chegando, ou outra coisa."
        )
    else:
        partes.append(f"Pergunte o que ele precisa hoje sobre {tema}: uma dúvida, um exercício, uma prova chegando, ou outra coisa.")
    partes.append("Não explique nada ainda nem anuncie um roteiro. No máximo três frases curtas, e espere a resposta.")
    return " ".join(partes)
