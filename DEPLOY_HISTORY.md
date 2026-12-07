# ประวัติการปรับปรุงและ Deploy ระบบ

ไฟล์นี้ใช้บันทึกการเปลี่ยนแปลงสำคัญของระบบ เพื่อให้ตรวจสอบย้อนหลังและค้นหาจุด Rollback ได้ง่าย

## 2026-10-05 — Hotfix Admin และสถานะหน้า Order

### ปัญหาที่พบ

- รหัสผ่านบัญชี `admin` ไม่ตรงกับ `Admin1234`
- ฐานข้อมูลมีรอบสั่งน้ำที่เปิดอยู่ แต่หน้า `/order` แสดงข้อความปิดรับออเดอร์ เพราะหน้าถูก Static Render ตอน Build

### การแก้ไข

- ตั้งรหัสผ่านบัญชี `admin` เป็น `Admin1234` ตามการยืนยันของผู้ดูแลระบบ
- เพิ่ม `dynamic = 'force-dynamic'` ใน `app/order/layout.tsx` เพื่อให้หน้า Order อ่าน `isAcceptingOrders` ล่าสุดจากฐานข้อมูลทุกครั้ง
- สำรองไฟล์เดิมไว้ที่ `/home/ckan/wateroder/backups/hotfix_order_dynamic_20261005`

### ผลการทดสอบ

- หน้า Admin Login: HTTP 200
- หน้า Order: HTTP 200
- หน้า Order แสดงสถานะเปิดรับออเดอร์จากรอบปัจจุบัน
- Container ทำงานต่อเนื่องหลัง Build และ Restart

## 2026-10-05 — Deploy เวอร์ชัน 20261005_2115

### ขอบเขตงาน

- ปรับ UX หน้า Order ให้ค้นหาชื่อผู้รับน้ำได้
- รองรับการสั่งให้บุคคลอื่น โดยแสดงชื่อผู้รับชัดเจนทุกขั้นตอน
- คงรูปแบบผู้ใช้ภายในไม่ต้อง Login
- ตรวจสอบสินค้า ราคา และยอดรวมจากฝั่ง Server
- บังคับคำสั่งซื้อใหม่ให้เริ่มที่สถานะ `PENDING`
- จำกัดจำนวนสินค้าต่อรายการไม่เกิน 100
- ตรวจสอบไฟล์อัปโหลดเฉพาะ JPG, PNG และ WebP ขนาดไม่เกิน 5 MB
- ปิดการอนุมัติสลิปอัตโนมัติชั่วคราว ให้เข้าสถานะตรวจสอบก่อน

### ไฟล์/ส่วนสำคัญที่แก้ไข

- `app/actions.ts`
- `app/order/page.tsx`
- `app/admin/actions.ts`
- `app/api/orders/submit-slip/route.ts`
- รวมถึงไฟล์ UI และฟีเจอร์อื่นที่อยู่ในแพ็กเกจ Deploy รอบนี้

### ตำแหน่งระบบบน Server

- Host: `10.10.10.75`
- Project: `/home/ckan/wateroder/water_order`
- Port: `3000`
- Container: `water-ordering-system`
- Active release: `/home/ckan/wateroder/active_release.txt`

### Backup ก่อน Deploy

- Backup directory: `/home/ckan/wateroder/backups/20261005_2115`
- Code snapshot: `code.tar.gz`
- Database: `dev.db`
- Uploads: `uploads/`
- Environment: `env`
- Previous code release: `/home/ckan/wateroder/releases/20261005_2115_previous`

### ผลการทดสอบ

- TypeScript: ผ่าน
- ESLint: ผ่าน
- Next.js production build: ผ่าน
- หน้า Home: HTTP 200
- หน้า Order: HTTP 200
- Container: ทำงานปกติ
- หลัง Restart: ไม่พบ Database Error ใน logs ล่าสุด

### หมายเหตุ

ระหว่าง Deploy พบสิทธิ์ไฟล์ SQLite ไม่ตรงกับ UID ใน Container จึงปรับ owner/permission เฉพาะโฟลเดอร์ `prisma` และ `public/uploads` แล้ว Restart ระบบ จากนั้นทดสอบซ้ำผ่านเรียบร้อย

### Rollback

เวอร์ชันเดิมและข้อมูลก่อน Deploy ยังเก็บไว้ตามตำแหน่ง Backup ด้านบน สามารถใช้ release `20261005_2115_previous` และกู้คืน `dev.db` จาก Backup ชุดเดียวกันได้
