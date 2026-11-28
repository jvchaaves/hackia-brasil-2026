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

commit;
