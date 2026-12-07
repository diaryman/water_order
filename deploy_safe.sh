#!/bin/bash
# ============================================================
# deploy_safe.sh — Deploy พร้อม backup + Auto-Rollback
# รัน: bash /Users/teepakorn_s/Water2/deploy_safe.sh
# ============================================================

SERVER_HOST="10.10.10.75"
SERVER_USER="ckan"
APP_PATH="/home/ckan/wateroder/water_order"
LOCAL_PATH="/Users/teepakorn_s/Water2"
BACKUP_TAG=$(date +%Y%m%d_%H%M%S)

echo "========================================"
echo " 🚀 Water2 - Safe Deploy Script"
echo " ⏰ $(date)"
echo " 📦 Backup tag: ${BACKUP_TAG}"
echo "========================================"
echo ""

# ─────────────────────────────────────────
# STEP 1: Backup ข้อมูล + โค้ดบน Server ก่อน
# ─────────────────────────────────────────
echo "📦 [1/4] Backing up server data + code..."
ssh ${SERVER_USER}@${SERVER_HOST} bash << EOF
  set -e
  BACKUP_DIR="${APP_PATH}/backups/${BACKUP_TAG}"
  mkdir -p "\$BACKUP_DIR"

  # Backup database
  if [ -f "${APP_PATH}/prisma/dev.db" ]; then
    cp "${APP_PATH}/prisma/dev.db" "\$BACKUP_DIR/dev.db.bak"
    echo "  ✅ Database backed up"
  else
    echo "  ⚠️  No database found"
  fi

  # Backup uploads (รูปสลิป)
  if [ -d "${APP_PATH}/public/uploads" ]; then
    cp -r "${APP_PATH}/public/uploads" "\$BACKUP_DIR/uploads_bak"
    echo "  ✅ Uploads backed up"
  fi

  # Backup .env
  if [ -f "${APP_PATH}/.env" ]; then
    cp "${APP_PATH}/.env" "\$BACKUP_DIR/.env.bak"
    echo "  ✅ .env backed up"
  fi

  # Backup CODE snapshot (tar.gz ยกเว้น node_modules/.next/backups)
  cd "${APP_PATH}"
  tar --exclude='./node_modules' \
      --exclude='./.next' \
      --exclude='./backups' \
      --exclude='./.git' \
      --exclude='./prisma/dev.db' \
      -czf "\$BACKUP_DIR/code_backup.tar.gz" . 2>/dev/null
  echo "  ✅ Code snapshot backed up → code_backup.tar.gz"

  echo "  📁 Backup saved: \$BACKUP_DIR"

  # เก็บ backup ไว้แค่ 5 รอบล่าสุด
  BACKUP_COUNT=\$(ls -1 "${APP_PATH}/backups" 2>/dev/null | grep -v last_stable.txt | wc -l)
  if [ "\$BACKUP_COUNT" -gt 5 ]; then
    OLDEST=\$(ls -1t "${APP_PATH}/backups" | grep -v last_stable.txt | tail -1)
    rm -rf "${APP_PATH}/backups/\$OLDEST"
    echo "  🗑️  Removed old backup: \$OLDEST"
  fi
EOF
echo ""

# ─────────────────────────────────────────
# STEP 2: Upload ไฟล์ใหม่ขึ้น Server
# ─────────────────────────────────────────
echo "📤 [2/4] Uploading files to server..."

scp -r \
  "${LOCAL_PATH}/app" \
  "${LOCAL_PATH}/lib" \
  "${LOCAL_PATH}/middleware.ts" \
  "${LOCAL_PATH}/next.config.ts" \
  "${LOCAL_PATH}/package.json" \
  "${LOCAL_PATH}/tsconfig.json" \
  "${LOCAL_PATH}/deploy.sh" \
  "${LOCAL_PATH}/docker-compose.yml" \
  "${LOCAL_PATH}/Dockerfile" \
  ${SERVER_USER}@${SERVER_HOST}:${APP_PATH}/

scp "${LOCAL_PATH}/prisma/schema.prisma" \
  ${SERVER_USER}@${SERVER_HOST}:${APP_PATH}/prisma/

scp -r "${LOCAL_PATH}/prisma/migrations" \
  ${SERVER_USER}@${SERVER_HOST}:${APP_PATH}/prisma/

echo "  ✅ Files uploaded successfully"
echo ""

# ─────────────────────────────────────────
# STEP 3: Set permissions บน Server
# ─────────────────────────────────────────
echo "🔒 [3/4] Setting permissions..."
ssh ${SERVER_USER}@${SERVER_HOST} "chmod +x ${APP_PATH}/deploy.sh && echo '  ✅ deploy.sh is executable'"
echo ""

# ─────────────────────────────────────────
# STEP 4: Build & Deploy — ถ้าล้มเหลว = Auto Rollback
# ─────────────────────────────────────────
echo "🐳 [4/4] Building and deploying on server..."
if ssh ${SERVER_USER}@${SERVER_HOST} "cd ${APP_PATH} && bash deploy.sh"; then
  # บันทึก backup tag นี้เป็น last_stable
  ssh ${SERVER_USER}@${SERVER_HOST} "echo '${BACKUP_TAG}' > ${APP_PATH}/backups/last_stable.txt"
  echo ""
  echo "========================================"
  echo " ✅ Deploy เสร็จสมบูรณ์!"
  echo " 🌐 App: http://${SERVER_HOST}:3000"
  echo " 💾 Backup tag: ${BACKUP_TAG}"
  echo " 🔄 Rollback: bash /Users/teepakorn_s/Water2/rollback.sh ${BACKUP_TAG}"
  echo "========================================"
else
  echo ""
  echo "========================================"
  echo " ❌ Deploy ล้มเหลว! กำลัง Auto Rollback..."
  echo "========================================"
  # ──── AUTO ROLLBACK ────
  ssh ${SERVER_USER}@${SERVER_HOST} bash << ROLLBACK
    BACKUP_DIR="${APP_PATH}/backups/${BACKUP_TAG}"
    echo "🛑 Stopping Docker..."
    cd "${APP_PATH}" && docker compose down || true

    echo "📦 Restoring data..."
    [ -f "\$BACKUP_DIR/dev.db.bak" ] && cp "\$BACKUP_DIR/dev.db.bak" "${APP_PATH}/prisma/dev.db" && chmod 777 "${APP_PATH}/prisma/dev.db" && echo "  ✅ Database restored"
    [ -d "\$BACKUP_DIR/uploads_bak" ] && rm -rf "${APP_PATH}/public/uploads" && cp -r "\$BACKUP_DIR/uploads_bak" "${APP_PATH}/public/uploads" && echo "  ✅ Uploads restored"
    [ -f "\$BACKUP_DIR/.env.bak" ] && cp "\$BACKUP_DIR/.env.bak" "${APP_PATH}/.env" && echo "  ✅ .env restored"

    echo "🔄 Restoring code..."
    tar -xzf "\$BACKUP_DIR/code_backup.tar.gz" -C "${APP_PATH}" \
        --exclude='./node_modules' --exclude='./.next' \
        --exclude='./prisma/dev.db' --exclude='./backups' 2>/dev/null
    echo "  ✅ Code restored"

    echo "🐳 Restarting with previous code..."
    cd "${APP_PATH}" && chmod +x deploy.sh && bash deploy.sh
    echo "  ✅ Previous version back online"
ROLLBACK
  echo ""
  echo "========================================"
  echo " 🔄 Auto Rollback สำเร็จ — กลับเวอร์ชันก่อนหน้าแล้ว"
  echo " 🌐 App: http://${SERVER_HOST}:3000"
  echo "========================================"
  exit 1
fi
