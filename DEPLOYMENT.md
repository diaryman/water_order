# คู่มือติดตั้งและดูแลระบบ

เอกสารนี้เป็นคู่มือปัจจุบันสำหรับติดตั้งระบบบนเครื่องพัฒนาและเซิร์ฟเวอร์ภายในองค์กร โดยแนะนำให้ใช้ Docker สำหรับรันเว็บ แต่ใช้ Node.js บนเครื่องผู้ดูแลสำหรับ Prisma migrations และการ seed ครั้งแรก เพราะ production image เป็น standalone และไม่ได้รวม Prisma CLI/tsx

## 1. สิ่งที่ต้องเตรียม

- Git
- Node.js 22.12 ขึ้นไปและ npm สำหรับเตรียมฐานข้อมูล, migrations และ seed
- Docker Engine และ Docker Compose plugin สำหรับ deploy แบบ container
- พื้นที่จัดเก็บถาวรและสิทธิ์เขียนสำหรับ `prisma/` และ `public/uploads/`
- เปิดพอร์ต TCP 3000 เฉพาะเครือข่ายที่ต้องการใช้งาน

ระบบหลักใช้ SQLite และไม่ต้องมี database server แยก การวิเคราะห์สลิปและฟังก์ชัน chatbot ที่ใช้ AI เป็นตัวเลือก ไม่จำเป็นต่อการติดตั้งเว็บ

Docker build ใช้ dependencies ตาม `package-lock.json` และการตั้งค่า npm ใน `.npmrc`; ไม่ส่ง `.env`, ฐานข้อมูล, backup หรือไฟล์ uploads ในเครื่องเข้า build context ต้องเตรียมฐานข้อมูลและโฟลเดอร์ persistent บน host ตามขั้นตอนด้านล่าง

## 2. ติดตั้งใหม่ด้วย Docker

### 2.1 ดาวน์โหลดโค้ดและตั้งค่าความลับ

```bash
git clone https://github.com/diaryman/water_order.git
cd water_order
cp .env.example .env
openssl rand -base64 48
```

นำค่า secret ที่สร้างได้ไปใส่ใน `JWT_SECRET` ของ `.env` ห้ามใช้ค่าเดิมร่วมกันหลายระบบ ห้ามเผยแพร่หรือ commit `.env` และอย่าเปลี่ยน `JWT_SECRET` หลัง deploy โดยไม่จำเป็น เพราะ session ที่ออกไว้จะใช้ไม่ได้

กำหนด `DATABASE_URL=file:./dev.db` สำหรับคำสั่ง Prisma ที่รันบนเครื่อง host ใน Docker Compose แอปจะใช้ฐานข้อมูลใน container ที่ `/app/prisma/dev.db` ผ่านค่าที่กำหนดใน `docker-compose.yml`

### 2.2 ติดตั้ง dependencies และสร้างฐานข้อมูล

รันจาก root ของโปรเจกต์:

```bash
npm ci --include=dev
npx prisma generate
npx prisma migrate deploy
npx tsx prisma/seed-admin.ts
```

คำสั่ง migration สร้างตารางจากไฟล์ใน `prisma/migrations/` โดยไม่ลบข้อมูลเดิม

`seed-admin.ts` สร้างหรืออัปเดตรหัสผ่านบัญชี `admin` โดยใช้ค่าที่ระบุในสคริปต์ ดังนั้น:

- ก่อน deploy จริง ให้ตรวจสอบและกำหนดรหัสผ่านในสคริปต์บนเครื่องที่เชื่อถือได้
- ใช้เฉพาะการติดตั้งใหม่ หรือเมื่อตั้งใจรีเซ็ตรหัสผ่านบัญชี `admin`
- เปลี่ยนรหัสผ่านทันทีหลังเข้าสู่ระบบครั้งแรก
- อย่ารันซ้ำเพื่อ “ตรวจสอบ” เพราะจะตั้งรหัสผ่าน `admin` กลับเป็นค่าในสคริปต์

ถ้าต้องการข้อมูลตัวอย่างสำหรับพัฒนาเท่านั้น ให้รัน `npx tsx prisma/seed.ts` หลัง migration สคริปต์นี้เพิ่มกลุ่ม สมาชิก สินค้า และบัญชีรับชำระตัวอย่าง และไม่ควรรันซ้ำหรือใช้เป็นข้อมูลจริง

### 2.3 เตรียมสิทธิ์และเริ่มแอป

Container ทำงานด้วย UID `1001` ให้สร้างโฟลเดอร์ persistent และให้สิทธิ์เฉพาะที่จำเป็นก่อนเริ่ม:

```bash
mkdir -p prisma public/uploads
sudo chown -R 1001:1001 prisma public/uploads
sudo chmod -R u+rwX,g+rwX prisma public/uploads
docker compose up -d --build app
docker compose ps
docker compose logs -f app
```

ไม่แนะนำ `chmod -R 777` เพราะเปิดสิทธิ์เขียนให้ทุกบัญชีในเครื่อง หากใช้ Docker Desktop บน Windows/macOS ให้ตรวจสิทธิ์ file sharing ของ Docker Desktop แทนการเปิดสิทธิ์แบบกว้าง

เปิด:

- ระบบสมาชิก: `http://SERVER-IP:3000`
- เข้าสู่ระบบผู้ดูแล: `http://SERVER-IP:3000/admin/login`

การติดตั้งผ่าน PowerShell ใช้คำสั่ง `docker compose` ชุดเดียวกันได้ แต่ขั้นตอน `npm ci` และ Prisma CLI ต้องใช้ Node.js/npm บนเครื่อง host

## 3. ติดตั้งเพื่อพัฒนาโดยไม่ใช้ Docker

```bash
git clone https://github.com/diaryman/water_order.git
cd water_order
npm ci --include=dev
cp .env.example .env
```

ตั้งค่า `DATABASE_URL=file:./dev.db` และกำหนด `JWT_SECRET` ใน `.env` จากนั้น:

```bash
npx prisma generate
npx prisma migrate deploy
npx tsx prisma/seed-admin.ts
npm run dev
```

สำหรับข้อมูลตัวอย่าง ใช้ `npx tsx prisma/seed.ts` เฉพาะฐานข้อมูลพัฒนาใหม่เท่านั้น คำสั่ง `npm run dev` ใช้สำหรับ development; การรันแบบ Node.js production ให้ใช้:

```bash
npm run build
npm start
```

## 4. การตั้งค่าแวดล้อม

ดูตัวอย่างตัวแปรใน [.env.example](./.env.example):

| ตัวแปร | ใช้ทำอะไร | จำเป็นหรือไม่ |
|---|---|---|
| `DATABASE_URL` | URL ของ SQLite; host ใช้ `file:./dev.db` | จำเป็นสำหรับ Prisma |
| `JWT_SECRET` | ลงลายเซ็น session ของผู้ดูแลและสมาชิก | บังคับใน Docker; production ต้องยาวอย่างน้อย 32 ตัวอักษร |
| `OPENAI_API_KEY`, `OPENAI_BASE_URL` | กำหนด endpoint ที่ chatbot ใช้ | ไม่จำเป็น |
| `TYPHOON_API_KEY`, `TYPHOON_BASE_URL` | เชื่อม Typhoon OCR/chat | ไม่จำเป็น |
| `TYPHOON_OCR_MODEL`, `TYPHOON_CHAT_MODEL` | เลือกโมเดล Typhoon | ไม่จำเป็น |
| `AUTO_APPROVE_SLIPS` | เปิดอนุมัติสลิปอัตโนมัติเมื่อผลตรวจสอบที่เซิร์ฟเวอร์ลงลายเซ็นผ่านเงื่อนไข | ค่าเริ่มต้นควรเป็น `false` |

การตั้งค่า AI สำหรับตรวจสลิปยังทำได้จาก **ผู้ดูแลระบบ → ตั้งค่า → AI** และเก็บในฐานข้อมูล `SiteSetting` ส่วนค่าคีย์ที่กรอกในหน้าเว็บถูกเก็บเป็นค่าฐานข้อมูล ไม่ใช่ไฟล์ secret manager จึงต้องจำกัดสิทธิ์เข้าถึงไฟล์ฐานข้อมูลและ backup

## 5. อัปเดตระบบ

สำรองฐานข้อมูลและไฟล์อัปโหลดก่อนทุกครั้ง จากนั้นใช้ Node.js/npm บนเครื่อง host สำหรับ migration:

```bash
docker compose stop app
git pull --ff-only
npm ci
npx prisma generate
npx prisma migrate status
npx prisma migrate deploy
sudo chown -R 1001:1001 prisma public/uploads
docker compose up -d --build app
docker compose logs --tail=100 app
```

ถ้า `migrate status` แสดง migration ที่ยังไม่ apply ให้ตรวจว่า `.env` ชี้ไปยังฐานข้อมูลเดียวกับ volume ของ Docker ก่อนดำเนินการ หากฐานข้อมูลเดิมสร้างด้วย `prisma db push` หรือ migration history ไม่ตรงกับไฟล์ใน repo ให้หยุดและสำรองข้อมูลก่อน อย่ารัน `db push`, ลบฐานข้อมูล หรือแก้ `_prisma_migrations` เพื่อแก้เฉพาะหน้า

## 6. สำรองและกู้คืนข้อมูล

ข้อมูลถาวรที่ต้องเก็บมีสองส่วน:

1. `prisma/dev.db` — สมาชิก, ออเดอร์, settings, ประวัติ, hash PIN และข้อมูลผู้ดูแล
2. `public/uploads/` — รูปสลิป, QR และไฟล์ที่อัปโหลด

หน้า **ผู้ดูแลระบบ → ตั้งค่า → สำรองฐานข้อมูล** ดาวน์โหลดไฟล์ `.tar.gz` ที่รวม snapshot SQLite และ `public/uploads/` ไว้ในชุดเดียว โดย snapshot ฐานข้อมูลใช้ SQLite `VACUUM INTO` จึงสำรองได้ขณะระบบทำงาน แนะนำให้ดาวน์โหลดช่วงที่มีการอัปโหลดไฟล์น้อย เพราะฐานข้อมูลและไฟล์ถูก snapshot ต่อเนื่องกัน ไม่ใช่ transaction ร่วมกัน

การกู้คืนต้องหยุดแอปและเก็บสำเนาชุดปัจจุบันไว้ก่อน:

```bash
docker compose stop app
mkdir -p /path/to/restore-check
tar -xzf /path/to/water-backup.tar.gz -C /path/to/restore-check
sqlite3 /path/to/restore-check/database.sqlite 'PRAGMA integrity_check;'
cp -p prisma/dev.db prisma/dev.db.pre-restore
cp -a public/uploads public/uploads.pre-restore
cp -p /path/to/restore-check/database.sqlite prisma/dev.db
cp -a /path/to/restore-check/uploads/. public/uploads/
sudo chown -R 1001:1001 prisma/dev.db public/uploads
docker compose start app
```

ก่อนทำขั้นตอนกู้คืน ให้ตรวจว่า `integrity_check` แสดง `ok` และใช้ archive ที่เชื่อถือได้เท่านั้น หากต้องการย้อนกลับ ให้หยุดแอปแล้วนำไฟล์ `*.pre-restore` กลับคืน การกู้คืนตัวอย่างนี้จะไม่ลบไฟล์อัปโหลดส่วนเกินที่เกิดหลัง backup

เก็บ backup ในที่ปลอดภัยและทดสอบการกู้คืนเป็นระยะ เพราะ backup มีข้อมูลส่วนบุคคล, สลิป และข้อมูลคำสั่งซื้อ

การกู้คืน: หยุดแอป, สำรองชุดปัจจุบันไว้ก่อน, แทนที่ `prisma/dev.db` และ `public/uploads/` ด้วยชุด backup เดียวกัน, คืนสิทธิ์ให้ UID `1001`, แล้วเริ่มแอปใหม่ อย่ากู้เฉพาะฐานข้อมูลหรือโฟลเดอร์รูปจากคนละเวลาโดยไม่ตรวจสอบ

## 7. คำสั่งดูแลระบบ

```bash
docker compose ps                     # สถานะ container
docker compose logs -f app            # ติดตาม log
docker compose restart app            # restart
docker compose stop app               # หยุด
docker compose start app              # เริ่ม
npx prisma migrate status             # ตรวจ migration จากเครื่อง host
```

ดูโครงสร้างระบบ, flow การใช้งาน, endpoints และแนวทางความปลอดภัยใน [คู่มือระบบ](./docs/SYSTEM_GUIDE.md).

## 8. แก้ปัญหาเบื้องต้น

### `JWT_SECRET must contain at least 32 characters`

กำหนด secret สุ่มอย่างน้อย 32 ตัวอักษรใน `.env` แล้วสร้าง container ใหม่ด้วย `docker compose up -d --build app`

### `The column ... does not exist` หรือ Prisma แจ้ง schema ไม่ตรง

หยุดแอป สำรองฐานข้อมูล ตรวจ `DATABASE_URL` และรัน `npx prisma migrate status` จาก root ของ repo ก่อนใช้ `npx prisma migrate deploy` ห้ามลบ `dev.db` หากเป็นฐานข้อมูลที่มีข้อมูลจริง

### `attempt to write a readonly database` หรือ upload ไม่สำเร็จ

ตรวจว่า `prisma/` และ `public/uploads/` เป็น volume ที่ mount ถูกต้อง และเขียนได้โดย UID `1001`:

```bash
sudo chown -R 1001:1001 prisma public/uploads
sudo chmod -R u+rwX,g+rwX prisma public/uploads
docker compose restart app
```

### เข้า `/admin/*` แล้วถูกส่งกลับหน้า login

ตรวจว่า login สำเร็จ, `JWT_SECRET` ไม่เปลี่ยนจากตอนออก session, เวลาเครื่องถูกต้อง และ reverse proxy ส่ง `X-Forwarded-Proto: https` เมื่อใช้งาน HTTPS

### ตรวจสลิปแล้วให้ผู้ดูแลตรวจเอง

ระบบสามารถรับสลิปและส่งเข้าคิวตรวจได้โดยไม่ใช้ AI ตรวจสอบ `slip_verify_enabled`, provider และ API endpoint ในหน้า AI settings หากไม่ต้องการค่าใช้จ่ายภายนอก ให้ปิด AI verification หรือใช้ endpoint ที่หน่วยงานดูแลเอง; รายละเอียดอยู่ใน [หัวข้อ AI และค่าใช้จ่าย](./docs/SYSTEM_GUIDE.md#การตั้งค่า-ai-และค่าใช้จ่าย).

## 9. ข้อควรระวังสำหรับ production

- อย่าเปิด port 3000 ออกอินเทอร์เน็ตโดยตรง ใช้เครือข่ายภายในหรือ reverse proxy ที่เปิด HTTPS และจำกัดผู้เข้าถึง
- ตั้งรหัสผ่านผู้ดูแลใหม่ทันทีหลัง seed และใช้บัญชีเฉพาะบุคคล
- ใช้ `JWT_SECRET` ที่สุ่มและเก็บเป็นความลับ
- ตั้ง `AUTO_APPROVE_SLIPS=false` จนกว่าจะทดสอบการตรวจสลิปครบถ้วน
- PIN เริ่มต้นร่วมกันสะดวกแต่มีความเสี่ยงสวมสิทธิ์ก่อนสมาชิกเปลี่ยน PIN; ใช้เฉพาะเครือข่ายภายในที่จำกัดผู้ใช้
- ห้าม commit `.env`, ฐานข้อมูล, ไฟล์ upload หรือ backup
