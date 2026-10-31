#!/bin/bash
# 第一次用 Docker 接生产数据之前执行。在 ohcolor 仓库里运行: ./scripts/check-prod.sh

set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . <(tr -d '\r' < .env)
  set +a
fi

DATA_DIR="${DATA_DIR:-../nooldes/data}"
CERT_DIR="${CERT_DIR:-./certs}"
NGINX_CONF="${NGINX_CONF:-./nginx.conf}"
IMAGE_HOST="${IMAGE_HOST:-https://ohcolours.com/}"
errors=0

if [ ! -d "$DATA_DIR" ]; then
  echo "数据目录不存在: $DATA_DIR"
  errors=1
else
  DATA_DIR=$(cd "$DATA_DIR" && pwd)
  if [ ! -f "$DATA_DIR/mydb.mv.db" ]; then
    echo "缺少数据库文件: $DATA_DIR/mydb.mv.db"
    errors=1
  fi
  if [ ! -d "$DATA_DIR/image" ]; then
    echo "缺少图片目录: $DATA_DIR/image"
    errors=1
  fi
fi

case "$IMAGE_HOST" in
  */) ;;
  *)
    echo "IMAGE_HOST 必须以 / 结尾，当前是: $IMAGE_HOST"
    errors=1
    ;;
esac

case "$NGINX_CONF" in
  *nginx.http.conf) ;;
  *)
    for f in ohcolours.com_bundle.crt ohcolours.com.key; do
      if [ ! -f "$CERT_DIR/$f" ]; then
        echo "缺少证书: $CERT_DIR/$f"
        errors=1
      fi
    done
    ;;
esac

if command -v systemctl >/dev/null 2>&1; then
  if systemctl is-active --quiet noodles; then
    echo "noodles 仍在运行。启动容器前先执行: sudo systemctl stop noodles"
    errors=1
  fi
  if systemctl is-active --quiet nginx; then
    echo "宿主机 nginx 仍在运行，80 和 443 可能被占用。启动容器前先停掉它。"
    errors=1
  fi
fi

if [ "$errors" -ne 0 ]; then
  exit 1
fi

echo "检查通过。"
echo "数据目录: $DATA_DIR"
echo "图片地址: $IMAGE_HOST"
echo "Nginx 配置: $NGINX_CONF"
