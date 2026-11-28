begin;

alter table public.aulas add column remarcacao_de timestamptz;

create function public.solicitar_remarcacao(p_aula_id uuid, p_aluno_id uuid, p_horario timestamptz)
returns public.aulas
language plpgsql
set search_path = ''
as $$
declare
  aula public.aulas;
begin
  select * into aula from public.aulas where id = p_aula_id and aluno_id = p_aluno_id for update;
  if not found or aula.estado not in ('agendada', 'preparada') then
    raise exception using errcode = 'P0001', message = 'aula_indisponivel';
  end if;
  if p_horario <= now() or aula.horario <= now() then
    raise exception using errcode = 'P0001', message = 'horario';
  end if;
  if not public.consentimento_valido(p_aluno_id) then
    raise exception using errcode = 'P0001', message = 'consentimento';
  end if;
  if aula.horario = p_horario then
    return aula;
  end if;
  if aula.remarcacao_de is not null then
    raise exception using errcode = 'P0001', message = 'remarcacao_pendente';
  end if;

  update public.aulas set horario = p_horario, remarcacao_de = aula.horario
  where id = p_aula_id returning * into aula;
  return aula;
end;
$$;

create function public.confirmar_remarcacao(p_aula_id uuid, p_aluno_id uuid, p_horario timestamptz)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  aula public.aulas;
begin
  select * into aula from public.aulas where id = p_aula_id and aluno_id = p_aluno_id for update;
  if not found or aula.horario <> p_horario or aula.estado not in ('agendada', 'preparada') then
    return false;
  end if;
  if aula.remarcacao_de is null then
    return true;
  end if;

  update public.aulas set remarcacao_de = null where id = p_aula_id;
  insert into public.eventos (tipo, aula_id, dados)
  values ('aula.remarcada', aula.id, jsonb_build_object(
    'aula_id', aula.id, 'aluno_id', aula.aluno_id, 'disciplina_id', aula.disciplina_id,
    'horario', aula.horario, 'horario_anterior', aula.remarcacao_de, 'tema', aula.tema,
    'estado', aula.estado, 'recall_bot_id', aula.recall_bot_id
  ));
  return true;
end;
$$;

revoke execute on function public.solicitar_remarcacao(uuid, uuid, timestamptz),
  public.confirmar_remarcacao(uuid, uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.solicitar_remarcacao(uuid, uuid, timestamptz),
  public.confirmar_remarcacao(uuid, uuid, timestamptz) to service_role;

commit;
