#!/bin/bash
# 恢复 docker-backup.sh 生成的备份。在 ohcolor 仓库根目录通过 scripts/docker-restore.sh 执行。
# 用法:
#   ./scripts/docker-restore.sh /opt/java/backups/20261017_153045
#   ./scripts/docker-restore.sh /opt/java/backups/20261017_153045 --with-images

set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f .env ]; then
  set -a
  # shellcheck disable=SC1091
  . <(tr -d '\r' < .env)
  set +a
fi

DATA_DIR="${DATA_DIR:-../nooldes/data}"
BACKUP_DIR="${1:-}"
WITH_IMAGES=0

if [ "${2:-}" = "--with-images" ]; then
  WITH_IMAGES=1
fi

if [ -z "$BACKUP_DIR" ] || [ ! -f "${BACKUP_DIR}/mydb.mv.db" ]; then
  echo "用法: ./scripts/docker-restore.sh <备份目录> [--with-images]"
  exit 1
fi

if [ ! -d "$DATA_DIR" ]; then
  echo "数据目录不存在: $DATA_DIR"
  exit 1
fi

DATA_DIR=$(cd "$DATA_DIR" && pwd)
BACKUP_DIR=$(cd "$BACKUP_DIR" && pwd)
DB_FILE="${DATA_DIR}/mydb.mv.db"

if [ ! -f "$DB_FILE" ]; then
  echo "当前数据库不存在: $DB_FILE"
  exit 1
fi

if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet noodles; then
  echo "宿主机 noodles 还在运行。先停掉它，再恢复容器使用的这份数据。"
  exit 1
fi

if [ -f "${BACKUP_DIR}/SHA256SUMS" ]; then
  echo "校验备份..."
  (cd "$BACKUP_DIR" && sha256sum -c SHA256SUMS)
fi

echo "将用 ${BACKUP_DIR}/mydb.mv.db 覆盖 ${DB_FILE}"
if [ "$WITH_IMAGES" = "1" ]; then
  echo "同时用 ${BACKUP_DIR}/image.tar.gz 替换 ${DATA_DIR}/image"
fi
printf "输入 yes 继续: "
read -r answer
if [ "$answer" != "yes" ]; then
  echo "已取消"
  exit 0
fi

echo "停止 backend 容器..."
docker compose stop backend

STAMP=$(date +"%Y%m%d_%H%M%S")
cp -a "$DB_FILE" "${DB_FILE}.before-restore-${STAMP}"
cp -a "${BACKUP_DIR}/mydb.mv.db" "$DB_FILE"
sync

if [ "$WITH_IMAGES" = "1" ]; then
  if [ ! -f "${BACKUP_DIR}/image.tar.gz" ]; then
    echo "备份里没有 image.tar.gz。数据库已替换，图片目录未改。"
  else
    if [ -d "${DATA_DIR}/image" ]; then
      mv "${DATA_DIR}/image" "${DATA_DIR}/image.before-restore-${STAMP}"
    fi
    tar -C "$DATA_DIR" -xzf "${BACKUP_DIR}/image.tar.gz"
  fi
fi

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
  echo "backend 没有恢复。替换前的数据库在 ${DB_FILE}.before-restore-${STAMP}"
  echo "查看日志: docker compose logs --tail 80 backend"
  exit 1
fi

echo "恢复完成。替换前的数据库在 ${DB_FILE}.before-restore-${STAMP}"
