# Worker do WhatsApp

O processo Node usa `whatsapp-web.js` com autenticação local por QR Code. Ele encaminha mensagens privadas de texto ao Next.js e consulta a fila de avisos a cada 30 segundos.

1. Aplique as migrações do núcleo, WhatsApp e responsável em ordem.
2. Configure o mesmo `WHATSAPP_WORKER_TOKEN` longo e aleatório no servidor Next.js e no worker. No arquivo de ambiente da raiz, configure `WHATSAPP_SITE_URL` com a URL do Next.js e, se precisar, `WHATSAPP_CHROME_PATH` com um Chrome local. Use HTTPS para a URL do deploy.
3. Com Node 22.12+, execute `npm ci --prefix whatsapp` e `npm start --prefix whatsapp`. No celular do chip reserva, escaneie o QR em **Aparelhos conectados**.

`WHATSAPP_CODIGO_ESCOLA` define o código usado na demonstração para reconhecer a escola. A escola cadastra os números com o código do país no formato E.164, como `+5583…`. Use números e e-mails de teste que o time controla. Os contatos do seed são fictícios.

`WHATSAPP_HORA_ESCOLA` define a hora local da oferta de revisão em dias úteis (padrão `18:00`). Aos domingos, a oferta começa às 15h. São usados apenas os vínculos e as idades cadastrados pela escola.

Exemplo de conversa: “Quero reforço de biologia” → “sim” para aceitar o assunto do cronograma ou digite outro → número do horário. Use “cancelar aula”, “remarcar aula”, “trocar aluno” ou “reiniciar” conforme o fluxo.

O número do responsável cadastrado pela escola recebe o convite de consentimento quando a escola já autorizou um aluno menor de 18 anos. O comando “acesso” gera outro link de uso único, válido por 24 horas. No portal, o responsável pode autorizar e revogar. No WhatsApp, “cancelar” por si só pede confirmação para revogar o consentimento. Para alterar só o horário de uma aula, use “remarcar aula”. Para menores de 12 anos, o responsável conversa com o tutor pelo seu próprio número.

No domingo, a partir das 18h de Brasília, o worker enfileira um resumo por responsável e filho com consentimento válido e atividade registrada na semana. O resumo usa o adaptador de IA já configurado no Next.js e recorre às observações disponíveis no banco se o provedor estiver indisponível.

Quarenta e oito horas após concluir uma aula, o worker enfileira duas perguntas de revisão. Usa as checagens do plano, exercícios abertos ou perguntas sobre o tema. Para menores de 12 anos, as perguntas vão ao responsável com consentimento vigente. A revisão expira após 24 horas na janela de envio e só entra uma vez na fila por aula e telefone.

As confirmações do site e os avisos usam a fila `whatsapp_envios`. Um aviso volta à fila se o processo sair antes de registrar a confirmação de envio. Uma queda após a aceitação pelo WhatsApp pode gerar uma nova tentativa do mesmo aviso. Mantenha um processo por chip. O diretório local de autenticação fica fora do Git.
