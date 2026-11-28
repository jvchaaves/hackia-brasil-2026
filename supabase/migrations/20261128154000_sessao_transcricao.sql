begin;

alter table public.aulas add column transcricao_sessao_id uuid;

create function public.invalidar_sessao_ao_interromper()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.transcricao_sessao_id := null;
  new.transcricao_finalizada_em := null;
  return new;
end;
$$;

create trigger aulas_invalidar_sessao_ao_interromper
before update of estado on public.aulas
for each row when (old.estado is distinct from new.estado and new.estado = 'interrompida')
execute function public.invalidar_sessao_ao_interromper();

-- Uma confirmação sem sessão de uma aula já interrompida pode ser de antes da queda.
update public.aulas a set transcricao_finalizada_em = null
where a.transcricao_finalizada_em is not null and (
  a.estado = 'interrompida' or (
    a.estado in ('em_andamento', 'concluida') and exists (
      select 1 from public.eventos e where e.aula_id = a.id and e.tipo = 'aula.interrompida'
    )
  )
);

create function public.iniciar_sessao_transcricao(p_aula_id uuid, p_sessao_id uuid)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  aluno uuid;
  aula public.aulas;
begin
  select aluno_id into aluno from public.aulas where id = p_aula_id;
  perform 1 from public.alunos where id = aluno for share;
  select * into aula from public.aulas
  where id = p_aula_id and estado in ('preparada', 'aguardando_aluno', 'em_andamento', 'interrompida')
  for update;
  if not found or not public.consentimento_valido(aluno) or p_sessao_id is null then
    return null;
  end if;

  -- A chave do evento torna a abertura idempotente mesmo se a resposta HTTP se perder.
  insert into public.eventos (id, tipo, aula_id, processado_em)
  values (p_sessao_id, 'aula.sessao_transcricao_iniciada', p_aula_id, now())
  on conflict (id) do nothing;
  if found then
    update public.aulas
    set transcricao_sessao_id = p_sessao_id, transcricao_finalizada_em = null
    where id = p_aula_id;
  elsif aula.transcricao_sessao_id is distinct from p_sessao_id then
    return null;
  end if;

  return jsonb_build_object(
    'plano', aula.plano, 'progresso', aula.progresso,
    'deslocamento_ms', (
      select coalesce(max(t.instante_ms)::bigint + 1, 0)
      from public.aula_transcricao t where t.aula_id = p_aula_id
    )
  );
end;
$$;

drop function public.finalizar_transcricao(uuid);

create function public.finalizar_transcricao(p_aula_id uuid, p_sessao_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  update public.aulas set transcricao_finalizada_em = now()
  where id = p_aula_id and transcricao_sessao_id = p_sessao_id and transcricao_finalizada_em is null
    and estado in ('preparada', 'aguardando_aluno', 'em_andamento', 'concluida');
  if not found then
    if exists (
      select 1 from public.aulas where id = p_aula_id and transcricao_sessao_id = p_sessao_id
        and transcricao_finalizada_em is not null
    ) then
      return;
    end if;
    raise exception using errcode = 'PT409', message = 'sessao_transcricao_inativa';
  end if;

  update public.eventos
  set processado_em = null, dados = dados - 'erro' - 'ultimo_erro' - 'tentativas'
  where aula_id = p_aula_id and tipo = 'aula.concluida'
    and dados->>'ultimo_erro' = 'sem transcrição';
end;
$$;

revoke execute on function public.iniciar_sessao_transcricao(uuid, uuid), public.finalizar_transcricao(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.iniciar_sessao_transcricao(uuid, uuid), public.finalizar_transcricao(uuid, uuid)
  to service_role;

commit;
