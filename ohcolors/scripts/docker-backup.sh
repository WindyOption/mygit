#!/bin/bash
# 备份已经用 docker compose 跑起来的生产数据。在 ohcolor 目录的上一级脚本位置执行即可。
# 数据库在宿主机数据目录里，不从运行中的容器里直接复制。
# 用法:
#   ./scripts/docker-backup.sh
#   WITH_IMAGES=0 ./scripts/docker-backup.sh

set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . <(tr -d '\r' < .env)
  set +a
fi

DATA_DIR="${DATA_DIR:-../nooldes/data}"
BACKUP_ROOT="${BACKUP_DIR:-./backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"
WITH_IMAGES="${WITH_IMAGES:-1}"

if [ ! -d "$DATA_DIR" ]; then
  echo "数据目录不存在: $DATA_DIR"
  exit 1
fi

DATA_DIR=$(cd "$DATA_DIR" && pwd)
mkdir -p "$BACKUP_ROOT"
BACKUP_ROOT=$(cd "$BACKUP_ROOT" && pwd)

if [ "$BACKUP_ROOT" = "/" ] || [ "$BACKUP_ROOT" = "$DATA_DIR" ]; then
  echo "BACKUP_DIR 不能是 / ，也不能和数据目录相同"
  exit 1
fi

DB_FILE="${DATA_DIR}/mydb.mv.db"
if [ ! -f "$DB_FILE" ]; then
  echo "找不到数据库文件: $DB_FILE"
  exit 1
fi

if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet noodles; then
  echo "宿主机 noodles 还在运行，不能和容器同时打开同一个库。"
  echo "当前若仍是 systemd 部署，请使用 nooldes/scripts/backup-db.sh。"
  exit 1
fi

DATE=$(date +"%Y%m%d_%H%M%S")
DEST="${BACKUP_ROOT}/${DATE}"
mkdir -p "$DEST"

echo "停止 backend 容器..."
docker compose stop backend

cp -a "$DB_FILE" "${DEST}/mydb.mv.db"
sync

echo "启动 backend 容器..."
docker compose start backend

ready=0
for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16 17 18 19 20 21 22 23 24 25 26 27 28 29 30; do
  if curl -fsS "http://127.0.0.1:8080/api/group" >/dev/null 2>&1; then
    ready=1
    break
  fi
  sleep 2
done

if [ "$ready" -ne 1 ]; then
  echo "backend 没有在 60 秒内响应。查看: docker compose logs --tail 80 backend"
  exit 1
fi

if [ "$WITH_IMAGES" = "1" ] && [ -d "${DATA_DIR}/image" ]; then
  echo "打包图片目录，服务保持运行..."
  tar -C "$DATA_DIR" -czf "${DEST}/image.tar.gz" image
fi

(
  cd "$DEST"
  sha256sum mydb.mv.db > SHA256SUMS
  if [ -f image.tar.gz ]; then
    sha256sum image.tar.gz >> SHA256SUMS
  fi
)

now=$(date +%s)
keep_seconds=$((KEEP_DAYS * 86400))
for dir in "$BACKUP_ROOT"/*; do
  [ -d "$dir" ] || continue
  base=$(basename "$dir")
  echo "$base" | grep -Eq '^[0-9]{8}_[0-9]{6}$' || continue
  ts=$(date -d "${base:0:8} ${base:9:2}:${base:11:2}:${base:13:2}" +%s 2>/dev/null || true)
  if [ -n "${ts}" ] && [ $((now - ts)) -gt "$keep_seconds" ]; then
    rm -rf "$dir"
    echo "已删除过期备份: $dir"
  fi
done

echo "完成。备份目录: $DEST"
du -sh "$DEST" || true
