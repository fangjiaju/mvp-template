#!/bin/bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RUNTIME_DIR="$ROOT/.runtime"
PORT="${MVP_PUBLIC_PORT:-4174}"
STATUS_FILE="$RUNTIME_DIR/public-access.txt"
SERVER_LOG="$RUNTIME_DIR/server.log"
TUNNEL_LOG="$RUNTIME_DIR/tunnel.log"
CLOUDFLARED_BIN="${MVP_CLOUDFLARED_BIN:-$ROOT/cloudflared}"

mkdir -p "$RUNTIME_DIR"
chmod 700 "$RUNTIME_DIR"
touch "$SERVER_LOG" "$TUNNEL_LOG"
chmod 600 "$SERVER_LOG" "$TUNNEL_LOG"

if [[ ! -x "$CLOUDFLARED_BIN" ]]; then
  echo "找不到可执行的 cloudflared：$CLOUDFLARED_BIN" > "$STATUS_FILE"
  exit 1
fi

SERVER_PID=""
TUNNEL_PID=""
CAFFEINATE_PID=""
cleanup() {
  if [[ -n "$TUNNEL_PID" ]]; then kill "$TUNNEL_PID" 2>/dev/null || true; fi
  if [[ -n "$SERVER_PID" ]]; then kill "$SERVER_PID" 2>/dev/null || true; fi
  if [[ -n "$CAFFEINATE_PID" ]]; then kill "$CAFFEINATE_PID" 2>/dev/null || true; fi
  wait 2>/dev/null || true
}
trap cleanup EXIT INT TERM

if [[ -x /usr/bin/caffeinate ]]; then
  /usr/bin/caffeinate -s -w "$$" &
  CAFFEINATE_PID=$!
fi

cd "$ROOT"
: > "$SERVER_LOG"
: > "$TUNNEL_LOG"
{
  echo "中超 MVP 公网工作台正在启动"
  echo "更新时间：$(date '+%Y-%m-%d %H:%M:%S')"
} > "$STATUS_FILE"
chmod 600 "$STATUS_FILE"

python3 "$ROOT/server.py" "$PORT" >> "$SERVER_LOG" 2>&1 &
SERVER_PID=$!

READY=0
for _ in $(seq 1 50); do
  if curl -fsS --max-time 2 \
      "http://127.0.0.1:${PORT}/mvp-template/" >/dev/null 2>&1; then
    READY=1
    break
  fi
  if ! kill -0 "$SERVER_PID" 2>/dev/null; then break; fi
  sleep 0.2
done
if [[ "$READY" -ne 1 ]]; then
  echo "中超 MVP 工作台启动失败，请查看：$SERVER_LOG" > "$STATUS_FILE"
  exit 1
fi

"$CLOUDFLARED_BIN" tunnel --no-autoupdate \
  --url "http://127.0.0.1:${PORT}" >> "$TUNNEL_LOG" 2>&1 &
TUNNEL_PID=$!

PUBLIC_BASE=""
for _ in $(seq 1 90); do
  PUBLIC_BASE="$(sed -nE 's/.*(https:\/\/[[:alnum:]-]+\.trycloudflare\.com).*/\1/p' "$TUNNEL_LOG" | head -n 1 || true)"
  if [[ -n "$PUBLIC_BASE" ]]; then break; fi
  if ! kill -0 "$TUNNEL_PID" 2>/dev/null; then break; fi
  sleep 1
done
if [[ -z "$PUBLIC_BASE" ]]; then
  echo "Cloudflare 隧道启动失败，请查看：$TUNNEL_LOG" > "$STATUS_FILE"
  exit 1
fi

{
  echo "中超 MVP 公网工作台"
  echo "网址：${PUBLIC_BASE}/mvp-template/"
  echo "更新时间：$(date '+%Y-%m-%d %H:%M:%S')"
  echo "说明：公开访问，无需登录；临时域名在后台服务重启后可能变化。"
} > "$STATUS_FILE"
chmod 600 "$STATUS_FILE"

while kill -0 "$SERVER_PID" 2>/dev/null && kill -0 "$TUNNEL_PID" 2>/dev/null; do
  sleep 5
done
exit 1
