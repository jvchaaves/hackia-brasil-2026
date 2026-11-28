begin;

create view public.whatsapp_alunos with (security_invoker = true) as
select a.id, a.nome, a.telefone_whatsapp, e.telefone_whatsapp as telefone_escola,
  a.data_nascimento + make_interval(years => e.idade_minima_whatsapp)
    > (now() at time zone 'America/Sao_Paulo')::date as pelo_responsavel
from public.alunos a
join public.turmas t on t.id = a.turma_id
join public.escolas e on e.id = t.escola_id;

create table public.whatsapp_conversas (
  telefone text primary key,
  rascunho jsonb not null default '{}',
  ultima_mensagem timestamptz not null default now()
);

create table public.whatsapp_envios (
  chave text primary key,
  telefone text not null,
  corpo text not null,
  aluno_id uuid references public.alunos on delete cascade,
  aula_id uuid references public.aulas on delete cascade,
  horario_da_aula timestamptz,
  exige_consentimento boolean not null default true,
  criado_em timestamptz not null default now(),
  reservado_ate timestamptz,
  enviado_em timestamptz
);

create index whatsapp_envios_pendentes on public.whatsapp_envios (criado_em) where enviado_em is null;
create index whatsapp_envios_contato on public.whatsapp_envios (telefone, enviado_em desc);

alter table public.eventos add column whatsapp_processado_em timestamptz;
create index eventos_whatsapp_pendentes on public.eventos (criado_em)
  where whatsapp_processado_em is null
    and tipo in ('aula.agendada', 'aula.entregue', 'aula.falhou', 'aula.ausente', 'aula.alerta_responsavel');

create function public.whatsapp_buscar_envios()
returns table (chave text, telefone text, corpo text)
language sql
set search_path = ''
as $$
  with proximos as (
    select e.chave
    from public.whatsapp_envios e
    where e.enviado_em is null and (e.reservado_ate is null or e.reservado_ate < now())
      and (not e.exige_consentimento or public.consentimento_valido(e.aluno_id))
      and (e.horario_da_aula is null
        or exists (select 1 from public.aulas a where a.id = e.aula_id
          and a.estado in ('agendada', 'preparada')
          and a.horario = e.horario_da_aula and a.horario > now()))
    order by e.criado_em
    limit 20
    for update skip locked
  )
  update public.whatsapp_envios e
  set reservado_ate = now() + interval '3 minutes'
  from proximos p where e.chave = p.chave
  returning e.chave, e.telefone, e.corpo;
$$;

alter table public.whatsapp_conversas enable row level security;
alter table public.whatsapp_envios enable row level security;
revoke all on public.whatsapp_alunos, public.whatsapp_conversas, public.whatsapp_envios from public, anon, authenticated;
grant select on public.whatsapp_alunos to service_role;
grant select, insert, update, delete on public.whatsapp_conversas, public.whatsapp_envios to service_role;
revoke execute on function public.whatsapp_buscar_envios() from public, anon, authenticated;
grant execute on function public.whatsapp_buscar_envios() to service_role;

commit;
