# 05 · Quadro ao vivo

**Papel:** a página que o Recall mostra como compartilhamento de tela. Ela desenha, em tempo real, o que o agente manda.

## Página `/quadro/<aula>`

- Tela 1280×720 (resolução de saída do Recall), fundo de quadro, sem menus nem botões. Ninguém clica nela.
- Assina o canal de eventos da aula (Supabase Realtime `quadro:<aula>`, ou o canal de dados da sala LiveKit) e desenha cada evento na ordem.
- Animação de "sendo escrito" (traço ou texto aparecendo) de 0,5 a 1,5 s por elemento, para parecer um professor no quadro.

## Vocabulário de desenho (o que `desenhar` aceita)

| Tipo | Uso | Exemplo |
| --- | --- | --- |
| `titulo` | assunto do bloco | "Meiose: fase 2" |
| `texto` | tópicos curtos | "4 células-filhas" |
| `formula` | matemática e química (TeX) | `\Delta = b^2 - 4ac` |
| `grafico_funcao` | funções e eixos | `y = x^2 - 4` com raízes marcadas |
| `diagrama` | processos e relações (Mermaid ou equivalente) | ciclo, fluxo, mapa de conceitos |
| `figura` | ilustração em SVG gerada pelo agente, de uma biblioteca de peças | célula, cromossomo, triângulo |
| `seta` / `destaque` | ligar ou chamar atenção para algo já desenhado | — |

- Cada elemento tem `id`, `tipo`, `conteudo` e `posicao` (grade simples: o quadro dividido em áreas, e o agente escolhe a área, não o pixel).
- O quadro tem no máximo cerca de 6 elementos visíveis. Ao passar disso, o mais antigo some ou o agente limpa o quadro. Isso evita o quadro poluído (anti-objetivo).
- Tudo o que foi desenhado também é salvo, para o pós-aula montar os slides.

## Pronto quando

- Um evento enviado pelo agente aparece no quadro em menos de 300 ms.
- Os sete tipos renderizam bem em 1280×720, legíveis no Meet.
- A página aberta sozinha no navegador mostra o mesmo que o bot transmite. Serve de teste sem precisar de uma chamada.
