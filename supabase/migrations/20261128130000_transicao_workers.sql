begin;

-- Os workers entregam o plano na mesma atualização usada para mudar o estado.
drop function public.transicionar(uuid, public.estado_aula);

create function public.transicionar(
  aula_id uuid,
  novo public.estado_aula,
  anterior public.estado_aula default null,
  novo_plano jsonb default null
)
returns public.aulas
language plpgsql
set search_path = ''
as $$
declare
  aula public.aulas;
begin
  update public.aulas
  set estado = novo, plano = coalesce(novo_plano, plano)
  where id = aula_id and (anterior is null or estado = anterior)
  returning * into aula;

  if not found and anterior is null then
    raise exception using errcode = 'P0002', message = 'aula_nao_encontrada';
  end if;
  return aula;
end;
$$;

revoke execute on function public.transicionar(uuid, public.estado_aula, public.estado_aula, jsonb)
  from public, anon, authenticated;
grant execute on function public.transicionar(uuid, public.estado_aula, public.estado_aula, jsonb)
  to service_role;

commit;
