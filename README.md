# Water Ordering System

ระบบสั่งซื้อน้ำดื่มภายในหน่วยงาน รองรับการจัดการสมาชิกและ PIN, รอบสั่งซื้อ, สินค้า, การชำระเงิน, สลิป, ใบเสร็จ และเครื่องมือสำหรับผู้ดูแลระบบ

## เริ่มต้นใช้งาน

ต้องใช้ Node.js 22.12 ขึ้นไปและ npm:

```bash
npm ci --include=dev
cp .env.example .env
# กำหนด JWT_SECRET ใน .env ก่อนใช้งานจริง
npx prisma generate
npx prisma migrate deploy
npx tsx prisma/seed-admin.ts
npm run dev
```

เปิด `http://localhost:3000` สำหรับระบบ และ `http://localhost:3000/admin/login` สำหรับผู้ดูแลระบบ

การ seed ผู้ดูแลเริ่มต้นจะสร้างบัญชี `admin` โดยใช้รหัสผ่านที่กำหนดในสคริปต์ ให้ตรวจสอบและเปลี่ยนรหัสผ่านก่อนใช้จริง แล้วอย่ารัน seed ซ้ำโดยไม่ตั้งใจ เพราะสคริปต์จะตั้งรหัสผ่านบัญชีนี้ใหม่

## เอกสาร

- [คู่มือติดตั้งและ deploy](./DEPLOYMENT.md)
- [โครงสร้างระบบและคู่มือผู้ดูแล](./docs/SYSTEM_GUIDE.md)
- [คู่มือทดสอบ](./TESTING_GUIDE.md)
- [คู่มือ deploy ฉบับย่อ / ลิงก์เดิม](./README_DEPLOY.md)

## เทคโนโลยีหลัก

Next.js App Router, React, TypeScript, Prisma ORM, SQLite และ Docker Compose

ระบบพื้นฐานไม่ต้องใช้บริการ AI ภายนอก ค่า AI อาจเกิดขึ้นได้เมื่อกำหนดค่า provider ภายนอกเพื่อวิเคราะห์สลิปหรือใช้งานความสามารถ AI; ดูคำแนะนำการตั้งค่าแบบไม่เพิ่มค่าบริการใน [คู่มือระบบ](./docs/SYSTEM_GUIDE.md#การตั้งค่า-ai-และค่าใช้จ่าย).
