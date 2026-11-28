begin;

create table public.responsavel_acessos (
  token_hash text primary key,
  responsavel_id uuid not null references public.responsaveis on delete cascade,
  expira_em timestamptz not null,
  sessao boolean not null default false
);

alter table public.responsavel_acessos enable row level security;
revoke all on public.responsavel_acessos from public, anon, authenticated;
grant select, insert, delete on public.responsavel_acessos to service_role;

create function public.abrir_sessao_responsavel(p_convite text, p_sessao text)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  responsavel uuid;
begin
  delete from public.responsavel_acessos
  where token_hash = p_convite and not sessao and expira_em > now()
  returning responsavel_id into responsavel;
  if not found then
    return false;
  end if;

  insert into public.responsavel_acessos (token_hash, responsavel_id, expira_em, sessao)
  values (p_sessao, responsavel, now() + interval '7 days', true);
  return true;
end;
$$;

create or replace function public.validar_estado_aula()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  transicoes constant jsonb := '{
    "solicitada": ["agendada", "cancelada", "falhou"],
    "agendada": ["preparada", "cancelada", "falhou"],
    "preparada": ["aguardando_aluno", "cancelada", "falhou"],
    "aguardando_aluno": ["em_andamento", "ausente", "falhou", "cancelada"],
    "em_andamento": ["interrompida", "concluida", "falhou"],
    "interrompida": ["em_andamento", "concluida", "falhou"],
    "concluida": ["entregue"]
  }';
begin
  if tg_op = 'INSERT' then
    if new.estado <> 'solicitada' then
      raise exception using errcode = 'P0001', message = 'estado_inicial_invalido';
    end if;
  elsif new.estado <> old.estado then
    if not coalesce((transicoes -> old.estado::text) ? new.estado::text, false) then
      raise exception using errcode = 'P0001', message = 'transicao_invalida',
        detail = format('%s → %s', old.estado, new.estado);
    end if;
    if new.estado = 'preparada' and jsonb_typeof(new.plano) is distinct from 'object' then
      raise exception using errcode = 'P0001', message = 'plano_obrigatorio';
    end if;
    if new.estado = 'agendada' and new.link is null then
      raise exception using errcode = 'P0001', message = 'link_aula_obrigatorio';
    end if;
    if new.estado in ('agendada', 'aguardando_aluno', 'em_andamento')
      and not public.consentimento_valido(new.aluno_id) then
      raise exception using errcode = 'P0001', message = 'consentimento';
    end if;
    insert into public.eventos (tipo, aula_id, dados)
    values ('aula.' || new.estado, new.id, jsonb_build_object(
      'aula_id', new.id, 'aluno_id', new.aluno_id, 'disciplina_id', new.disciplina_id,
      'horario', new.horario, 'tema', new.tema, 'estado', new.estado, 'estado_anterior', old.estado
    ));
  end if;
  return new;
end;
$$;

create or replace function public.reservar_aula(
  p_id uuid, p_aluno_id uuid, p_disciplina_id uuid, p_tema text,
  p_horario timestamptz, p_modo text, p_origem text
)
returns public.aulas
language plpgsql
set search_path = ''
as $$
declare
  aula public.aulas;
begin
  if p_horario <= now() then
    raise exception using errcode = 'P0001', message = 'horario';
  end if;
  perform 1 from public.alunos where id = p_aluno_id for share;
  if not public.consentimento_valido(p_aluno_id) then
    raise exception using errcode = 'P0001', message = 'consentimento';
  end if;
  insert into public.aulas (id, aluno_id, disciplina_id, tema, horario, modo, origem)
  values (p_id, p_aluno_id, p_disciplina_id, p_tema, p_horario, p_modo, p_origem)
  returning * into aula;
  return aula;
end;
$$;

create function public.registrar_consentimento_responsavel(
  p_responsavel_id uuid, p_aluno_id uuid, p_aceito boolean
)
returns setof uuid
language plpgsql
set search_path = ''
as $$
declare
  canceladas uuid[];
begin
  perform 1 from public.alunos where id = p_aluno_id for update;
  perform 1 from public.responsaveis_alunos
  where responsavel_id = p_responsavel_id and aluno_id = p_aluno_id for key share;
  if not found then
    raise exception using errcode = 'P0002', message = 'vinculo_nao_encontrado';
  end if;

  if p_aceito then
    if not exists (
      select from public.consentimentos c
      where c.aluno_id = p_aluno_id and c.responsavel_id = p_responsavel_id
        and c.revogado_em is null and c.criado_em <= now()
        and (c.valido_ate is null or c.valido_ate > now())
        and array['uso','gravacao','transcricao'] <@ c.escopo
    ) then
      insert into public.consentimentos (aluno_id, responsavel_id, escopo)
      values (p_aluno_id, p_responsavel_id, array['uso','gravacao','transcricao']);
    end if;
    return;
  end if;

  update public.consentimentos set revogado_em = now()
  where aluno_id = p_aluno_id and responsavel_id = p_responsavel_id and revogado_em is null
    and criado_em <= now() and (valido_ate is null or valido_ate > now());
  if not found then
    return;
  end if;

  delete from public.whatsapp_envios
  where aluno_id = p_aluno_id and responsavel_id = p_responsavel_id
    and enviado_em is null and exige_consentimento;

  if public.consentimento_valido(p_aluno_id) then
    return;
  end if;

  with cancelamento as (
    update public.aulas set estado = 'cancelada', link = null
    where aluno_id = p_aluno_id and horario > now()
      and estado in ('solicitada', 'agendada', 'preparada', 'aguardando_aluno')
    returning id
  )
  select coalesce(array_agg(id), '{}'::uuid[]) into canceladas from cancelamento;

  update public.eventos set dados = dados || '{"origem_cancelamento":"revogacao_responsavel"}'::jsonb
  where aula_id = any(canceladas) and tipo = 'aula.cancelada';

  delete from public.aula_transcricao t using public.aulas a where t.aula_id = a.id and a.aluno_id = p_aluno_id;
  delete from public.aula_artefatos t using public.aulas a where t.aula_id = a.id and a.aluno_id = p_aluno_id;
  delete from public.aula_duvidas t using public.aulas a where t.aula_id = a.id and a.aluno_id = p_aluno_id;
  delete from public.quadro_eventos t using public.aulas a where t.aula_id = a.id and a.aluno_id = p_aluno_id;
  delete from public.exercicios_respostas where aluno_id = p_aluno_id;
  update public.aulas set plano = null, progresso = null
  where aluno_id = p_aluno_id and (plano is not null or progresso is not null);
  delete from public.whatsapp_envios where aluno_id = p_aluno_id and enviado_em is null and exige_consentimento;

  return query select unnest(canceladas);
end;
$$;

-- Serializa a gravação de materiais com a revogação para evitar que uma
-- transcrição ou entrega atrasada recrie dados depois da limpeza.
create function public.verificar_consentimento_material()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  aluno uuid;
begin
  select a.aluno_id into aluno from public.aulas a where a.id = new.aula_id;
  perform 1 from public.alunos where id = aluno for share;
  if not public.consentimento_valido(aluno) then
    raise exception using errcode = 'P0001', message = 'consentimento';
  end if;
  return new;
end;
$$;

do $$
declare
  tabela text;
begin
  foreach tabela in array array[
    'aula_transcricao', 'aula_artefatos', 'aula_duvidas', 'quadro_eventos', 'exercicios_respostas'
  ] loop
    execute format(
      'create trigger material_exige_consentimento before insert or update on public.%I
       for each row execute function public.verificar_consentimento_material()', tabela
    );
  end loop;
end;
$$;

create function public.verificar_consentimento_plano()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.plano is not null and new.plano is distinct from old.plano)
    or (new.progresso is not null and new.progresso is distinct from old.progresso) then
    perform 1 from public.alunos where id = new.aluno_id for share;
    if not public.consentimento_valido(new.aluno_id) then
      raise exception using errcode = 'P0001', message = 'consentimento';
    end if;
  end if;
  return new;
end;
$$;

create trigger plano_exige_consentimento before update of plano, progresso on public.aulas
for each row execute function public.verificar_consentimento_plano();

create view public.responsaveis_convites_pendentes with (security_invoker = true) as
select v.responsavel_id, v.aluno_id, r.telefone_whatsapp, a.nome as aluno_nome
from public.responsaveis_alunos v
join public.responsaveis r on r.id = v.responsavel_id
join public.alunos a on a.id = v.aluno_id
join public.turmas t on t.id = a.turma_id
where a.data_nascimento + interval '18 years' > (now() at time zone 'America/Sao_Paulo')::date
  and array['uso','gravacao','transcricao'] <@ array(
    select unnest(c.escopo) from public.consentimentos c
    where c.aluno_id = a.id and c.escola_id = t.escola_id and c.revogado_em is null
      and c.criado_em <= now() and (c.valido_ate is null or c.valido_ate > now())
  )
  and not exists (
    select from public.consentimentos c where c.aluno_id = a.id and c.responsavel_id = r.id
  );

revoke all on public.responsaveis_convites_pendentes from public, anon, authenticated;
grant select on public.responsaveis_convites_pendentes to service_role;

create function public.consentimento_do_responsavel(p_responsavel_id uuid, p_aluno_id uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select exists (
    select from public.consentimentos c
    where c.aluno_id = p_aluno_id and c.responsavel_id = p_responsavel_id
      and c.revogado_em is null and c.criado_em <= now()
      and (c.valido_ate is null or c.valido_ate > now())
      and array['uso','gravacao','transcricao'] <@ c.escopo
  );
$$;

alter table public.whatsapp_envios
  add column responsavel_id uuid references public.responsaveis on delete cascade,
  add column expira_em timestamptz;

create or replace function public.whatsapp_buscar_envios()
returns table (chave text, telefone text, corpo text)
language sql
set search_path = ''
as $$
  with proximos as (
    select e.chave
    from public.whatsapp_envios e
    where e.enviado_em is null and (e.reservado_ate is null or e.reservado_ate < now())
      and (not e.exige_consentimento or public.consentimento_valido(e.aluno_id))
      and (e.expira_em is null or e.expira_em > now())
      and (e.responsavel_id is null or exists (
        select from public.responsaveis_alunos v
        join public.responsaveis r on r.id = v.responsavel_id
        where v.responsavel_id = e.responsavel_id and v.aluno_id = e.aluno_id
          and r.telefone_whatsapp = e.telefone
          and (not e.exige_consentimento or public.consentimento_do_responsavel(v.responsavel_id, v.aluno_id))
      ))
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

revoke execute on function public.abrir_sessao_responsavel(text, text),
  public.registrar_consentimento_responsavel(uuid, uuid, boolean),
  public.consentimento_do_responsavel(uuid, uuid),
  public.verificar_consentimento_material(), public.verificar_consentimento_plano() from public, anon, authenticated;
grant execute on function public.abrir_sessao_responsavel(text, text),
  public.registrar_consentimento_responsavel(uuid, uuid, boolean),
  public.consentimento_do_responsavel(uuid, uuid),
  public.verificar_consentimento_material(), public.verificar_consentimento_plano() to service_role;

commit;
