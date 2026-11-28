begin;

alter table public.aulas add column transcricao_finalizada_em timestamptz;

create function public.finalizar_transcricao(p_aula_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.aulas set transcricao_finalizada_em = now()
  where id = p_aula_id and transcricao_finalizada_em is null
    and estado in ('aguardando_aluno', 'em_andamento', 'interrompida', 'concluida');
  if not found then
    return;
  end if;

  -- Recupera apenas as falhas da lógica anterior, que tentava sem falas.
  update public.eventos
  set processado_em = null, dados = dados - 'erro' - 'ultimo_erro' - 'tentativas'
  where aula_id = p_aula_id and tipo = 'aula.concluida'
    and dados->>'ultimo_erro' = 'sem transcrição';
end;
$$;

create function public.entregar_pos_aula(p_aula_id uuid, p_artefatos jsonb)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  aluno uuid;
begin
  select aluno_id into aluno from public.aulas where id = p_aula_id;
  -- Mesma ordem de bloqueio da revogação de consentimento: aluno, depois aula.
  perform 1 from public.alunos where id = aluno for share;
  perform 1 from public.aulas
  where id = p_aula_id and estado = 'concluida' and transcricao_finalizada_em is not null
  for update;
  if not found or not public.consentimento_valido(aluno) then
    return false;
  end if;

  delete from public.aula_artefatos where aula_id = p_aula_id;
  insert into public.aula_artefatos (aula_id, tipo, conteudo)
  select p_aula_id, key, value from jsonb_each(p_artefatos);
  if not found or (select count(*) from public.aula_artefatos where aula_id = p_aula_id) <> 5 then
    raise exception using errcode = 'P0001', message = 'pos_aula_incompleto';
  end if;

  update public.aulas set estado = 'entregue' where id = p_aula_id;
  return true;
end;
$$;

revoke execute on function public.finalizar_transcricao(uuid), public.entregar_pos_aula(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.finalizar_transcricao(uuid), public.entregar_pos_aula(uuid, jsonb)
  to service_role;

commit;
