begin;

create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;
set local search_path = public, extensions;

create table public.escolas (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  cidade text not null,
  telefone_whatsapp text,
  idade_minima_whatsapp smallint not null default 12 check (idade_minima_whatsapp between 12 and 18),
  personalizacao jsonb not null default '{}'
);

create table public.turmas (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas,
  serie text not null,
  turno text not null
);

create table public.alunos (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas,
  nome text not null,
  data_nascimento date not null,
  telefone_whatsapp text unique,
  email text not null unique,
  preferencias jsonb not null default '[]'
);

create table public.responsaveis (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  telefone_whatsapp text not null unique,
  email text not null unique
);

create table public.responsaveis_alunos (
  responsavel_id uuid not null references public.responsaveis,
  aluno_id uuid not null references public.alunos,
  primary key (responsavel_id, aluno_id)
);
create index responsaveis_alunos_por_aluno on public.responsaveis_alunos (aluno_id);

create table public.consentimentos (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos,
  responsavel_id uuid,
  escola_id uuid references public.escolas,
  escopo text[] not null,
  criado_em timestamptz not null default now(),
  valido_ate timestamptz,
  revogado_em timestamptz,
  foreign key (responsavel_id, aluno_id) references public.responsaveis_alunos (responsavel_id, aluno_id),
  check (num_nonnulls(responsavel_id, escola_id) = 1),
  check (cardinality(escopo) > 0 and escopo <@ array['uso', 'gravacao', 'transcricao']),
  check (valido_ate is null or valido_ate > criado_em),
  check (revogado_em is null or revogado_em >= criado_em)
);
create index consentimentos_ativos_por_aluno on public.consentimentos (aluno_id) where revogado_em is null;

create function public.consentimento_valido(aluno_id uuid)
returns boolean
language sql stable
set search_path = ''
as $$
  select coalesce((
    select
      array['uso', 'gravacao', 'transcricao'] <@ coalesce(array_agg(e.escopo) filter (where c.escola_id = t.escola_id), '{}')
      and (
        a.data_nascimento + interval '18 years' <= (now() at time zone 'America/Sao_Paulo')::date
        or array['uso', 'gravacao', 'transcricao'] <@ coalesce(array_agg(e.escopo) filter (where c.responsavel_id is not null), '{}')
      )
    from public.alunos a
    join public.turmas t on t.id = a.turma_id
    left join public.consentimentos c on c.aluno_id = a.id
      and c.revogado_em is null and c.criado_em <= now() and (c.valido_ate is null or c.valido_ate > now())
    left join lateral unnest(c.escopo) as e(escopo) on true
    where a.id = $1
    group by a.id, t.escola_id
  ), false)
$$;

create table public.disciplinas (
  id uuid primary key default gen_random_uuid(),
  nome text not null unique
);

create table public.livros (
  id uuid primary key default gen_random_uuid(),
  escola_id uuid not null references public.escolas,
  disciplina_id uuid not null references public.disciplinas,
  titulo text not null,
  editora text not null,
  sumario jsonb not null default '[]',
  unique (escola_id, disciplina_id, titulo)
);

create table public.cronograma_itens (
  id uuid primary key default gen_random_uuid(),
  turma_id uuid not null references public.turmas,
  disciplina_id uuid not null references public.disciplinas,
  livro_id uuid references public.livros,
  data date not null,
  topico text not null,
  capitulo text,
  secao text,
  professor text,
  prova boolean not null default false
);
create index cronograma_por_turma_data on public.cronograma_itens (turma_id, data);

create type public.estado_aula as enum (
  'solicitada', 'agendada', 'preparada', 'aguardando_aluno', 'em_andamento',
  'interrompida', 'concluida', 'entregue', 'cancelada', 'ausente', 'falhou'
);

create table public.aulas (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos,
  disciplina_id uuid not null references public.disciplinas,
  tema text not null check (btrim(tema) <> ''),
  horario timestamptz not null,
  estado public.estado_aula not null default 'solicitada',
  modo text not null default 'socratico' check (modo in ('socratico', 'explicativo')),
  sala text not null default 'meet' check (sala in ('meet', 'propria')),
  link text,
  calendar_event_id text unique,
  recall_bot_id text unique,
  livekit_room text,
  plano jsonb,
  progresso jsonb,
  origem text not null check (origem in ('site', 'whatsapp', 'tutor')),
  criado_em timestamptz not null default now(),
  unique (id, aluno_id),
  constraint aulas_horario_sem_sobreposicao exclude using gist (
    aluno_id with =,
    tsrange(horario at time zone 'UTC', (horario at time zone 'UTC') + interval '30 minutes', '[)') with &&
  ) where (estado not in ('cancelada', 'ausente', 'falhou'))
);
create index aulas_por_aluno_horario on public.aulas (aluno_id, horario);

create table public.exercicios_respostas (
  id uuid primary key default gen_random_uuid(),
  aula_id uuid not null,
  aluno_id uuid not null,
  questao text not null,
  resposta text not null,
  correta boolean,
  feedback text,
  criado_em timestamptz not null default now(),
  foreign key (aula_id, aluno_id) references public.aulas (id, aluno_id) on delete cascade
);
create index exercicios_respostas_por_aula on public.exercicios_respostas (aula_id);

create table public.aula_transcricao (
  id uuid primary key default gen_random_uuid(),
  aula_id uuid not null references public.aulas on delete cascade,
  quem text not null check (quem in ('aluno', 'tutor')),
  texto text not null,
  instante_ms integer not null check (instante_ms >= 0),
  criado_em timestamptz not null default now()
);
create index aula_transcricao_por_aula_instante on public.aula_transcricao (aula_id, instante_ms);

create table public.aula_artefatos (
  id uuid primary key default gen_random_uuid(),
  aula_id uuid not null references public.aulas on delete cascade,
  tipo text not null check (tipo in ('topicos', 'resumo', 'exercicios', 'slides', 'pontos_de_atencao')),
  conteudo jsonb not null,
  criado_em timestamptz not null default now(),
  unique (aula_id, tipo)
);

create table public.aula_duvidas (
  id uuid primary key default gen_random_uuid(),
  aula_id uuid not null references public.aulas on delete cascade,
  topico text not null,
  nota text not null,
  criado_em timestamptz not null default now()
);
create index aula_duvidas_por_aula on public.aula_duvidas (aula_id);

create table public.quadro_eventos (
  aula_id uuid not null references public.aulas on delete cascade,
  seq integer not null check (seq >= 0),
  payload jsonb not null,
  criado_em timestamptz not null default now(),
  primary key (aula_id, seq)
);

create table public.redacoes (
  id uuid primary key default gen_random_uuid(),
  aluno_id uuid not null references public.alunos,
  tema text not null,
  texto text not null,
  correcao jsonb,
  criado_em timestamptz not null default now()
);
create index redacoes_por_aluno on public.redacoes (aluno_id, criado_em);

create table public.eventos (
  id uuid primary key default gen_random_uuid(),
  tipo text not null,
  aula_id uuid references public.aulas on delete cascade,
  dados jsonb not null default '{}',
  criado_em timestamptz not null default now(),
  processado_em timestamptz
);
create index eventos_pendentes_por_tipo on public.eventos (tipo, criado_em) where processado_em is null;

create function public.validar_estado_aula()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  transicoes constant jsonb := '{
    "solicitada": ["agendada", "cancelada", "falhou"],
    "agendada": ["preparada", "cancelada", "falhou"],
    "preparada": ["aguardando_aluno", "cancelada", "falhou"],
    "aguardando_aluno": ["em_andamento", "ausente", "falhou"],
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

create trigger aulas_validar_estado
before insert or update of estado on public.aulas
for each row execute function public.validar_estado_aula();

create function public.transicionar(aula_id uuid, novo public.estado_aula)
returns public.aulas
language plpgsql
set search_path = ''
as $$
declare
  aula public.aulas;
begin
  update public.aulas set estado = novo where id = aula_id returning * into aula;
  if not found then
    raise exception using errcode = 'P0002', message = 'aula_nao_encontrada';
  end if;
  return aula;
end;
$$;

create function public.reservar_aula(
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
  if not public.consentimento_valido(p_aluno_id) then
    raise exception using errcode = 'P0001', message = 'consentimento';
  end if;
  insert into public.aulas (id, aluno_id, disciplina_id, tema, horario, modo, origem)
  values (p_id, p_aluno_id, p_disciplina_id, p_tema, p_horario, p_modo, p_origem)
  returning * into aula;
  return aula;
end;
$$;

-- O acesso dos canais passa pelos servidores. Sem políticas, RLS fecha a API pública.
do $$
declare
  tabela text;
begin
  foreach tabela in array array[
    'escolas', 'turmas', 'alunos', 'responsaveis', 'responsaveis_alunos', 'consentimentos',
    'disciplinas', 'livros', 'cronograma_itens', 'aulas', 'exercicios_respostas',
    'aula_transcricao', 'aula_artefatos', 'aula_duvidas', 'quadro_eventos', 'redacoes', 'eventos'
  ] loop
    execute format('alter table public.%I enable row level security', tabela);
    execute format('revoke all privileges on table public.%I from public, anon, authenticated', tabela);
    execute format('grant select, insert, update, delete on table public.%I to service_role', tabela);
  end loop;
end;
$$;

revoke execute on function public.consentimento_valido(uuid),
  public.validar_estado_aula(), public.transicionar(uuid, public.estado_aula),
  public.reservar_aula(uuid, uuid, uuid, text, timestamptz, text, text)
  from public, anon, authenticated;
grant execute on function public.consentimento_valido(uuid),
  public.validar_estado_aula(), public.transicionar(uuid, public.estado_aula),
  public.reservar_aula(uuid, uuid, uuid, text, timestamptz, text, text)
  to service_role;

commit;
