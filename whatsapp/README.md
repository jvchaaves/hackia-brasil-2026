# Worker do WhatsApp

O processo Node usa `whatsapp-web.js` com autenticação local por QR Code. Ele encaminha mensagens privadas de texto ao Next.js e consulta a fila de avisos a cada 30 segundos.

1. Aplique as migrações do núcleo, WhatsApp e responsável em ordem.
2. Configure o mesmo `WHATSAPP_WORKER_TOKEN` longo e aleatório no servidor Next.js e no worker. No arquivo de ambiente da raiz, configure `WHATSAPP_SITE_URL` com a URL do Next.js e, se precisar, `WHATSAPP_CHROME_PATH` com um Chrome local. Use HTTPS para a URL do deploy.
3. Com Node 22.12+, execute `npm ci --prefix whatsapp` e `npm start --prefix whatsapp`. No celular do chip reserva, escaneie o QR em **Aparelhos conectados**.

`WHATSAPP_CODIGO_ESCOLA` define o código usado na demonstração para reconhecer a escola. A escola cadastra os números com o código do país no formato E.164, como `+5583…`. Use números e e-mails de teste que o time controla. Os contatos do seed são fictícios.

`WHATSAPP_HORA_ESCOLA` define a hora local da oferta de revisão em dias úteis (padrão `18:00`). Aos domingos, a oferta começa às 15h. São usados apenas os vínculos e as idades cadastrados pela escola.

Exemplo de conversa: “Quero reforço de biologia” → “Pode ser esse assunto” → “Pode ser amanhã às 19h?” para confirmar um horário oferecido. O número da opção também funciona. Use “cancelar aula”, “remarcar aula”, “trocar aluno” ou “reiniciar” conforme o fluxo.

O número do responsável cadastrado pela escola recebe o convite de consentimento quando a escola já autorizou um aluno menor de 18 anos. O comando “acesso” gera outro link de uso único, válido por 24 horas. No portal, o responsável pode autorizar e revogar. No WhatsApp, “cancelar” por si só pede confirmação para revogar o consentimento. Para alterar só o horário de uma aula, use “remarcar aula”. Para menores de 12 anos, o responsável conversa com o tutor pelo seu próprio número.

No domingo, a partir das 18h de Brasília, o worker enfileira um resumo por responsável e filho com consentimento válido e atividade registrada na semana. O resumo usa o adaptador de IA já configurado no Next.js e recorre às observações disponíveis no banco se o provedor estiver indisponível.

Quarenta e oito horas após concluir uma aula, o worker enfileira duas perguntas de revisão. Usa as checagens do plano, exercícios abertos ou perguntas sobre o tema. Para menores de 12 anos, as perguntas vão ao responsável com consentimento vigente. A revisão expira após 24 horas na janela de envio e só entra uma vez na fila por aula e telefone.

As confirmações do site e os avisos usam a fila `whatsapp_envios`. Um aviso volta à fila se o processo sair antes de registrar a confirmação de envio. Uma queda após a aceitação pelo WhatsApp pode gerar uma nova tentativa do mesmo aviso. Mantenha um processo por chip. O diretório local de autenticação fica fora do Git.

## Conferir o token no site publicado

Na demo, configure `WHATSAPP_SITE_URL=https://sapio-edu.vercel.app` no ambiente do worker. Para conferir o token de produção antes do pareamento, execute em Bash ou Git Bash com o worker desligado. Digite o valor configurado na Vercel quando o terminal pedir. A entrada fica oculta.

```bash
(
  set +x
  read -r -s -p 'WHATSAPP_WORKER_TOKEN: ' token_whatsapp
  printf '\n' >&2
  [[ -n "$token_whatsapp" ]] || exit 1
  printf 'Authorization: Bearer %s\n' "$token_whatsapp" |
    curl --silent --show-error --max-time 15 --header @- \
      --header 'Content-Type: application/json' --data '{}' \
      --write-out '\nHTTP %{http_code}\n' \
      'https://sapio-edu.vercel.app/api/whatsapp'
)
```

Com o token certo, a rota devolve HTTP 400 com `{"erro":"dados"}`. O objeto vazio passa pela autenticação e para na validação, antes de consultar a fila ou tratar mensagens. HTTP 401 indica credencial recusada. A entrega no aparelho exige uma rodada separada.

## Teste local com um contato autorizado

O worker usa uma biblioteca não oficial do WhatsApp. Prefira uma conta dedicada de teste. Para um teste restrito, use um terminal privado e uma instância local do site com banco e dados fictícios. Confira a configuração antes de vincular o aparelho.

| Variável | Valor no teste |
| --- | --- |
| `WHATSAPP_MODO_TESTE` | `1` |
| `WHATSAPP_SITE_URL` | `http://127.0.0.1:3000`, com a porta do site local |
| `WHATSAPP_TESTE_TELEFONE` | Um número autorizado em E.164, diferente da conta vinculada |
| `WHATSAPP_TESTE_PREFIXO` | `TUTOR-` seguido de 8 a 24 letras maiúsculas ou dígitos aleatórios |
| `WHATSAPP_TESTE_ENVIAR` | `0` para a primeira etapa. Use `1` apenas para o teste de resposta |

Com `0`, peça ao contato autorizado para enviar o prefixo seguido de um espaço e uma mensagem fictícia. O worker registra apenas que recebeu a mensagem de teste. A fila de avisos fica desligada e o site não é chamado. Com `1` e o token local configurado no worker e no site, o destinatário recebe até dez respostas por execução. A fila continua desligada.

O QR usa um perfil temporário para cada execução. O worker dura até dez minutos. Ao terminar, encerre com Ctrl+C e, no celular, remova a sessão em **WhatsApp → Aparelhos conectados**. Para mudar as flags, encerre e desvincule a sessão anterior antes de iniciar outra.
