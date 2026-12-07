# รายการแก้ไขจากการรีวิวระบบ

วันที่ตรวจสอบ: 4 สิงหาคม 2026

> สถานะการตรวจสอบเบื้องต้น: `npm run lint` และ `npm run build` ผ่าน แต่ยังมีความเสี่ยงด้านความปลอดภัย ความถูกต้องของข้อมูล และการ deploy ตามรายการด้านล่าง

## P0 — ต้องแก้ทันที

- [ ] ยกเลิกและเปลี่ยน Typhoon API key ที่ถูกเปิดเผย
  - [x] ลบ key ที่ hardcode ออกจาก source และบังคับอ่านจาก environment แล้ว
  - [ ] เจ้าของระบบต้อง rotate/revoke key เดิมที่ผู้ให้บริการ (ต้องใช้สิทธิ์ภายนอกระบบ)
  - ตำแหน่ง: `app/chatbot-actions.ts:76`
  - ลบ API key ที่ hardcode ไว้ใน source code
  - บังคับอ่าน key จาก `TYPHOON_API_KEY` เท่านั้น และให้ระบบแจ้ง configuration error เมื่อไม่ได้ตั้งค่า
  - ตรวจสอบ Git history และ rotate/revoke key เดิม แม้ลบออกจากไฟล์ปัจจุบันแล้ว
  - เกณฑ์ตรวจรับ: ค้นหา repository แล้วไม่พบ key และ key เดิมใช้งานไม่ได้

- [ ] คำนวณราคาและยอดรวมใหม่ที่ฝั่ง server
  - ตำแหน่ง: `app/actions.ts:95-150`, `lib/schemas.ts:28-44`
  - รับจาก client เฉพาะ `productId` และ `quantity`
  - อ่านราคาและสถานะ `isAvailable` ล่าสุดจากฐานข้อมูล
  - คำนวณราคาต่อรายการและ `total` ภายใน server
  - ปฏิเสธ product ID ที่ไม่มีอยู่ สินค้าที่ปิดขาย และจำนวนที่เกินขอบเขตที่กำหนด
  - ใช้ transaction สำหรับการตรวจสอบและสร้างออเดอร์
  - เกณฑ์ตรวจรับ: การแก้ `price` หรือ `total` ใน request ไม่สามารถเปลี่ยนยอดที่บันทึกได้

- [ ] ห้าม client กำหนดสถานะการชำระเงินหรือผลตรวจสลิป
  - ตำแหน่ง: `app/actions.ts:119-127`, `app/chatbot-actions.ts:556-586`
  - นำ `status`, `forcedStatus`, `isCorrectRecipient` และผลตรวจที่ client ส่งมาออกจาก trust boundary
  - ให้ server เป็นผู้วิเคราะห์/อ่านผลตรวจที่จัดเก็บเอง แล้วกำหนดสถานะจากค่าที่เชื่อถือได้
  - จำกัดสถานะด้วย enum เช่น `PENDING`, `SLIP_REVIEW`, `PAID`, `COMPLETED`, `CANCELLED`
  - เกณฑ์ตรวจรับ: request ที่ปลอม `PAID` หรือผลตรวจสลิปไม่สามารถสร้างออเดอร์ชำระแล้วได้

## P1 — ความสำคัญสูง

- [ ] เพิ่ม migration ให้ตรงกับ Prisma schema ปัจจุบัน
  - ตำแหน่ง: `prisma/schema.prisma`, `prisma/migrations/`
  - เพิ่มคอลัมน์ `Order.transferInfo`
  - เพิ่มตาราง `SlipRecord`, `AuditLog` และ `SiteSetting`
  - ตรวจสอบ foreign keys และพฤติกรรม `onDelete` ให้ตรงกับการใช้งานจริง
  - ห้ามแก้ migration ที่ deploy ไปแล้ว ให้สร้าง migration ใหม่
  - เกณฑ์ตรวจรับ: `prisma migrate deploy` บนฐานข้อมูลเปล่าแล้วทุกหน้าและการสร้างออเดอร์ทำงานได้

- [ ] บังคับตรวจสิทธิ์ในทุก Admin Server Action
  - ตำแหน่งหลัก: `app/admin/actions.ts`, `app/admin/actions/*.ts`, `app/actions.ts:38-83`
  - สร้าง helper เช่น `requireAdmin()` ที่ verify JWT และตรวจว่า admin ยังมีอยู่ในฐานข้อมูล
  - เรียก helper ก่อนทุก action ที่อ่านข้อมูลลับหรือเปลี่ยนข้อมูล
  - ย้าย action จัดการรอบออกจาก public action module หรือเพิ่ม authorization ให้ครบ
  - ไม่พึ่ง middleware เป็น authorization เพียงชั้นเดียว
  - เกณฑ์ตรวจรับ: เรียก admin action โดยไม่มี session หรือใช้ token ปลอมแล้วได้ `Unauthorized` และข้อมูลไม่เปลี่ยน

- [ ] บังคับตั้งค่า JWT secret ที่ปลอดภัย
  - ตำแหน่ง: `middleware.ts:5`, `app/admin/actions.ts:11`, `docker-compose.yml:14`
  - ลบ fallback `default-secret-key-change-this-in-prod` และ `changeme`
  - ให้ application หยุดเริ่มทำงานเมื่อไม่มี `JWT_SECRET` หรือ secret สั้นเกินเกณฑ์
  - ตั้ง cookie `secure: true` ใน production
  - พิจารณาใส่ issuer/audience ใน JWT และตรวจค่าดังกล่าวตอน verify
  - เกณฑ์ตรวจรับ: deploy โดยไม่ตั้ง secret ต้องล้มเหลวอย่างชัดเจน และไม่สามารถ forge token ด้วยค่า default เดิมได้

- [ ] จำกัดและป้องกันการอัปโหลดไฟล์
  - ตำแหน่ง: `app/admin/actions.ts:635-655`, `app/uploads/[filename]/route.ts`
  - จำกัดขนาดไฟล์และชนิดไฟล์ที่อนุญาต เช่น JPEG, PNG และ WebP
  - ตรวจชนิดไฟล์จากเนื้อไฟล์จริง ไม่เชื่อเฉพาะชื่อหรือ MIME จาก browser
  - สุ่มชื่อไฟล์ด้วย UUID และไม่ใช้ชื่อเดิมจากผู้ใช้
  - เก็บสลิปไว้นอก `public/` และให้ route ที่ตรวจสิทธิ์เป็นผู้ส่งไฟล์
  - ป้องกัน path traversal ด้วยการตรวจชื่อไฟล์หรือใช้ ID ในฐานข้อมูล
  - เพิ่มการลบไฟล์ orphan ที่ไม่ได้ผูกกับออเดอร์
  - เกณฑ์ตรวจรับ: ไฟล์เกินขนาด/ผิดประเภทถูกปฏิเสธ และ URL สลิปเปิดไม่ได้หากไม่มีสิทธิ์

- [ ] นำฐานข้อมูลและสลิปจริงออกจาก Git
  - ไฟล์ที่ต้องตรวจ: `dev.db`, `dev.db.remote_backup`, `public/uploads/`
  - ตรวจว่าไฟล์มีข้อมูลจริงหรือข้อมูลส่วนบุคคลหรือไม่
  - สำรองในพื้นที่ปลอดภัยก่อนนำออกจาก Git หากยังจำเป็นต้องใช้
  - แก้ `.gitignore:44` ซึ่งมีตัวอักษร `\n` อยู่ใน pattern ให้เป็นบรรทัดจริงสำหรับ `*.db` และ `*.db-journal`
  - ใช้ history-rewrite เฉพาะเมื่อได้รับอนุมัติและประสานผู้ใช้ repository ทุกคนแล้ว
  - เกณฑ์ตรวจรับ: Git ไม่ track ฐานข้อมูลหรือไฟล์อัปโหลด และ checkout ใหม่ไม่มีข้อมูลจริงติดมาด้วย

## P2 — ความสำคัญปานกลาง

- [ ] ทำให้การแก้ไขออเดอร์เป็น transaction
  - ตำแหน่ง: `app/admin/actions.ts:592-617`
  - รวมการลบ `OrderItem`, อัปเดต `Order` และสร้าง `OrderItem` ใหม่ใน `prisma.$transaction`
  - ตรวจ input และคำนวณราคาใหม่จากฐานข้อมูลเช่นเดียวกับการสร้างออเดอร์
  - เกณฑ์ตรวจรับ: หากขั้นตอนใดล้มเหลว ข้อมูลออเดอร์และรายการสินค้าเดิมต้องไม่เปลี่ยน

- [ ] แก้กระบวนการลบออเดอร์และความสัมพันธ์
  - ตำแหน่ง: `app/admin/actions.ts:619-629`, `prisma/schema.prisma:75-85`
  - กำหนดว่าจะลบ `SlipRecord`, `Notification` และ `OrderStatusHistory` แบบ cascade, set null หรือเก็บประวัติ
  - ลบไฟล์สลิปที่เกี่ยวข้องเมื่อเหมาะสม
  - ครอบการลบข้อมูลทั้งหมดด้วย transaction
  - เกณฑ์ตรวจรับ: ลบออเดอร์ที่มีสลิปและประวัติได้ตามนโยบาย โดยไม่มี record หรือไฟล์ orphan

- [ ] ปรับปรุง rate limiting สำหรับหน้าเข้าสู่ระบบและ OCR
  - ตำแหน่ง: `lib/ratelimit.ts`, `app/admin/actions.ts:15-20`, `app/chatbot-actions.ts:479-550`
  - แยก IP แรกจาก `x-forwarded-for` และเชื่อ header เฉพาะเมื่อผ่าน trusted proxy
  - ใช้ shared store เช่น Redis เมื่อมีหลาย instance
  - จำกัดทั้งจำนวนครั้ง ขนาดไฟล์ และค่าใช้จ่าย OCR ต่อ IP/สมาชิก
  - เพิ่มการล้าง record หมดอายุเพื่อไม่ให้ Map โตไม่สิ้นสุด
  - เกณฑ์ตรวจรับ: ปลอม `x-forwarded-for` ไม่สามารถหลบ limit และ limit ทำงานเหมือนกันทุก instance

- [ ] ป้องกันการเปิดเผยข้อมูลออเดอร์และใบเสร็จ
  - ตำแหน่ง: `app/receipt/actions.ts`, `app/receipt/[id]/page.tsx`, `app/my-orders/page.tsx`
  - กำหนดนโยบายว่าใครสามารถดูออเดอร์ของสมาชิกแต่ละคนได้
  - ใช้ signed token, session หรือกลไกยืนยันตัวตน แทนการเข้าถึงด้วยเลข ID อย่างเดียว
  - หลีกเลี่ยงการคืนข้อมูลส่วนบุคคลเกินความจำเป็น
  - เกณฑ์ตรวจรับ: เปลี่ยนเลข order/member ID ใน URL หรือ request แล้วไม่สามารถดูข้อมูลของบุคคลอื่นได้

## P3 — คุณภาพและการบำรุงรักษา

- [ ] เพิ่ม automated tests
  - Unit tests: schema validation, การคำนวณราคา, การเปลี่ยนสถานะ และ rate limit
  - Integration tests: สร้าง/แก้/ลบออเดอร์, migration บนฐานข้อมูลใหม่ และ authorization ของ Server Actions
  - Security regression tests: ปลอมราคา, ปลอม `PAID`, อัปโหลดไฟล์ผิดประเภท และเข้าถึงใบเสร็จของผู้อื่น
  - เกณฑ์ตรวจรับ: test suite รันใน CI และบล็อก merge เมื่อไม่ผ่าน

- [x] เปิดใช้ Next.js ESLint plugin ให้ถูกต้อง
  - ตำแหน่ง: `eslint.config.mjs`
  - แก้ warning `The Next.js plugin was not detected in your ESLint configuration`
  - เกณฑ์ตรวจรับ: `npm run lint` และ `npm run build` ผ่านโดยไม่มี warning นี้

- [ ] เพิ่ม validation ให้ทุก mutation
  - ครอบคลุมการแก้ชื่อกลุ่ม/สมาชิก ราคา วิธีชำระเงิน รอบสั่งซื้อ สถานะ และ AI settings
  - trim ข้อความ จำกัดความยาว และใช้ enum สำหรับค่าที่มีชุดตายตัว
  - เกณฑ์ตรวจรับ: input ว่าง, ยาวเกิน, `NaN`, `Infinity`, ID ผิด และสถานะนอก enum ถูกปฏิเสธอย่างสม่ำเสมอ

## ลำดับดำเนินงานที่แนะนำ

1. Rotate API key และหยุดรับสถานะ/ราคาจาก client
2. เพิ่ม authorization และบังคับ JWT secret
3. สร้าง migration ที่ขาด แล้วทดสอบ fresh deployment
4. ปิดช่องโหว่อัปโหลดและนำข้อมูลจริงออกจาก Git
5. แก้ transaction/การลบข้อมูล
6. เพิ่ม tests และเก็บงานคุณภาพระดับ P3

## UX/UI — ดำเนินการแล้วในรอบนี้

- [x] แก้ป้าย “เปิดรับ” ให้ใช้ `isAcceptingOrders` ตรงกับสถานะรับออเดอร์จริง
- [x] เก็บและกู้คืน draft ของ checkout (ขั้นตอน ตะกร้า และสลิปที่อัปโหลดแล้ว) พร้อมปุ่มเริ่มใหม่
- [x] เพิ่มมุมมองการ์ดสำหรับรายการคำสั่งซื้อบนมือถือ
- [x] ซ่อนและแยกโหลด chatbot ออกจากหน้าแอดมิน/งานพิมพ์
- [x] เพิ่ม accessible name, live region, safe focus สำหรับปุ่มไอคอน การแจ้งเตือน และ modal ยืนยัน
- [x] เพิ่ม `prefers-reduced-motion`, loading, error และ not-found states
- [x] ปรับภาษาใน dashboard และหน้าตั้งค่าการแจ้งเตือนให้สอดคล้องกัน
- [x] ไม่ส่ง AWS credential เดิมจากหน้าตั้งค่า server กลับไปยัง browser และรองรับการเว้นว่างเพื่อเก็บค่าเดิม
