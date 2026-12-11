# คู่มือ Deploy ฉบับย่อ

เอกสารนี้คงไว้สำหรับลิงก์เดิม หากพบคำสั่งที่ต่างกัน ให้ยึดคู่มือฉบับปัจจุบัน:

- [ติดตั้ง, อัปเดต, backup/restore และแก้ปัญหา](./DEPLOYMENT.md)
- [โครงสร้างระบบและแนวทางผู้ดูแล](./docs/SYSTEM_GUIDE.md)
- [ตัวอย่าง environment variables](./.env.example)

Quick reference สำหรับ Docker:

```bash
cp .env.example .env
# กำหนด JWT_SECRET ใน .env
npm ci --include=dev
npx prisma generate
npx prisma migrate deploy
npx tsx prisma/seed-admin.ts
mkdir -p prisma public/uploads
sudo chown -R 1001:1001 prisma public/uploads
sudo chmod -R u+rwX,g+rwX prisma public/uploads
docker compose up -d --build app
```

คำสั่ง migration และ seed ต้องรันจากเครื่อง host ที่ติดตั้ง Node.js 22.12 ขึ้นไปและ dependencies แล้ว ตัว production image ไม่ได้รวม Prisma CLI หรือ `tsx`

บัญชี seed เริ่มต้นคือ `admin` โดยใช้รหัสผ่านที่กำหนดในสคริปต์; เปลี่ยนรหัสผ่านทันที และอย่ารัน seed ซ้ำโดยไม่ตั้งใจ เพราะสคริปต์จะตั้งรหัสผ่านกลับเป็นค่าในสคริปต์
