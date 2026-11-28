-- T41 · Contas de professor: o professor entra no portal (/professor/entrar) como o aluno
-- entra no site, e o registro de cronograma vai para a disciplina dele.
-- Um professor = uma escola + uma disciplina (simplificação da demo).
begin;

create table public.professores (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas,
  disciplina_id uuid not null references public.disciplinas,
  nome text not null check (btrim(nome) <> ''),
  email text not null unique,
  criado_em timestamptz not null default now()
);
create index professores_por_escola on public.professores (escola_id);

-- Mesmo regime das demais tabelas do núcleo: só o servidor (service_role) acessa.
alter table public.professores enable row level security;
revoke all privileges on table public.professores from public, anon, authenticated;
grant select, insert, update, delete on table public.professores to service_role;

-- Professores da demo, coerentes com o cronograma do seed (Prof. Rita, André e Lúcia).
-- Condicional: em `supabase db reset` as migrações rodam ANTES do seed.sql, então a
-- escola e as disciplinas ainda não existem e nada é inserido aqui; nesse caso o
-- seed.sql precisa das mesmas linhas (ver T41). No banco da demo, que já tem o seed,
-- os três entram ao aplicar esta migração.
insert into public.professores (id, escola_id, disciplina_id, nome, email)
select p.id::uuid, p.escola_id::uuid, p.disciplina_id::uuid, p.nome, p.email
from (values
  ('a0000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000001', 'Prof. Rita', 'rita@example.test'),
  ('a0000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000002', 'Prof. André', 'andre@example.test'),
  ('a0000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000001', '60000000-0000-4000-8000-000000000003', 'Prof. Lúcia', 'lucia@example.test')
) as p (id, escola_id, disciplina_id, nome, email)
where exists (select 1 from public.escolas e where e.id = p.escola_id::uuid)
  and exists (select 1 from public.disciplinas d where d.id = p.disciplina_id::uuid)
on conflict (id) do nothing;

commit;
