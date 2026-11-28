# Núcleo e agendamento

No Supabase da demo, aplique as migrações em ordem e depois o seed. Com uma URL de conexão do banco da demo:

```sh
for migracao in supabase/migrations/*.sql; do psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migracao" || exit; done
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/seed.sql
```

Use esses comandos em um banco vazio. Se o banco já tiver a migração aplicada, use o histórico de migrações para aplicar apenas as pendentes. O seed pode ser repetido.

O login de demonstração usa Ana e Caio. Ana tem consentimento da escola e do responsável. Caio tem apenas o da escola, então seu agendamento retorna `consentimento`. Os contatos do seed são fictícios. Use um endereço de teste controlado pelo time antes de verificar a entrega de um convite.

No ambiente do servidor Next.js, confirme `SUPABASE_URL` e `SUPABASE_SERVICE_ROLE_KEY` e configure:

- `GOOGLE_CALENDAR_CLIENT_ID` e `GOOGLE_CALENDAR_CLIENT_SECRET` do cliente OAuth com a Calendar API habilitada.
- `GOOGLE_CALENDAR_REFRESH_TOKEN` da conta do tutor, com acesso offline e escopo `https://www.googleapis.com/auth/calendar.events`.
- `GOOGLE_CALENDAR_ID`, opcional, quando as aulas estiverem fora do calendário `primary` da conta do tutor.

O site chama `POST /api/agendar`, que usa `agendar()`. O link do Meet fica salvo na aula e o convite é disparado pelo Calendar. Entradas do formulário sem offset usam o fuso de João Pessoa. As operações `cancelar()` e `remarcar()` recebem o ID da aula e o ID do aluno dono.

A remarcação publica `aula.remarcada` após atualizar o Calendar. Se a API do Google falhar, repetir o mesmo horário retoma a operação pendente. O orquestrador do Recall pode usar esse evento para recriar o bot (D11).
