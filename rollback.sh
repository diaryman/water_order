#!/bin/bash
# ============================================================
# rollback.sh — Manual Rollback ไปยัง backup ที่ระบุ
# รัน: bash /Users/teepakorn_s/Water2/rollback.sh [BACKUP_TAG]
# ตัวอย่าง: bash rollback.sh 20260404_120000
# ถ้าไม่ระบุ BACKUP_TAG จะใช้ last_stable อัตโนมัติ
# ============================================================

SERVER_HOST="10.10.10.75"
SERVER_USER="ckan"
APP_PATH="/home/ckan/wateroder/water_order"

echo "========================================"
echo " 🔄 Water2 - Manual Rollback Script"
echo " ⏰ $(date)"
echo "========================================"

# ─────────────────────────────────────────
# หา BACKUP_TAG ที่จะ restore
# ─────────────────────────────────────────
if [ -n "$1" ]; then
  BACKUP_TAG="$1"
  echo " 📦 Target: ${BACKUP_TAG} (specified)"
else
  echo " 🔍 No backup tag specified — using last_stable..."
  BACKUP_TAG=$(ssh ${SERVER_USER}@${SERVER_HOST} "cat ${APP_PATH}/backups/last_stable.txt 2>/dev/null || echo ''")
  if [ -z "$BACKUP_TAG" ]; then
    echo " ❌ No last_stable.txt found. Please specify a backup tag:"
    echo "    Available backups:"
    ssh ${SERVER_USER}@${SERVER_HOST} "ls -1t ${APP_PATH}/backups/ 2>/dev/null | grep -v last_stable.txt | head -10"
    echo ""
    echo "    Usage: bash rollback.sh <BACKUP_TAG>"
    exit 1
  fi
  echo " 📦 Target: ${BACKUP_TAG} (last_stable)"
fi

echo "========================================"
echo ""

# ─────────────────────────────────────────
# ยืนยันก่อน rollback
# ─────────────────────────────────────────
echo "⚠️  กำลังจะ rollback ไปยัง: ${BACKUP_TAG}"
echo "   ข้อมูลปัจจุบันบน server จะถูกแทนที่!"
echo ""
read -p "   ยืนยัน? (yes/no): " CONFIRM
if [ "$CONFIRM" != "yes" ] && [ "$CONFIRM" != "y" ]; then
  echo "❌ ยกเลิก rollback"
  exit 0
fi
echo ""

# ─────────────────────────────────────────
# ดำเนิน Rollback บน Server
# ─────────────────────────────────────────
echo "🔄 Rolling back to ${BACKUP_TAG}..."
ssh ${SERVER_USER}@${SERVER_HOST} bash << EOF
  set -e
  BACKUP_DIR="${APP_PATH}/backups/${BACKUP_TAG}"

  if [ ! -d "\$BACKUP_DIR" ]; then
    echo "❌ Backup not found: \$BACKUP_DIR"
    echo "   Available backups:"
    ls -1t "${APP_PATH}/backups/" 2>/dev/null | grep -v last_stable.txt | head -10
    exit 1
  fi

  echo "📋 Backup found: \$BACKUP_DIR"
  ls -la "\$BACKUP_DIR/"
  echo ""

  echo "🛑 Stopping Docker..."
  cd "${APP_PATH}"
  docker compose down || true
  echo "  ✅ Docker stopped"
  echo ""

  echo "📦 Restoring data..."
  if [ -f "\$BACKUP_DIR/dev.db.bak" ]; then
    cp "\$BACKUP_DIR/dev.db.bak" "${APP_PATH}/prisma/dev.db"
    chmod 777 "${APP_PATH}/prisma/dev.db"
    echo "  ✅ Database restored"
  else
    echo "  ⚠️  No database backup found"
  fi

  if [ -d "\$BACKUP_DIR/uploads_bak" ]; then
    rm -rf "${APP_PATH}/public/uploads"
    cp -r "\$BACKUP_DIR/uploads_bak" "${APP_PATH}/public/uploads"
    echo "  ✅ Uploads restored"
  else
    echo "  ⚠️  No uploads backup found"
  fi

  if [ -f "\$BACKUP_DIR/.env.bak" ]; then
    cp "\$BACKUP_DIR/.env.bak" "${APP_PATH}/.env"
    echo "  ✅ .env restored"
  else
    echo "  ⚠️  No .env backup found"
  fi

  if [ -f "\$BACKUP_DIR/code_backup.tar.gz" ]; then
    echo "🔄 Restoring code snapshot..."
    tar -xzf "\$BACKUP_DIR/code_backup.tar.gz" -C "${APP_PATH}" \
        --exclude='./node_modules' \
        --exclude='./.next' \
        --exclude='./prisma/dev.db' \
        --exclude='./backups' 2>/dev/null
    echo "  ✅ Code restored from snapshot"
  else
    echo "  ⚠️  No code snapshot found — only data was restored"
  fi

  echo ""
  echo "🐳 Rebuilding and starting Docker..."
  cd "${APP_PATH}"
  chmod +x deploy.sh
  bash deploy.sh
  echo "  ✅ App is back online"
EOF

echo ""
echo "========================================"
echo " ✅ Rollback เสร็จสมบูรณ์!"
echo " 🌐 App: http://${SERVER_HOST}:3000"
echo " 📦 Restored from: ${BACKUP_TAG}"
echo "========================================"
