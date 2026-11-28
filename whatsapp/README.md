# Worker do WhatsApp

O processo Node usa `whatsapp-web.js` com autenticação local por QR Code. Ele encaminha mensagens privadas de texto ao Next.js e consulta a fila de avisos a cada 30 segundos.

1. Aplique a migração do WhatsApp depois das migrações do núcleo.
2. Configure o mesmo `WHATSAPP_WORKER_TOKEN` longo e aleatório no servidor Next.js e no worker. No arquivo de ambiente da raiz, configure `WHATSAPP_SITE_URL` com a URL do Next.js e, se precisar, `WHATSAPP_CHROME_PATH` com um Chrome local. Use HTTPS para a URL do deploy.
3. Com Node 22.12+, execute `npm ci --prefix whatsapp` e `npm start --prefix whatsapp`. No celular do chip reserva, escaneie o QR em **Aparelhos conectados**.

`WHATSAPP_CODIGO_ESCOLA` define o código usado na demonstração para reconhecer a escola. A escola cadastra os números com o código do país no formato E.164, como `+5583…`. Use números e e-mails de teste que o time controla. Os contatos do seed são fictícios.

`WHATSAPP_HORA_ESCOLA` define a hora local da oferta de revisão em dias úteis (padrão `18:00`). Aos domingos, a oferta começa às 15h. São usados apenas os vínculos e as idades cadastrados pela escola.

Exemplo de conversa: “Quero reforço de biologia” → “sim” para aceitar o assunto do cronograma ou digite outro → número do horário. Use “cancelar aula”, “remarcar aula”, “trocar aluno” ou “reiniciar” conforme o fluxo.

As confirmações do site e os avisos usam a fila `whatsapp_envios`. Um aviso volta à fila se o processo sair antes de registrar a confirmação de envio. Uma queda após a aceitação pelo WhatsApp pode gerar uma nova tentativa do mesmo aviso. Mantenha um processo por chip. O diretório local de autenticação fica fora do Git.
