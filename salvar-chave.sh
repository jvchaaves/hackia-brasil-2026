#!/usr/bin/env bash
# Salva uma chave de API em ~/.hackathon.env (só você lê o arquivo; a chave não aparece na tela).
# Uso:  bash salvar-chave.sh
# No sábado, dentro do projeto:  cp ~/.hackathon.env .env   (e confira que .env está no .gitignore)

ARQ="$HOME/.hackathon.env"
echo "Qual provedor?"
echo "  1) Gemini  (Google AI Studio, plano gratuito)"
echo "  2) Anthropic  (Claude API, pago à parte da assinatura)"
echo "  3) OpenAI"
echo "  4) Groq  (plano gratuito)"
echo "  5) Recall.ai  (bot no Meet)"
echo "  6) ElevenLabs  (voz)"
echo "  7) LiveKit  (API key)"
echo "  8) LiveKit  (API secret)"
read -r -p "Número: " n
case "$n" in
  1) VAR=GEMINI_API_KEY ;;
  2) VAR=ANTHROPIC_API_KEY ;;
  3) VAR=OPENAI_API_KEY ;;
  4) VAR=GROQ_API_KEY ;;
  5) VAR=RECALL_API_KEY ;;
  6) VAR=ELEVENLABS_API_KEY ;;
  7) VAR=LIVEKIT_API_KEY ;;
  8) VAR=LIVEKIT_API_SECRET ;;
  *) echo "Opção inválida"; exit 1 ;;
esac
read -r -s -p "Cole a chave e tecle Enter (não aparece na tela): " KEY; echo
[ -z "$KEY" ] && { echo "Nada colado."; exit 1; }

touch "$ARQ" && chmod 600 "$ARQ"
grep -v "^$VAR=" "$ARQ" > "$ARQ.tmp" 2>/dev/null; mv "$ARQ.tmp" "$ARQ"; chmod 600 "$ARQ"
printf '%s=%s\n' "$VAR" "$KEY" >> "$ARQ"
echo "Salvo $VAR em $ARQ. Agora rode: bash preflight.sh"
