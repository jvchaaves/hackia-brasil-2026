"""Teste diferencial: o espelho do agente (quadro_estado.py) e o redutor do site (caderno.ts)
recebem a mesma sequência de eventos e precisam terminar com o mesmo caderno, evento a evento.
Se divergirem, o tutor "vê" um quadro diferente do que o aluno vê."""

import json
import os
import random
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from quadro_estado import Quadro  # noqa: E402

RAIZ = Path(__file__).resolve().parent
SCRIPT = RAIZ / "fixtures" / "aplicar_caderno.mjs"
AREAS = [None, None, None, "topo", "sup_esq", "sup_centro", "sup_dir", "inf_esq", "inf_centro", "inf_dir",
         "esquerda", "centro", "direita", "superior", "inferior"]
IDS = [f"e{i}" for i in range(9)]

pytestmark = pytest.mark.skipif(
    shutil.which("node") is None or not (RAIZ.parent.parent / "web" / "src" / "quadro" / "caderno.ts").exists(),
    reason="precisa de node e do web/ no repositório",
)


def elemento(r: random.Random) -> dict:
    # setas e destaques têm ids próprios e só apontam para elementos principais: destaque de seta deixa
    # órfão em cadeia (limpeza de um passe só, igual nos dois lados) e não é o que a demo faz.
    tipo = r.choice(["texto", "texto", "texto", "titulo", "figura", "ilustracao", "seta", "destaque"])
    id_ = r.choice({"seta": ["s0", "s1"], "destaque": ["d0", "d1"]}.get(tipo, IDS))
    conteudo = {
        "texto": {"texto": "t " + id_},
        "titulo": {"texto": "T " + id_},
        "figura": {"peca": "celula"},
        "ilustracao": {"descricao": "d", "formas": [{"tipo": "rotulo", "x": 10, "y": 10, "texto": "r"}]},
        "seta": {"de": r.choice(IDS), "para": r.choice(IDS)},
        "destaque": {"alvo": r.choice(IDS)},
    }[tipo]
    el = {"id": id_, "tipo": tipo, "conteudo": conteudo}
    if tipo not in ("seta", "destaque") and (a := r.choice(AREAS)):
        el["area"] = a
    return el


def evento(r: random.Random) -> dict:
    k = r.random()
    if k < 0.40:
        ev = {"tipo": "desenhar", "elementos": [elemento(r) for _ in range(r.choice([1, 1, 1, 2, 3]))]}
        if r.random() < 0.12:
            ev["pagina"] = r.randint(1, 4)
        return ev
    if k < 0.50:
        return {"tipo": "limpar_quadro"}
    if k < 0.60:
        return {"tipo": "destacar", "id": r.choice(IDS), **({"estilo": "caixa"} if r.random() < 0.5 else {})}
    if k < 0.70:
        return {"tipo": "focar_pagina", "pagina": r.randint(1, 5)}
    # "remover" fica de fora: o agente nunca o emite e o web só limpa órfãos nas folhas que têm o id
    # (divergência latente, ver relatório). O resto do vocabulário que o agente emite entra.
    if k < 0.80:
        return {"tipo": "roteiro", "passos": ["a", "b", "c"], "atual": r.randint(0, 2)}
    return {
        "tipo": "estado_completo",
        **({"pagina": r.randint(1, 4)} if r.random() < 0.85 else {}),
        "elementos": [elemento(r) for _ in range(r.randint(0, 4))],
        "roteiro": r.choice([None, {"passos": ["a", "b"], "atual": 1}]),
    }


def foto_python(q: Quadro) -> dict:
    return {
        "foco": q.foco,
        "paginas": [
            [[e["elemento"]["id"], e["elemento"]["tipo"], e["area"]] for e in sorted(f, key=lambda e: e["ordem"])]
            for f in q.paginas
        ],
        "roteiro": q.roteiro and {"passos": q.roteiro["passos"], "atual": q.roteiro["atual"]},
    }


def sequencias(n: int, tamanho: int) -> list[list[dict]]:
    saida = []
    for semente in range(n):
        r = random.Random(semente)
        saida.append([{**evento(r), "seq": i + 1} for i in range(tamanho)])
    return saida


def test_espelho_python_e_redutor_web_chegam_ao_mesmo_caderno():
    todas = sequencias(int(os.getenv("PARIDADE_SEQUENCIAS", "300")), 25)
    web = json.loads(subprocess.run(
        ["node", str(SCRIPT)], input=json.dumps(todas), capture_output=True, text=True, check=True, timeout=60,
    ).stdout)
    for semente, (sequencia, esperados) in enumerate(zip(todas, web)):
        q = Quadro()
        for i, ev in enumerate(sequencia):
            q.aplicar(json.loads(json.dumps(ev)))
            assert foto_python(q) == esperados[i], (
                f"divergiu na semente {semente}, evento {i}: {json.dumps(ev)}\n"
                f"historia: {json.dumps(sequencia[: i + 1])}\npython: {foto_python(q)}\nweb:    {esperados[i]}"
            )
