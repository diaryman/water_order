# ภาพรวมระบบและคู่มือผู้ดูแล

เอกสารนี้อธิบายองค์ประกอบหลักของ Water Ordering System, วิธีที่ข้อมูลไหลผ่านระบบ, ขอบเขตการยืนยันตัวตน และแนวทางดูแลข้อมูลจริง

## 1. ภาพรวมสถาปัตยกรรม

```text
เว็บเบราว์เซอร์
   │
   ▼
Next.js App Router
   ├── React pages/components
   ├── Server Actions ─────┐
   └── Route Handlers ─────┤
                           ▼
                       Prisma ORM
                           │
                           ▼
                   SQLite: prisma/dev.db

ไฟล์รูป/สลิป ────────────► public/uploads/

ทางเลือก: AI provider สำหรับอ่าน/วิเคราะห์สลิปและ chatbot
```

ระบบเป็น Next.js application แบบ full-stack ในโปรเจกต์เดียว ใช้ Server Components/Client Components สำหรับหน้าเว็บ, Server Actions สำหรับการอ่านและแก้ไขข้อมูลส่วนใหญ่ และ Route Handlers สำหรับการอัปโหลด/ส่งสลิป, QR, PDF และ backup ไม่ต้องติดตั้ง backend หรือ database server แยก

### เทคโนโลยีหลัก

| ส่วน | เทคโนโลยี |
|---|---|
| Web framework | Next.js 15 App Router |
| UI | React, TypeScript, Bootstrap 5 และ CSS ของโปรเจกต์ |
| Database | SQLite ผ่าน Prisma ORM |
| Authentication | JWT session ใน HttpOnly cookies |
| Password/PIN hashing | bcryptjs |
| Production container | Docker multi-stage build และ Next.js standalone output |
| Upload storage | ไฟล์ใน `public/uploads/` |

### โครงสร้างไดเรกทอรี

| Path | หน้าที่ |
|---|---|
| `app/` | หน้าเว็บ, Server Actions, API Route Handlers และ React components |
| `app/admin/` | หน้าจัดการระบบ, Server Actions สำหรับผู้ดูแล และ settings |
| `app/order/`, `app/my-orders/` | สั่งซื้อและดูรายการของสมาชิก |
| `app/api/` | endpoints สำหรับ backup, QR, สลิป และใบเสร็จ |
| `app/member-auth-actions.ts` | เข้าสู่ระบบ/เปลี่ยน PIN และออก PIN ตั้งต้น |
| `lib/` | Prisma client, auth, validation, AI settings, QR และ utility |
| `prisma/schema.prisma` | schema ของ SQLite และความสัมพันธ์ข้อมูล |
| `prisma/migrations/` | migrations ที่ใช้กับฐานข้อมูล |
| `prisma/seed-admin.ts` | สร้างบัญชีผู้ดูแลเริ่มต้น |
| `prisma/seed.ts` | เติมข้อมูลตัวอย่างสำหรับพัฒนา |
| `public/uploads/` | ที่เก็บไฟล์สลิปและรูปที่ผู้ใช้ส่ง |
| `docs/` | คู่มือระบบฉบับนี้ |

## 2. ส่วนงานและหน้าใช้งาน

### สมาชิก

- `/` — หน้าหลักและข้อมูลรอบสั่งซื้อ
- `/order` — เลือกสินค้าและส่งคำสั่งซื้อเมื่อรอบเปิด
- `/my-orders` — ดูสถานะและประวัติคำสั่งซื้อของตนเอง
- `/receipt/[id]` — หน้าตรวจสอบใบเสร็จ

สมาชิกต้องยืนยัน PIN ก่อนเข้าถึงการทำรายการส่วนตัว ระบบตรวจเจ้าของคำสั่งซื้อฝั่งเซิร์ฟเวอร์ ไม่เชื่อ `memberId`, ราคา หรือยอดรวมที่ส่งมาจากเบราว์เซอร์โดยตรง

### ผู้ดูแล

- `/admin/login` — เข้าสู่ระบบผู้ดูแล
- `/admin/dashboard` — ภาพรวมคำสั่งซื้อและงานที่รอดำเนินการ
- `/admin/orders` — ตรวจสลิปและจัดการสถานะคำสั่งซื้อ
- `/admin/rounds` — สร้างรอบและเปิด/ปิดรับคำสั่งซื้อ
- `/admin/products`, `/admin/payments` — จัดการสินค้าและช่องทางชำระเงิน
- `/admin/members` — จัดการสมาชิก/กลุ่มงาน, PIN ตั้งต้น และ PIN เริ่มต้นร่วมกัน
- `/admin/settings` — ตั้งค่าหน่วยงาน, PromptPay, AI, ประกาศ, หน้าตา, บัญชีผู้ดูแล และ backup
- `/admin/history`, `/admin/logs` — ประวัติและ audit logs

หน้า `/admin/*` ถูกกรองด้วย middleware และการเรียก Server Actions ที่เปลี่ยนข้อมูลจะตรวจ `requireAdmin()` ซ้ำฝั่งเซิร์ฟเวอร์

## 3. โครงสร้างข้อมูล

Prisma models หลักใน `prisma/schema.prisma`:

| Model | ข้อมูล |
|---|---|
| `Group` | กลุ่มงานของสมาชิก |
| `Member` | สมาชิก, hash PIN, วันเปลี่ยน PIN และสถานะบังคับเปลี่ยน |
| `Product` | รายการสินค้า ราคา ประเภท และสถานะเปิดขาย |
| `PaymentMethod` | ช่องทางรับชำระเงิน |
| `OrderRound` | รอบสั่งซื้อและสถานะเปิดรับ |
| `Order` | เจ้าของออเดอร์ ยอดรวม สถานะ และรอบที่สั่ง |
| `OrderItem` | สินค้า จำนวน และราคาที่บันทึกในออเดอร์ |
| `SlipRecord` | ไฟล์สลิป ข้อมูล QR/ธุรกรรม และเวลาที่บันทึก |
| `Admin` | บัญชีผู้ดูแลและ password hash |
| `AuditLog` | เหตุการณ์สำคัญและ IP ที่เกี่ยวข้อง |
| `SiteSetting` | ค่าตั้งค่าหน่วยงาน, PromptPay, AI, ประกาศ และหน้าตา |
| `Notification` | การแจ้งเตือนงานผู้ดูแล |
| `OrderStatusHistory` | ประวัติการเปลี่ยนสถานะพร้อมเหตุผล |
| `SavedFilter` | ตัวกรองรายการออเดอร์ที่ผู้ดูแลบันทึกไว้ |

ความสัมพันธ์หลัก: กลุ่มงานมีสมาชิก, สมาชิกมีหลายออเดอร์, ออเดอร์มีหลายรายการสินค้าและสลิป และเก็บประวัติสถานะแยกจากตัวออเดอร์

## 4. Flow คำสั่งซื้อและชำระเงิน

1. ผู้ดูแลสร้างรอบและเปิดรับคำสั่งซื้อ
2. สมาชิกเลือกกลุ่ม/ชื่อและยืนยันตัวตน จากนั้นเลือกสินค้าที่เปิดขาย
3. เซิร์ฟเวอร์ตรวจ PIN session, รอบที่เปิด, สินค้าและจำนวน แล้วคำนวณยอดจากราคาฐานข้อมูล
4. ระบบสร้าง PromptPay QR หรือรับไฟล์สลิป โดยอ่านข้อมูล QR/ตรวจสลิปตามการตั้งค่า AI
5. สถานะหลัก:
   - `PENDING` — สร้างออเดอร์แล้ว ยังไม่มีการยืนยันชำระ
   - `SLIP_REVIEW` — มีสลิปที่ต้องให้ผู้ดูแลตรวจ
   - `PAID` — ยืนยันการชำระแล้ว
   - `COMPLETED` — ดำเนินการ/รับสินค้าเสร็จแล้ว
   - `CANCELLED` — ยกเลิก
6. ผู้ดูแลตรวจสอบและเปลี่ยนสถานะ ระบบบันทึก `OrderStatusHistory` และแจ้งเตือน
7. สมาชิกดาวน์โหลดใบเสร็จได้เมื่อคำสั่งซื้อเป็น `PAID` หรือ `COMPLETED` เท่านั้น

เมื่อปิด AI ในฟอร์มสั่งซื้อปกติ สลิปจะถูกส่งให้ผู้ดูแลตรวจแทนการยืนยันอัตโนมัติ หาก provider ขัดข้อง ผู้ใช้ต้องตรวจข้อความตอบกลับและติดตามออเดอร์ในหน้าผู้ดูแลเสมอ ระบบจะไม่ถือว่าการวิเคราะห์ที่ล้มเหลวเป็นหลักฐานว่าชำระเงินแล้ว

## 5. Authentication และ PIN

### ผู้ดูแล

- Cookie ชื่อ `admin_session`, เป็น HttpOnly และหมดอายุภายใน 24 ชั่วโมง
- รหัสผ่านผู้ดูแลเก็บเป็น bcrypt hash
- Seed เริ่มต้นใช้ชื่อ `admin` และรหัสผ่านที่กำหนดในสคริปต์; ตรวจสอบ/กำหนดรหัสผ่านใหม่ก่อน deploy และเปลี่ยนทันทีหลังเข้าสู่ระบบ
- การรัน `prisma/seed-admin.ts` ซ้ำจะตั้งรหัสผ่านบัญชี `admin` กลับเป็นค่าในสคริปต์

### สมาชิก

- PIN ส่วนตัวเป็นตัวเลข 6 หลักและเก็บเป็น bcrypt hash
- PIN ตั้งต้นรายบุคคลเป็นรหัส 8 หลัก ไม่ซ้ำ ใช้ครั้งเดียวและหมดอายุใน 24 ชั่วโมง
- session สมาชิกมีอายุ 7 วัน; การ reset/เปลี่ยน PIN จะ invalidate session เดิม
- เมื่อ `pinMustChange` เป็นจริง เซิร์ฟเวอร์ไม่ยอมรับ session ปกติจนกว่าจะตั้ง PIN ส่วนตัวใหม่สำเร็จ
- ผู้ดูแลอาจเลือกตั้ง PIN เริ่มต้นร่วมกัน (หน้าแอดมินแสดงค่าเริ่มต้นและให้แก้ไขได้) และบังคับเปลี่ยน PIN ก่อนเข้าใช้งานได้

**ความเสี่ยงของ PIN ร่วม:** ก่อนเจ้าของบัญชีเปลี่ยน PIN คนที่รู้รหัสร่วมสามารถเลือกชื่อสมาชิกคนอื่นและตั้ง PIN แทนได้ ควรใช้เฉพาะเครือข่ายภายในที่จำกัดผู้ใช้ และแจ้งให้ทุกคนเปลี่ยนทันที หากต้องการลดความเสี่ยง ให้ใช้รหัสตั้งต้นไม่ซ้ำรายบุคคล

## 6. API Route Handlers ที่สำคัญ

| Endpoint | Method | หน้าที่/การตรวจสิทธิ์ |
|---|---|---|
| `/api/payment/qr` | GET | สร้าง PromptPay QR; การขอจาก `orderId` ตรวจ session และเจ้าของออเดอร์ |
| `/api/orders/submit-slip` | POST | รับข้อมูลสลิป ตรวจ session, เจ้าของออเดอร์, สถานะ และการใช้สลิปซ้ำ |
| `/api/receipts/[id]` | GET | สร้าง PDF ใบเสร็จ; ตรวจเจ้าของและสถานะชำระเงิน |
| `/api/admin/backup` | GET | ดาวน์โหลดไฟล์ SQLite; ต้องเป็นผู้ดูแลและมี rate limit |
| `/uploads/[filename]` | GET | ส่งคืนไฟล์ในพื้นที่ upload ตาม route ของ Next.js |

การแก้ไขข้อมูลทั่วไปและการตรวจสอบสิทธิ์ส่วนใหญ่ทำผ่าน Server Actions ใน `app/actions.ts`, `app/admin/actions.ts` และไฟล์ action ที่เกี่ยวข้อง

## 7. ไฟล์ถาวรและ backup

Docker Compose mount สอง path จาก host:

- `./prisma` → `/app/prisma` — รวม `dev.db` และไฟล์ migration
- `./public/uploads` → `/app/public/uploads` — รูปสลิปและไฟล์อัปโหลด

หาก container ถูกสร้างใหม่ ข้อมูลจะอยู่บน host ต่อไปตราบเท่าที่ไม่ลบสองโฟลเดอร์นี้ อย่า commit ไฟล์ฐานข้อมูล, รูปผู้ใช้ หรือ backup

หน้าดาวน์โหลด backup ส่งเฉพาะ SQLite ไม่รวมรูปใน `public/uploads/` สำหรับ backup ที่สอดคล้องกันให้หยุดแอปแล้วคัดลอกฐานข้อมูลและ uploads ในช่วงเวลาเดียวกัน ดู [ขั้นตอน backup/restore](../DEPLOYMENT.md#6-สำรองและกู้คืนข้อมูล)

## 8. การตั้งค่า AI และค่าใช้จ่าย

ระบบให้เลือก provider ตรวจสลิปได้จากหน้า **ผู้ดูแลระบบ → ตั้งค่า → AI**:

- **Gemini** — ต้องใช้ API key จาก provider; มี free tier ตามเงื่อนไขผู้ให้บริการ แต่ quota/ราคาอาจเปลี่ยนได้
- **Ollama / OpenAI-compatible endpoint** — ใช้ inference server ที่หน่วยงานดูแลเองได้ เช่น Ollama ใน LAN; ไม่ต้องส่งภาพไป provider ภายนอก แต่ต้องมีเครื่องและทรัพยากรสำหรับโมเดล
- **Typhoon** — ต้องกำหนด `TYPHOON_API_KEY`; ตรวจสอบราคาและเงื่อนไขกับผู้ให้บริการก่อนเปิดใช้งาน

การสั่งซื้อ, QR และการตรวจสลิปโดยผู้ดูแลไม่จำเป็นต้องเรียกบริการ AI ภายนอก หากต้องการไม่ให้มีค่าบริการเพิ่ม ให้ปิด slip verification หรือชี้ไปยัง endpoint ภายในที่มีอยู่แล้ว แล้วให้ผู้ดูแลตรวจสลิปเอง ระบบยังเก็บสลิปและส่งเข้า `SLIP_REVIEW` ได้

ค่า `AUTO_APPROVE_SLIPS` ควรเป็น `false` จนกว่าจะทดสอบครบทั้งยอดเงิน ผู้รับเงิน และการป้องกันสลิปซ้ำ การเปิดค่านี้ไม่ได้แทนการตรวจสอบ provider และความถูกต้องของข้อมูลบัญชีผู้รับ

## 9. ข้อแนะนำความปลอดภัยและข้อมูลส่วนบุคคล

- จำกัดระบบไว้ใน LAN/VPN หรือใช้ reverse proxy ที่เปิด HTTPS และจำกัดผู้เข้าถึง; หลีกเลี่ยงการเปิด port 3000 สู่ Internet โดยตรง
- ตั้ง `JWT_SECRET` แบบสุ่มอย่างน้อย 32 ตัวอักษรใน production เก็บนอก Git และใช้ค่าเฉพาะระบบ
- เปลี่ยนรหัสผ่าน `admin` หลัง seed; สร้างบัญชีผู้ดูแลแยกตามบุคคลและลบบัญชีที่ไม่ใช้
- จำกัดสิทธิ์เขียน `prisma/` และ `public/uploads/` เฉพาะ service account; ไม่ใช้ permission `777`
- จำกัดผู้เข้าถึง backup เพราะอาจมีข้อมูลสมาชิก, ออเดอร์, audit logs, hashes และ API keys ที่ตั้งค่าไว้
- หากมีการเปลี่ยนแปลง schema ให้ใช้ Prisma migrations และสำรองข้อมูลก่อนเสมอ
- ตรวจสอบ firewall, reverse proxy และ `X-Forwarded-Proto` ให้ถูกต้องเมื่อใช้ HTTPS

## 10. ตรวจสอบและทดสอบ

```bash
npx prisma validate
npx prisma migrate status
npm test
npx tsc --noEmit
npm run lint
npm run build
```

คู่มือทดสอบหน้าเว็บและ smoke test อยู่ใน [TESTING_GUIDE.md](../TESTING_GUIDE.md)
