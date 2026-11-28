# Ensaio do pós-aula no Google Meet

Use uma aula de teste com consentimento vigente, tema fictício e um anfitrião que possa admitir o tutor. Marque a aula em [sapio-edu.vercel.app](https://sapio-edu.vercel.app) e aguarde o estado `preparada`. Abra a página da aula no Sapio e copie o UUID de `/aulas/<id>`. Guarde o link do Meet dessa mesma aula.

No painel do Recall, confira se o endpoint de eventos aponta para `https://sapio-edu.vercel.app/api/chamada/webhook/recall`. Confirme que `RECALL_WEBHOOK_SECRET` na Vercel corresponde ao segredo de assinatura do endpoint. Confira também `URL_PUBLICA=https://sapio-edu.vercel.app` na Vercel, que define as páginas de câmera e quadro do bot, e no Railway, que dispara o pós-aula.

## Iniciar o tutor

1. Abra o Meet como anfitrião.
2. Se a aula já tem bot agendado pelo preparador, aguarde a entrada no horário. Se ainda estiver sem bot, peça à pessoa que tem a `CHAMADA_CHAVE` do deploy para executar o comando abaixo em Bash ou Git Bash. O comando usa o link do Meet já salvo na aula. A chave é digitada no terminal com a entrada oculta.

```bash
(
  AULA_ID='<UUID da aula de teste>'
  read -r -s -p 'CHAMADA_CHAVE: ' CHAMADA_CHAVE
  printf '\n' >&2
  if [[ -z "$CHAMADA_CHAVE" ]]; then
    printf '%s\n' 'Informe a chave antes de iniciar o ensaio.' >&2
    exit 1
  fi
  printf 'x-chamada-chave: %s\n' "$CHAMADA_CHAVE" |
    curl -sS --max-time 30 --fail-with-body -w '\nHTTP %{http_code}\n' \
      --header @- --header 'Content-Type: application/json' \
      --data "{\"aula_id\":\"$AULA_ID\"}" \
      'https://sapio-edu.vercel.app/api/chamada/entrar'
)
```

3. Se fez o disparo manual, confira o HTTP `201` e um `bot_id` do Recall. Um ID começando com `sim_` indica presença simulada. Se a rota devolver `409 bot_existente`, use o bot informado. Em caso de timeout, confira o Recall e o vínculo da aula antes de repetir.
4. Admita o tutor no Meet. Diga uma frase fictícia sobre o assunto e espere uma resposta em voz. Repita por alguns turnos. Encerre a reunião para todos.

## Conferir a entrega

Passe o UUID da aula para quem tem acesso ao Supabase. A verificação usa o estágio da aula, os tipos dos eventos e a contagem dos registros.

1. Confirme que o Recall registrou `bot.call_ended` ou `bot.done` e que a aula tem um único evento `aula.concluida`.
2. Confirme que o agente gravou falas e que `transcricao_finalizada_em` foi preenchido na sessão atual da transcrição. A conclusão do Recall e a confirmação do agente podem chegar em qualquer ordem.
3. Confira o estado `entregue`, um único evento `aula.entregue` e cinco tipos de artefato. São `topicos`, `resumo`, `exercicios`, `slides` e `pontos_de_atencao`.
4. Abra a aula como aluno. Confira os materiais no portal e, com o responsável vinculado e consentimento vigente, confirme tópicos, resumo e transcrição.

No editor SQL do Supabase, substitua o UUID no fim da consulta pelo da aula de teste. A consulta mostra os estados e as contagens sem ler o conteúdo da transcrição nem dos materiais.

```sql
select a.estado,
       coalesce(left(a.recall_bot_id, 4) <> 'sim_', false) as tem_bot_recall,
       a.transcricao_sessao_id is not null as tem_sessao,
       a.transcricao_finalizada_em is not null as transcricao_finalizada,
       (select count(*) from public.aula_transcricao t where t.aula_id = a.id) as falas,
       (select array_agg(m.tipo order by m.tipo)
          from public.aula_artefatos m where m.aula_id = a.id) as materiais,
       (select count(*) from public.eventos e
          where e.aula_id = a.id and e.tipo = 'aula.concluida') as conclusoes,
       (select count(*) from public.eventos e
          where e.aula_id = a.id and e.tipo = 'aula.entregue') as entregas
from public.aulas a
where a.id = '<UUID da aula de teste>'::uuid;
```

Para o teste do Meet, confirme `tem_bot_recall = true` e confira a entrega do evento assinado no painel do Recall. A contagem no banco confirma que a aula concluiu e que os materiais foram gravados.

## Se a aula permanecer parada

| Estado observado | O que verificar |
| --- | --- |
| Sem bot em `preparada` | Verifique se a rota de entrada foi disparada com o UUID da aula e a chave do deploy. |
| Bot entrou, mas não há conclusão | Confira se a reunião foi encerrada para todos e se o Recall entregou o webhook assinado ao deploy. |
| Conclusão registrada, mas transcrição não finalizada | Confira se o agente do Railway recebeu a sala da aula e registrou a finalização no encerramento. O worker aguarda esse sinal. |
| Conclusão e transcrição finalizada, mas materiais pendentes | Confira os logs do pós-aula e se o Railway usa a `URL_PUBLICA` do site e o mesmo `CRON_SECRET` da Vercel para o disparo imediato. |

O teste de produção fica completo quando uma aula nova percorre esses passos e os materiais aparecem para o aluno e o responsável. O ensaio automatizado local cobre a espera pelos dois sinais e a entrega única com Calendar, Recall e IA simulados.
