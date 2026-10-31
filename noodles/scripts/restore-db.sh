#!/bin/bash
# 从 backup-db.sh 生成的目录恢复。需要 root。会短暂停 noodles。
# 用法:
#   sudo ./restore-db.sh /opt/java/backups/20261017_153045
#   sudo ./restore-db.sh /opt/java/backups/20261017_153045 --with-images

set -euo pipefail

SERVICE_NAME="${SERVICE_NAME:-noodles}"
DATA_DIR="${DATA_DIR:-/opt/java/data}"
BACKUP_DIR="${1:-}"
WITH_IMAGES=0

if [ "${2:-}" = "--with-images" ]; then
  WITH_IMAGES=1
fi

if [ "$(id -u)" -ne 0 ]; then
  echo "请用 root 执行: sudo $0 <备份目录> [--with-images]"
  exit 1
fi

if [ -z "$BACKUP_DIR" ] || [ ! -f "${BACKUP_DIR}/mydb.mv.db" ]; then
  echo "用法: sudo $0 /opt/java/backups/20261017_153045 [--with-images]"
  exit 1
fi

DB_FILE="${DATA_DIR}/mydb.mv.db"
if [ ! -f "$DB_FILE" ]; then
  echo "当前数据库不存在: $DB_FILE"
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

restart_service() {
  systemctl start "$SERVICE_NAME" || true
}

echo "停止 ${SERVICE_NAME}..."
systemctl stop "$SERVICE_NAME"
trap restart_service EXIT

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

systemctl start "$SERVICE_NAME"
trap - EXIT

ready=0
for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
  if systemctl is-active --quiet "$SERVICE_NAME"; then
    ready=1
    break
  fi
  sleep 2
done

if [ "$ready" -ne 1 ]; then
  echo "服务没有恢复。替换前的数据库在 ${DB_FILE}.before-restore-${STAMP}"
  exit 1
fi

echo "恢复完成。替换前的数据库在 ${DB_FILE}.before-restore-${STAMP}"
