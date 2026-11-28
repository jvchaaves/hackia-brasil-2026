begin;

-- Escola e contatos fictícios. Os telefones são da faixa reservada 555-01xx.
insert into public.escolas (id, nome, cidade, idade_minima_whatsapp)
values ('10000000-0000-4000-8000-000000000001', 'Escola Horizonte', 'João Pessoa', 12)
on conflict (id) do nothing;

insert into public.turmas (id, escola_id, serie, turno) values
  ('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '2º EM', 'manhã'),
  ('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '6º EF', 'tarde')
on conflict (id) do nothing;

insert into public.alunos (id, turma_id, nome, data_nascimento, telefone_whatsapp, email) values
  ('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Ana Lima', (current_date - interval '16 years')::date, '+12025550101', 'ana@example.test'),
  ('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'Caio Souza', (current_date - interval '11 years')::date, null, 'caio@example.test')
on conflict (id) do nothing;

insert into public.responsaveis (id, nome, telefone_whatsapp, email) values
  ('40000000-0000-4000-8000-000000000001', 'Marina Lima', '+12025550102', 'marina@example.test'),
  ('40000000-0000-4000-8000-000000000002', 'Rafael Souza', '+12025550103', 'rafael@example.test')
on conflict (id) do nothing;

insert into public.responsaveis_alunos (responsavel_id, aluno_id) values
  ('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001'),
  ('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000002')
on conflict do nothing;

-- Ana está autorizada. Caio precisa do aceite do responsável.
insert into public.consentimentos (id, aluno_id, escola_id, responsavel_id, escopo) values
  ('50000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', null, array['uso', 'gravacao', 'transcricao']),
  ('50000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', null, '40000000-0000-4000-8000-000000000001', array['uso', 'gravacao', 'transcricao']),
  ('50000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', null, array['uso', 'gravacao', 'transcricao'])
on conflict (id) do nothing;

insert into public.disciplinas (id, nome) values
  ('60000000-0000-4000-8000-000000000001', 'Biologia'),
  ('60000000-0000-4000-8000-000000000002', 'Matemática'),
  ('60000000-0000-4000-8000-000000000003', 'Português')
on conflict (id) do nothing;

insert into public.professores (id, escola_id, disciplina_id, nome, email) values
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'Prof. Rita', 'rita@example.test'),
  ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 'Prof. André', 'andre@example.test'),
  ('a0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', 'Prof. Lúcia', 'lucia@example.test')
on conflict (id) do nothing;

insert into public.livros (id, escola_id, disciplina_id, titulo, editora, sumario)
select
  dados.id::uuid, '10000000-0000-4000-8000-000000000001', dados.disciplina_id::uuid,
  dados.titulo, 'Editora Horizonte (fictícia)', dados.sumario::jsonb
from (values
  ('70000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'Biologia em contexto',
   '[{"capitulo":"3","secoes":["Ciclo celular","Mitose"]},{"capitulo":"4","secoes":["Meiose","Variabilidade genética"]}]'),
  ('70000000-0000-4000-8000-000000000002', '60000000-0000-4000-8000-000000000002', 'Matemática em contexto',
   '[{"capitulo":"2","secoes":["Frações","Números decimais"]},{"capitulo":"5","secoes":["Função quadrática","Raízes e discriminante","Gráfico da parábola"]}]'),
  ('70000000-0000-4000-8000-000000000003', '60000000-0000-4000-8000-000000000003', 'Português em contexto',
   '[{"capitulo":"1","secoes":["Narrador","Inferência"]},{"capitulo":"3","secoes":["Argumentação","Coesão textual"]}]')
) as dados(id, disciplina_id, titulo, sumario)
on conflict (id) do nothing;

insert into public.cronograma_itens
  (id, turma_id, disciplina_id, livro_id, data, topico, capitulo, secao, professor, prova)
select
  ('80000000-0000-4000-8000-' || lpad(dados.n::text, 12, '0'))::uuid,
  ('20000000-0000-4000-8000-00000000000' || dados.turma)::uuid,
  ('60000000-0000-4000-8000-00000000000' || dados.disciplina)::uuid,
  ('70000000-0000-4000-8000-00000000000' || dados.disciplina)::uuid,
  (now() at time zone 'America/Sao_Paulo')::date + dados.dias,
  dados.topico, dados.capitulo, dados.secao, dados.professor, dados.prova
from (values
  (1, 1, 1, -12, 'Ciclo celular', '3', 'Ciclo celular', 'Prof. Rita', false),
  (2, 1, 1, -8, 'Mitose', '3', 'Mitose', 'Prof. Rita', false),
  (3, 1, 1, -1, 'Meiose', '4', 'Meiose', 'Prof. Rita', false),
  (4, 1, 1, 3, 'Prova de divisão celular', '4', 'Variabilidade genética', 'Prof. Rita', true),
  (5, 1, 2, -9, 'Função do 2º grau', '5', 'Função quadrática', 'Prof. André', false),
  (6, 1, 2, -2, 'Raízes e cálculo do delta', '5', 'Raízes e discriminante', 'Prof. André', false),
  (7, 1, 2, 2, 'Gráfico da parábola', '5', 'Gráfico da parábola', 'Prof. André', false),
  (8, 1, 3, -10, 'Argumentação', '3', 'Argumentação', 'Prof. Lúcia', false),
  (9, 1, 3, -3, 'Coesão textual', '3', 'Coesão textual', 'Prof. Lúcia', false),
  (10, 2, 2, -5, 'Frações', '2', 'Frações', 'Prof. André', false),
  (11, 2, 2, -2, 'Números decimais', '2', 'Números decimais', 'Prof. André', false),
  (12, 2, 3, -4, 'Narrador', '1', 'Narrador', 'Prof. Lúcia', false),
  (13, 2, 3, -1, 'Inferência', '1', 'Inferência', 'Prof. Lúcia', false)
) as dados(n, turma, disciplina, dias, topico, capitulo, secao, professor, prova)
on conflict (id) do nothing;

-- Aula fictícia espelhada em web/src/lib/demo/dados.ts, no formato D08.
do $meiose$
declare
  aula_demo constant uuid := '90000000-0000-4000-8000-000000000001';
  ana constant uuid := '30000000-0000-4000-8000-000000000001';
  biologia constant uuid := '60000000-0000-4000-8000-000000000001';
  horario_demo constant timestamptz :=
    (((now() at time zone 'America/Sao_Paulo')::date - 1) + time '15:00')
    at time zone 'America/Sao_Paulo';
  plano_demo constant jsonb := $json${
  "objetivos": [
    "Explicar por que a meiose forma 4 células com metade dos cromossomos",
    "Diferenciar meiose I de meiose II",
    "Explicar como o crossing-over gera variabilidade genética"
  ],
  "ponte_com_a_escola": {
    "texto": "Ontem a turma viu meiose com a Prof. Rita; na semana passada, mitose.",
    "quando": "2026-11-26",
    "capitulo": "Capítulo 4 · Meiose (Biologia em contexto)"
  },
  "roteiro": [
    {
      "bloco_id": "b1",
      "passo": 1,
      "titulo": "Ponte com a aula da escola",
      "explicacao": "Lembrar a aula da Prof. Rita e a mitose: a mitose copia a célula; hoje veremos a divisão que forma gametas.",
      "desenho_previsto": {
        "tipo": "titulo",
        "conteudo": "Meiose: a divisão dos gametas",
        "area": "sup_centro"
      },
      "checagem": {
        "pergunta": "O que a mitose produz no fim?",
        "resposta_esperada": "Duas células iguais à original.",
        "erros_comuns": [
          "Achar que a mitose forma gametas"
        ]
      }
    },
    {
      "bloco_id": "b2",
      "passo": 2,
      "titulo": "Sondagem",
      "explicacao": "Perguntar o que a Ana lembra sobre cromossomos homólogos.",
      "desenho_previsto": {
        "tipo": "figura",
        "conteudo": "par de cromossomos homólogos, um azul e um vermelho",
        "area": "sup_esq"
      },
      "checagem": {
        "pergunta": "O que são cromossomos homólogos?",
        "resposta_esperada": "Um par com os mesmos genes, um vindo do pai e outro da mãe.",
        "erros_comuns": [
          "Confundir homólogos com cromátides-irmãs"
        ]
      }
    },
    {
      "bloco_id": "b3",
      "passo": 3,
      "titulo": "Meiose I separa os homólogos",
      "explicacao": "Na meiose I os pares de homólogos se separam: a célula 2n vira duas células n.",
      "desenho_previsto": {
        "tipo": "diagrama",
        "conteudo": "graph LR; A[Célula 2n] --> B[Célula n]; A --> C[Célula n]",
        "area": "sup_dir"
      },
      "checagem": {
        "pergunta": "Depois da meiose I, cada célula tem quantos cromossomos em relação à original?",
        "resposta_esperada": "A metade.",
        "erros_comuns": [
          "Dizer que a redução acontece na meiose II"
        ]
      }
    },
    {
      "bloco_id": "b4",
      "passo": 3,
      "titulo": "Crossing-over",
      "explicacao": "Na prófase I os homólogos trocam pedaços: é o crossing-over, que mistura genes do pai e da mãe.",
      "desenho_previsto": {
        "tipo": "figura",
        "conteudo": "dois cromossomos cruzados trocando pedaços azul/vermelho",
        "area": "inf_esq"
      },
      "checagem": {
        "pergunta": "Por que dois irmãos não são idênticos, mesmo com os mesmos pais?",
        "resposta_esperada": "Porque o crossing-over e a separação ao acaso formam gametas diferentes.",
        "erros_comuns": [
          "Achar que o crossing-over acontece na meiose II",
          "Achar que é mutação"
        ]
      }
    },
    {
      "bloco_id": "b5",
      "passo": 5,
      "titulo": "Prática: contando cromossomos",
      "explicacao": "Célula humana 2n = 46. Resolver junto quantos cromossomos tem cada gameta e por quê.",
      "desenho_previsto": {
        "tipo": "formula",
        "conteudo": "2n = 46 \\Rightarrow n = 23",
        "area": "inf_centro"
      },
      "checagem": {
        "pergunta": "Se 2n = 8, quantas células e quantos cromossomos cada uma tem no fim da meiose?",
        "resposta_esperada": "Quatro células com 4 cromossomos cada.",
        "erros_comuns": [
          "Responder duas células",
          "Responder 8 cromossomos"
        ]
      }
    },
    {
      "bloco_id": "b6",
      "passo": 6,
      "titulo": "Fecho",
      "explicacao": "Ana resume com as próprias palavras; o tutor completa e lembra a prova de divisão celular em 3 dias.",
      "desenho_previsto": {
        "tipo": "texto",
        "conteudo": "1 célula 2n → 4 células n, todas diferentes",
        "area": "inf_dir"
      },
      "checagem": {
        "pergunta": "Em uma frase: o que a meiose faz?",
        "resposta_esperada": "Forma quatro gametas com metade dos cromossomos e geneticamente diferentes.",
        "erros_comuns": [
          "Esquecer a variabilidade"
        ]
      }
    }
  ],
  "glossario": [
    {
      "termo": "Homólogos",
      "definicao": "Par de cromossomos com os mesmos genes, um de origem paterna e outro materna."
    },
    {
      "termo": "Crossing-over",
      "definicao": "Troca de trechos entre cromossomos homólogos na prófase I."
    },
    {
      "termo": "Haploide (n)",
      "definicao": "Célula com um cromossomo de cada par."
    }
  ],
  "fontes": [
    {
      "item": "Ponte com a escola",
      "fonte": "Cronograma da turma 2º EM, aula da Prof. Rita"
    },
    {
      "item": "Capítulo 4",
      "fonte": "Sumário de Biologia em contexto"
    },
    {
      "item": "Habilidade",
      "fonte": "BNCC EM13CNT208"
    }
  ],
  "desenhos_previstos": [
    {
      "bloco_id": "b1",
      "tipo": "titulo",
      "conteudo": "Meiose: a divisão dos gametas",
      "area": "sup_centro"
    },
    {
      "bloco_id": "b2",
      "tipo": "figura",
      "conteudo": "par de cromossomos homólogos, um azul e um vermelho",
      "area": "sup_esq"
    },
    {
      "bloco_id": "b3",
      "tipo": "diagrama",
      "conteudo": "graph LR; A[Célula 2n] --> B[Célula n]; A --> C[Célula n]",
      "area": "sup_dir"
    },
    {
      "bloco_id": "b4",
      "tipo": "figura",
      "conteudo": "dois cromossomos cruzados trocando pedaços azul/vermelho",
      "area": "inf_esq"
    },
    {
      "bloco_id": "b5",
      "tipo": "formula",
      "conteudo": "2n = 46 \\Rightarrow n = 23",
      "area": "inf_centro"
    },
    {
      "bloco_id": "b6",
      "tipo": "texto",
      "conteudo": "1 célula 2n → 4 células n, todas diferentes",
      "area": "inf_dir"
    }
  ],
  "perguntas_checagem": [
    {
      "bloco_id": "b1",
      "pergunta": "O que a mitose produz no fim?",
      "resposta_esperada": "Duas células iguais à original.",
      "erros_comuns": [
        "Achar que a mitose forma gametas"
      ]
    },
    {
      "bloco_id": "b2",
      "pergunta": "O que são cromossomos homólogos?",
      "resposta_esperada": "Um par com os mesmos genes, um vindo do pai e outro da mãe.",
      "erros_comuns": [
        "Confundir homólogos com cromátides-irmãs"
      ]
    },
    {
      "bloco_id": "b3",
      "pergunta": "Depois da meiose I, cada célula tem quantos cromossomos em relação à original?",
      "resposta_esperada": "A metade.",
      "erros_comuns": [
        "Dizer que a redução acontece na meiose II"
      ]
    },
    {
      "bloco_id": "b4",
      "pergunta": "Por que dois irmãos não são idênticos, mesmo com os mesmos pais?",
      "resposta_esperada": "Porque o crossing-over e a separação ao acaso formam gametas diferentes.",
      "erros_comuns": [
        "Achar que o crossing-over acontece na meiose II",
        "Achar que é mutação"
      ]
    },
    {
      "bloco_id": "b5",
      "pergunta": "Se 2n = 8, quantas células e quantos cromossomos cada uma tem no fim da meiose?",
      "resposta_esperada": "Quatro células com 4 cromossomos cada.",
      "erros_comuns": [
        "Responder duas células",
        "Responder 8 cromossomos"
      ]
    },
    {
      "bloco_id": "b6",
      "pergunta": "Em uma frase: o que a meiose faz?",
      "resposta_esperada": "Forma quatro gametas com metade dos cromossomos e geneticamente diferentes.",
      "erros_comuns": [
        "Esquecer a variabilidade"
      ]
    }
  ],
  "duvidas_anteriores": [],
  "preferencias": [
    "pausas"
  ],
  "contexto_agente": "Você é o tutor de reforço de Ana Lima (2º EM). Aula de Biologia: Meiose. Modo socratico. Cerca de 20 minutos, por voz, com quadro.\n\n  Método: ponte → sondagem → explicação em blocos (desenhe antes de falar) → checagem com as palavras do aluno → prática → fecho.\n  Não entregue a resposta antes de o aluno tentar. Se ele errar, pergunte como chegou ali, ache o engano e volte um passo.\n  Nível ensino médio: pode abstrair e ligar com ENEM e vestibular.\n\n  Preferências do aluno (siga sempre):\n  - Pausa curta a cada bloco, avisando quanto falta.\n\n  Objetivos (o aluno deve saber explicar ao fim):\n  - Explicar por que a meiose forma 4 células com metade dos cromossomos\n  - Diferenciar meiose I de meiose II\n  - Explicar como o crossing-over gera variabilidade genética\n\n  Ponte com a escola: Ontem a turma viu meiose com a Prof. Rita (capítulo 4 de \"Biologia em contexto\").",
  "meta": {
    "minimo": false,
    "provedor": "anthropic",
    "modelo": "claude-opus-5-5"
  }
}$json$::jsonb;
  artefatos_demo constant jsonb := $json$[
  {
    "tipo": "topicos",
    "conteudo": {
      "topicos": [
        {
          "titulo": "Cromossomos homólogos",
          "descricao": "Pares com os mesmos genes, um do pai e outro da mãe.",
          "instante_ms": 31200,
          "fala": {
            "quem": "tutor",
            "texto": "Isso. Agora olha o quadro: esse par azul e vermelho são cromossomos homólogos. Você lembra de onde vem cada um?"
          }
        },
        {
          "titulo": "Meiose I reduz pela metade",
          "descricao": "Os homólogos se separam: de 46 para 23 cromossomos.",
          "instante_ms": 52300,
          "fala": {
            "quem": "tutor",
            "texto": "Exato. Na meiose um, esses pares se separam. Se a célula tinha 46, quantos cada nova célula fica?"
          }
        },
        {
          "titulo": "Crossing-over",
          "descricao": "Troca de pedaços entre homólogos na prófase I; não é mutação.",
          "instante_ms": 96000,
          "fala": {
            "quem": "tutor",
            "texto": "Agora o crossing-over: na prófase um, os homólogos trocam pedaços. Por que isso importa?"
          }
        },
        {
          "titulo": "Contagem no fim da meiose",
          "descricao": "2n = 8 gera 4 células com 4 cromossomos cada.",
          "instante_ms": 151000,
          "fala": {
            "quem": "tutor",
            "texto": "Isso! Pratica comigo: se 2n é igual a 8, quantas células e quantos cromossomos no fim da meiose?"
          }
        }
      ],
      "provedor": "anthropic",
      "modelo": "claude-opus-5-5"
    }
  },
  {
    "tipo": "resumo",
    "conteudo": {
      "titulo": "Meiose em uma página",
      "capitulo": "Capítulo 4 · Meiose (Biologia em contexto)",
      "texto": "## O que é\n  A meiose é a divisão que forma os **gametas** (óvulo e espermatozoide). Uma célula 2n vira **quatro células n**, todas diferentes.\n\n  ## Meiose I\n  - Os **cromossomos homólogos** (um do pai, outro da mãe) se separam.\n  - É aqui que o número de cromossomos cai pela metade: 46 → 23.\n  - Na prófase I acontece o **crossing-over**: os homólogos trocam pedaços.\n\n  ## Meiose II\n  - Parecida com a mitose: as cromátides-irmãs se separam.\n  - O número de cromossomos não muda.\n\n  ## Por que importa\n  O crossing-over e a separação ao acaso dos homólogos geram **variabilidade genética**. Por isso irmãos não são iguais. Crossing-over **não é mutação**: nenhum gene novo aparece.",
      "provedor": "anthropic",
      "modelo": "claude-opus-5-5"
    }
  },
  {
    "tipo": "exercicios",
    "conteudo": {
      "exercicios": [
        {
          "numero": 1,
          "tipo": "multipla_escolha",
          "enunciado": "Uma célula humana tem 46 cromossomos. Quantos cromossomos tem cada gameta?",
          "alternativas": [
            "46",
            "23",
            "92",
            "12"
          ],
          "gabarito": "23",
          "explicacao": "Os gametas são haploides (n): têm metade dos cromossomos da célula 2n.",
          "duvida_relacionada": "redução cromossômica"
        },
        {
          "numero": 2,
          "tipo": "multipla_escolha",
          "enunciado": "Em que etapa o número de cromossomos cai pela metade?",
          "alternativas": [
            "Meiose I",
            "Meiose II",
            "Interfase",
            "Mitose"
          ],
          "gabarito": "Meiose I",
          "explicacao": "Na meiose I os homólogos se separam; a meiose II separa cromátides-irmãs.",
          "duvida_relacionada": "redução cromossômica"
        },
        {
          "numero": 3,
          "tipo": "multipla_escolha",
          "enunciado": "O crossing-over é:",
          "alternativas": [
            "Uma mutação que cria genes novos",
            "A troca de trechos entre cromossomos homólogos",
            "A separação das cromátides-irmãs",
            "A duplicação do DNA"
          ],
          "gabarito": "A troca de trechos entre cromossomos homólogos",
          "explicacao": "Ele mistura genes do pai e da mãe sem criar genes novos.",
          "duvida_relacionada": "crossing-over"
        },
        {
          "numero": 4,
          "tipo": "aberta",
          "enunciado": "Explique, com suas palavras, por que dois irmãos com os mesmos pais não são geneticamente idênticos.",
          "alternativas": [],
          "gabarito": "Porque na meiose o crossing-over e a separação ao acaso dos homólogos formam gametas diferentes.",
          "explicacao": "Cada gameta recebe uma combinação diferente de genes do pai e da mãe.",
          "duvida_relacionada": "crossing-over"
        },
        {
          "numero": 5,
          "tipo": "aberta",
          "enunciado": "(ENEM, adaptada) Se uma espécie tem 2n = 8, quantas células e quantos cromossomos em cada uma resultam de uma meiose?",
          "alternativas": [],
          "gabarito": "Quatro células com 4 cromossomos cada.",
          "explicacao": "A meiose forma 4 células haploides: n = 4.",
          "duvida_relacionada": ""
        }
      ],
      "provedor": "anthropic",
      "modelo": "claude-opus-5-5"
    }
  },
  {
    "tipo": "slides",
    "conteudo": {
      "slides": [
        {
          "titulo": "Meiose",
          "html": "<h2>Meiose</h2><p>Objetivos de hoje:</p><ul><li>Por que 4 células com metade dos cromossomos</li><li>Meiose I × meiose II</li><li>Crossing-over e variabilidade</li></ul><div data-desenho=\"b1\"></div>",
          "desenhos": [
            "b1"
          ]
        },
        {
          "titulo": "Homólogos",
          "html": "<h2>Cromossomos homólogos</h2><p>Um vem do <strong>pai</strong>, o outro da <strong>mãe</strong>.</p><div data-desenho=\"b2\"></div>",
          "desenhos": [
            "b2"
          ]
        },
        {
          "titulo": "Meiose I",
          "html": "<h2>Meiose I: a redução</h2><p>Os homólogos se separam: <strong>2n → n</strong>.</p><div data-desenho=\"b3\"></div>",
          "desenhos": [
            "b3"
          ]
        },
        {
          "titulo": "Crossing-over",
          "html": "<h2>Crossing-over</h2><p>Troca de pedaços entre homólogos na prófase I. <em>Não é mutação.</em></p><div data-desenho=\"b4\"></div>",
          "desenhos": [
            "b4"
          ]
        },
        {
          "titulo": "Contando",
          "html": "<h2>Contando cromossomos</h2><div data-desenho=\"b5\"></div><p>Com 2n = 8: 4 células com 4 cromossomos.</p>",
          "desenhos": [
            "b5"
          ]
        },
        {
          "titulo": "Resumo",
          "html": "<h2>Resumo</h2><p>A meiose forma quatro gametas. Cada um tem metade dos cromossomos. Todos são diferentes.</p><div data-desenho=\"b6\"></div>",
          "desenhos": [
            "b6"
          ]
        }
      ],
      "elementos": [
        {
          "id": "b1",
          "tipo": "titulo",
          "conteudo": "Meiose: a divisão dos gametas",
          "area": "sup_centro"
        },
        {
          "id": "b2",
          "tipo": "figura",
          "conteudo": "par de cromossomos homólogos, um azul e um vermelho",
          "area": "sup_esq"
        },
        {
          "id": "b3",
          "tipo": "diagrama",
          "conteudo": "graph LR; A[Célula 2n] --> B[Célula n]; A --> C[Célula n]",
          "area": "sup_dir"
        },
        {
          "id": "b4",
          "tipo": "figura",
          "conteudo": "dois cromossomos cruzados trocando pedaços azul/vermelho",
          "area": "inf_esq"
        },
        {
          "id": "b5",
          "tipo": "formula",
          "conteudo": "2n = 46 \\Rightarrow n = 23",
          "area": "inf_centro"
        },
        {
          "id": "b6",
          "tipo": "texto",
          "conteudo": "1 célula 2n → 4 células n, todas diferentes",
          "area": "inf_dir"
        }
      ],
      "provedor": "anthropic",
      "modelo": "claude-opus-5-5"
    }
  },
  {
    "tipo": "pontos_de_atencao",
    "conteudo": {
      "pontos": [
        {
          "ponto": "Em que etapa ocorre a redução cromossômica",
          "motivo": "Disse primeiro que a célula continuava com 46 após a meiose I e errou a questão 2.",
          "sugestao_proxima_aula": "Retomar com um diagrama lado a lado de meiose I e meiose II."
        },
        {
          "ponto": "Crossing-over × mutação",
          "motivo": "Perguntou se crossing-over era mutação.",
          "sugestao_proxima_aula": "Checar com uma pergunta rápida no início da próxima aula."
        }
      ],
      "provedor": "anthropic",
      "modelo": "claude-opus-5-5"
    }
  }
]$json$::jsonb;
begin
  insert into public.aulas (id, aluno_id, disciplina_id, tema, horario, origem, criado_em)
  values (aula_demo, ana, biologia, 'Meiose', horario_demo, 'site', horario_demo - interval '2 hours')
  on conflict (id) do nothing;

  -- Só popula a aula criada nesta execução. Reaplicar o seed preserva as respostas.
  if not found then
    return;
  end if;

  -- Passa pelas transições normais sem criar uma reunião fictícia no Calendar.
  update public.aulas set estado = 'agendada', link = '/aulas/' || aula_demo where id = aula_demo;
  update public.aulas
  set estado = 'preparada', plano = jsonb_set(
    plano_demo, '{meta,gerado_em}', to_jsonb(horario_demo - interval '80 minutes')
  )
  where id = aula_demo;
  perform public.transicionar(aula_demo, 'aguardando_aluno');
  perform public.transicionar(aula_demo, 'em_andamento');

  insert into public.aula_transcricao (aula_id, quem, instante_ms, texto, criado_em)
  select aula_demo, quem, instante_ms, texto, horario_demo + instante_ms * interval '1 millisecond'
  from (values
    ('tutor', 0, 'Oi, Ana! Ontem sua turma viu meiose com a Prof. Rita, no capítulo 4. Vamos revisar juntas?'),
    ('aluno', 9500, 'Vamos. Eu entendi mais ou menos, a parte das fases me confundiu.'),
    ('tutor', 16000, 'Antes de tudo: o que a mitose produz no fim?'),
    ('aluno', 24800, 'Duas células iguais à de antes.'),
    ('tutor', 31200, 'Isso. Agora olha o quadro: esse par azul e vermelho são cromossomos homólogos. Você lembra de onde vem cada um?'),
    ('aluno', 45000, 'Um vem do pai e o outro da mãe?'),
    ('tutor', 52300, 'Exato. Na meiose um, esses pares se separam. Se a célula tinha 46, quantos cada nova célula fica?'),
    ('aluno', 66900, 'Continua 46? Ah não, espera... fica 23.'),
    ('tutor', 78400, 'Boa correção! A redução acontece na meiose um. Pausa rápida: faltam três blocos.'),
    ('tutor', 96000, 'Agora o crossing-over: na prófase um, os homólogos trocam pedaços. Por que isso importa?'),
    ('aluno', 112500, 'Não entendi por que eles trocam. É uma mutação?'),
    ('tutor', 121000, 'Não é mutação: nenhum gene novo aparece. Eles só misturam trechos do pai e da mãe. Pensa em embaralhar duas cartas de baralhos diferentes.'),
    ('aluno', 140200, 'Então é por isso que irmãos não são iguais!'),
    ('tutor', 151000, 'Isso! Pratica comigo: se 2n é igual a 8, quantas células e quantos cromossomos no fim da meiose?'),
    ('aluno', 168700, 'Quatro células com quatro cromossomos cada.'),
    ('tutor', 180300, 'Perfeito. Me resume em uma frase o que a meiose faz?'),
    ('aluno', 190000, 'Ela faz quatro gametas com metade dos cromossomos e todos diferentes.'),
    ('tutor', 201500, 'Excelente, Ana. Na quinta tem a prova de divisão celular; seu material de revisão já vai ficar no site.')
  ) as falas(quem, instante_ms, texto);

  insert into public.aula_duvidas (aula_id, topico, nota, criado_em)
  select aula_demo, topico, nota, horario_demo + interval '4 minutes'
  from (values
    ('redução cromossômica', 'Achou que a célula continuava com 46 após a meiose I; corrigiu sozinha.'),
    ('crossing-over', 'Confundiu crossing-over com mutação.')
  ) as duvidas(topico, nota);

  update public.aulas
  set progresso = jsonb_build_object(
    'bloco_id', 'b6',
    'instante_s', 202,
    'atualizado_em', horario_demo + interval '4 minutes'
  )
  where id = aula_demo;
  perform public.transicionar(aula_demo, 'concluida');

  insert into public.aula_artefatos (aula_id, tipo, conteudo, criado_em)
  select aula_demo, tipo, conteudo || jsonb_build_object(
    'gerado_em', horario_demo + interval '25 minutes'
  ), horario_demo + interval '25 minutes'
  from jsonb_to_recordset(artefatos_demo) as artefato(tipo text, conteudo jsonb);

  perform public.transicionar(aula_demo, 'entregue');
  update public.aulas set link = null where id = aula_demo;

  insert into public.exercicios_respostas (aula_id, aluno_id, questao, resposta, correta, feedback, criado_em)
  select aula_demo, ana, questao, resposta, correta, feedback, horario_demo + interval '30 minutes'
  from (values
    ('1', '23', true, 'Isso: os gametas são haploides.'),
    ('2', 'Na meiose II', false, 'A redução pela metade acontece na meiose I, quando os homólogos se separam.')
  ) as respostas(questao, resposta, correta, feedback);

  -- A aula demo já tem os materiais. Seus eventos históricos não acionam workers nem WhatsApp.
  update public.eventos
  set processado_em = now(), whatsapp_processado_em = now()
  where aula_id = aula_demo;
end;
$meiose$;

commit;
