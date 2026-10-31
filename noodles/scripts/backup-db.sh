#!/bin/bash
# 备份当前 systemd 生产库。需要 root。
# 会先停止 noodles，只复制 mydb.mv.db，再立刻启动，然后在服务运行时打包图片。
# 用法:
#   sudo ./backup-db.sh
#   sudo WITH_IMAGES=0 ./backup-db.sh

set -euo pipefail

SERVICE_NAME="${SERVICE_NAME:-noodles}"
DATA_DIR="${DATA_DIR:-/opt/java/data}"
BACKUP_ROOT="${BACKUP_ROOT:-/opt/java/backups}"
KEEP_DAYS="${KEEP_DAYS:-30}"
WITH_IMAGES="${WITH_IMAGES:-1}"

if [ "$(id -u)" -ne 0 ]; then
  echo "请用 root 执行: sudo $0"
  exit 1
fi

if [ -z "$BACKUP_ROOT" ] || [ "$BACKUP_ROOT" = "/" ] || [ "$BACKUP_ROOT" = "$DATA_DIR" ]; then
  echo "BACKUP_ROOT 不安全: ${BACKUP_ROOT:-空}"
  exit 1
fi

DB_FILE="${DATA_DIR}/mydb.mv.db"
if [ ! -f "$DB_FILE" ]; then
  echo "找不到数据库文件: $DB_FILE"
  echo "先用 lsof 确认 Java 实际打开的文件，再用 DATA_DIR 指向它所在的目录。"
  exit 1
fi

DATE=$(date +"%Y%m%d_%H%M%S")
DEST="${BACKUP_ROOT}/${DATE}"
mkdir -p "$DEST"

restart_service() {
  systemctl start "$SERVICE_NAME" || true
}

echo "停止 ${SERVICE_NAME}，复制数据库..."
systemctl stop "$SERVICE_NAME"
trap restart_service EXIT

cp -a "$DB_FILE" "${DEST}/mydb.mv.db"
sync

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
  echo "服务没有恢复。查看日志: journalctl -u ${SERVICE_NAME} -n 80 --no-pager"
  exit 1
fi

echo "数据库已备份: ${DEST}/mydb.mv.db"
echo "服务已恢复"

if [ "$WITH_IMAGES" = "1" ] && [ -d "${DATA_DIR}/image" ]; then
  echo "打包图片目录，服务保持运行..."
  tar -C "$DATA_DIR" -czf "${DEST}/image.tar.gz" image
  echo "图片已备份: ${DEST}/image.tar.gz"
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
