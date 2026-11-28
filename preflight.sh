#!/usr/bin/env bash
# Checagem pré-hackathon. Rode na sexta à noite e no sábado às 8h:  bash preflight.sh
# Chaves de API: exporte no shell ou coloque num arquivo .env ao lado deste script.
# Anthropic/OpenAI: só lista modelos (não gasta). Gemini: 1 resposta de poucos tokens.

cd "$(dirname "$0")"
[ -f "$HOME/.hackathon.env" ] && set -a && . "$HOME/.hackathon.env" && set +a
[ -f .env ] && set -a && . ./.env && set +a

ok=0; falha=0
pass() { printf "  \033[32m✓\033[0m %s\n" "$1"; ok=$((ok+1)); }
fail() { printf "  \033[31m✗\033[0m %s\n" "$1"; falha=$((falha+1)); }
info() { printf "  · %s\n" "$1"; }

echo "Ferramentas"
for t in git gh node pnpm python3 uv docker vercel ngrok devin; do
  command -v "$t" >/dev/null && pass "$t" || fail "$t não encontrado"
done

echo "Contas"
gh auth status >/dev/null 2>&1 && pass "GitHub logado ($(gh api user -q .login 2>/dev/null))" || fail "GitHub: rode gh auth login"
vercel whoami >/dev/null 2>&1 && pass "Vercel logado" || fail "Vercel: rode vercel login"
docker info >/dev/null 2>&1 && pass "Docker rodando" || fail "Docker parado: abra o Docker.app"
devin auth status 2>&1 | grep -qi "not logged in" && info "Devin sem login (opcional)" || pass "Devin logado"
[ -d "$HOME/.claude" ] && pass "Claude Code instalado (assinatura: use para programar)" || info "Claude Code não encontrado"

echo "LLMs (pelo menos uma precisa passar)"
llm=0
if [ -n "$ANTHROPIC_API_KEY" ]; then
  code=$(curl -s -o /dev/null -w '%{http_code}' https://api.anthropic.com/v1/models \
    -H "x-api-key: $ANTHROPIC_API_KEY" -H "anthropic-version: 2023-06-01")
  [ "$code" = 200 ] && { pass "Anthropic OK"; llm=1; } || fail "Anthropic respondeu $code"
else info "ANTHROPIC_API_KEY não definida"; fi
if [ -n "$OPENAI_API_KEY" ]; then
  code=$(curl -s -o /dev/null -w '%{http_code}' https://api.openai.com/v1/models -H "Authorization: Bearer $OPENAI_API_KEY")
  [ "$code" = 200 ] && { pass "OpenAI OK"; llm=1; } || fail "OpenAI respondeu $code"
else info "OPENAI_API_KEY não definida"; fi
if [ -n "$GEMINI_API_KEY" ]; then
  # Gera 1 resposta curtinha: listar modelos passa mesmo sem crédito no projeto.
  code=$(curl -s -o /dev/null -w '%{http_code}' "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent" \
    -H "x-goog-api-key: $GEMINI_API_KEY" -H "content-type: application/json" \
    -d '{"contents":[{"parts":[{"text":"ok"}]}],"generationConfig":{"maxOutputTokens":5}}')
  [ "$code" = 200 ] && { pass "Gemini OK (gerou resposta)"; llm=1; } || fail "Gemini respondeu $code (sem crédito ou sem cota no projeto do AI Studio)"
else info "GEMINI_API_KEY não definida"; fi
if [ -n "$GROQ_API_KEY" ]; then
  code=$(curl -s -o /dev/null -w '%{http_code}' https://api.groq.com/openai/v1/models -H "Authorization: Bearer $GROQ_API_KEY")
  [ "$code" = 200 ] && { pass "Groq OK"; llm=1; } || fail "Groq respondeu $code"
else info "GROQ_API_KEY não definida"; fi
if [ -n "$FEARLESS_API_KEY" ]; then
  if [ -n "$FEARLESS_BASE_URL" ]; then
    code=$(curl -s -o /dev/null -w '%{http_code}' "$FEARLESS_BASE_URL/models" -H "Authorization: Bearer $FEARLESS_API_KEY")
    [ "$code" = 200 ] && { pass "Fearless OK"; llm=1; } || fail "Fearless respondeu $code"
  else info "FEARLESS_API_KEY salva, mas falta FEARLESS_BASE_URL para testar"; fi
fi
[ $llm = 1 ] || fail "nenhuma chave de LLM válida"

echo "Plano B offline (Ollama)"
if curl -s localhost:11434/api/version >/dev/null; then
  pass "Ollama rodando: $(ollama list 2>/dev/null | tail -n +2 | awk '{print $1}' | tr '\n' ' ')"
else info "Ollama parado (opcional): rode  ollama serve"; fi

echo "Máquina"
info "disco livre: $(df -h / | awk 'NR==2{print $4}')"
info "bateria: $(pmset -g batt | grep -o '[0-9]*%' | head -1)"
curl -s -m 15 -o /dev/null https://github.com && pass "internet OK" || fail "sem internet"

echo
echo "Resultado: $ok ok, $falha falha(s)"
[ $falha = 0 ]
