# บันทึกการปรับโฉม UI/UX: โมเดิร์น พิมพ์นิยม (Modern Enterprise & Clean Craftsmanship)

**วันที่:** 8 กันยายน 2026  
**เป้าหมาย:** ขจัดกลิ่นอาย "AI Template" (Generic AI Slop) และปรับเข้าสู่มาตรฐานดีไซน์ระบบงานสมัยใหม่ที่เป็นมืออาชีพ สุขุม และสบายตา สมฐานะหน่วยงาน **สำนักวิทยาการสารสนเทศ สำนักงานศาลปกครอง**

---

## 1. ปัญหาเดิมที่ทำให้ดูเหมือน AI ออกแบบ (The AI-Slop Symptoms)

ก่อนการปรับปรุง ระบบมีลักษณะเฉพาะที่มักพบในโค้ดที่ AI generate แบบสำเร็จรูป:
1. **การใช้ Emoji แทนไอคอนทุกจุด (`💧`, `🛒`, `🔒`, `📋`, `📅`, `📭`, `🫙`, `🪣`, `💰`)**: ทำให้ระบบดูเหมือนโครงงานทดลองหรือของเล่น ขาดความน่าเชื่อถือ
2. **เส้นแบ่งคลื่นการ์ตูน SVG (`.home-wave`)**: การใช้คลื่นหยักตัดระหว่าง Hero กับ Content เป็นแพทเทิร์นสำเร็จรูปยอดฮิตของ AI landing page
3. **การ์ดสถิติไล่เฉดสีกราเดียนต์นีออนสดจัด**: มีวงกลมสีขาวโปร่งแสงลอยมุมขวาบน (`border-radius: 50%`) ซึ่งเป็นคลิเช่ของ AI
4. **พื้นหลังหน้าเว็บเทสีลูกกวาดทั้งหน้า (`#dbeafe`, `#ffedd5`, `#dcfce7`)**: สีพื้นหลังกลืนและเด่นเกินเนื้อหา ทำให้อ่านตัวหนังสือยากและแสบตา
5. **ปุ่ม Hover ขยายตัวใหญ่ผิดธรรมชาติ (`transform: scale(1.05)`)**: ดูเด้งหลอกตา ไม่มีความนิ่งแบบระบบซอฟต์แวร์ระดับมืออาชีพ
6. **ตัวเลขเงินและจำนวนขาดการจัดระเบียบ**: ตัวเลขแกว่ง ไม่ได้ใช้ฟอนต์ตัวเลขจัดตาราง (`tabular-nums`)

---

## 2. หลักการออกแบบใหม่: "โมเดิร์น พิมพ์นิยม" (Design Principles)

1. **Canvas Off-White & High Contrast Text**:
   - ใช้พื้นหลังแคนวาสแบบสะอาด `#f8fafc` (Slate-50) หรือ `#fafaf9` (Stone-50)
   - การ์ดและพื้นผิวใช้งานเป็นสีขาวบริสุทธิ์ `#ffffff` พร้อมเส้นขอบคมชัดบางเฉียบ `1px solid #e2e8f0`
   - ตัวหนังสือหลักใช้ Slate-900 `#0f172a` และ Slate-700 `#334155` เพื่อให้อ่านง่ายสูงสุด

2. **Executive Navy & Institution Royal Blue**:
   - ส่วน Header / Hero ใช้เฉดน้ำเงินสุขุมภูมิฐาน `linear-gradient(180deg, #0f172a 0%, #1e293b 100%)`
   - สี Accent หลักเป็น Royal Blue `#1d4ed8` / `#2563eb` สมฐานะสำนักงานศาลปกครอง

3. **Bootstrap Line Icons & SVG**:
   - ยกเลิกการใช้อีโมจิในปุ่มและสเตตัสทั้งหมด
   - ใช้ Bootstrap Icons ขนาดและ line weight สม่ำเสมอ พร้อมกล่อง Icon Container สีพาสเทลอ่อน

4. **Tabular Numbers สำหรับการเงินและสต็อก**:
   - บังคับใช้ `font-variant-numeric: tabular-nums` สำหรับตัวเลขราคาสินค้า, ยอดรวมเงิน, และจำนวนแพ็ค เพื่อให้ตัวเลขในแถวตารางและบิลตรงกันเสมอ

5. **Micro-Interactions สุภาพและมั่นคง**:
   - ยกเลิก `scale(1.05)`
   - ใช้ `transform: translateY(-1px)` หรือ `translateY(-2px)` ร่วมกับเงา Soft Multi-layer Shadows

---

## 3. รายการไฟล์ที่ได้รับการปรับปรุงและรายละเอียดการแก้ไข

### 3.1 `app/globals.css`
- **Design Tokens**:
  - กำหนดตัวแปรแม่สีใหม่: `--primary-color: #1d4ed8;`, `--bg-soft: #f8fafc;`, `--text-main: #0f172a;`
  - กำหนดระบบเงาใหม่: `--shadow-xs`, `--shadow-sm`, `--shadow-md`, `--shadow-lg`
- **Typography & Components**:
  - เพิ่มคลาส `.tabular-nums`
  - ปรับ `.card-custom`: เส้นขอบบาง `1px solid var(--border-subtle)` ขยับขึ้น 2px เมื่อ hover
  - ปรับ `.btn-custom`: รัศมี 8-10px พร้อม micro-lift
  - ปรับ `.home-hero`: สไตล์ Executive Navy, เพิ่ม `.home-hero-badge`
  - ซ่อน `.home-wave` (คลื่นการ์ตูน)
  - ปรับ `.quick-card` และเพิ่ม `.stat-card-modern`

### 3.2 `app/themes.css`
- ปรับค่า custom properties ของทุกธีม (`ocean`, `sunrise`, `nature`, `violet`, `rose`, `slate`):
  - เปลี่ยน `--t-bg` จากสีสดลูกกวาด (เช่น `#dbeafe`) เป็น `#f8fafc` / `#fafaf9`
  - ปรับ `--t-surface-2` เป็น `#f1f5f9` (Neutral secondary surface)
  - ปรับ `--t-border` เป็น `#e2e8f0` (Neutral border)
  - ปรับ `--t-hero-bg` เป็น Rich Executive Gradient

### 3.3 `app/components/FrontNav.tsx`
- ปรับ Navbar เป็น **Blur Glass (`backdrop-filter: blur(16px)`)**
- เปลี่ยนอีโมจิ `💧` เป็น Brand Icon Badge (ไอคอนหยดน้ำสีขาวบนพื้นหลังสีน้ำเงิน 34x34px)
- แสดงชื่อระบบคู่กับข้อความย่อย "สวัสดิการสำนักวิทยาการสารสนเทศ"
- ปรับปุ่มนำทางเป็นสไตล์ Rounded-2 โมเดิร์น

### 3.4 `app/page.tsx`
- ปรับ Hero Section ใหม่: ใส่ Badge "สวัสดิการสำนักวิทยาการสารสนเทศ · สำนักงานศาลปกครอง"
- ตัดอีโมจิ 3.5rem ออก
- ปุ่ม Call-to-Action ปรับเป็นปุ่มทรงมาตรฐานพรีเมียม (ขาว/น้ำเงินเข้ม) พร้อมไอคอน `bi-cart3`, `bi-search`
- บัตรสถานะรอบสั่งซื้อ: แทนที่ `📅` / `📭` ด้วยไอคอน `bi-calendar-check` / `bi-calendar-x`
- บัตรทางลัด (Quick Cards): แทนที่อีโมจิด้วยไอคอนกล่อง `bi-cart3`, `bi-receipt-cutoff`, `bi-credit-card`, `bi-box-seam`

### 3.5 `app/components/HomeDashboard.tsx`
- แปลง Stat Cards ทั้ง 3 ใบเป็น **Modern Metric Cards**:
  - น้ำเล็ก: ไอคอน `bi-droplet-half` ในกรอบฟ้าอ่อน
  - น้ำใหญ่: ไอคอน `bi-box-seam` ในกรอบเขียวอ่อน
  - ยอดเงินรวม: ไอคอน `bi-wallet2` ในกรอบม่วงอินดิโก พร้อมจัดฟอร์แมตตัวเลข 2 ตำแหน่ง
- ปรับ `statusConfig` จากอีโมจิ `⏳`, `🖼️`, `✅`, `🎉` เป็น Bootstrap Icons (`bi-hourglass-split`, `bi-image`, `bi-check-circle`, `bi-check2-all`)
- ปรับ Empty State จาก `📭` เป็น `bi-inbox`
- ปรับหัวข้ออันดับผู้สั่งซื้อสูงสุด จาก `🏆` เป็น `bi-trophy`

### 3.6 `app/my-orders/page.tsx`
- ตัดอีโมจิ `📋`, `👤`, `👆` ออก
- ปรับช่องเลือกกลุ่มงาน/ชื่อสมาชิกให้เป็นระเบียบ
- ปรับปุ่มเลือกดูรอบปัจจุบัน / ประวัติทั้งหมด เป็น **Segmented Control** สไตล์ iOS/Modern Web
- แสดงบัตรรอเดอร์ในรูปแบบ Digital Receipt คลีน อ่านง่าย มีการจัด Tabular Nums

### 3.7 `app/order/page.tsx`
- **Step 1 (ระบุผู้สั่งซื้อ)**: ตัดอีโมจิ `🏢`, `👤`, `⚠️` ออก แทนที่ด้วยไอคอน `bi-building`, `bi-person`
- **Step 2 (เลือกสินค้า)**: ตัดไอคอนการ์ตูน `display-1` ขนาดใหญ่เกินพอดีออก ปรับเป็นการ์ดสินค้าสมส่วน มี Icon Container 64x64px ปุ่มบวก/ลบขนาดกำลังดี และแสดงราคาแบบ Tabular Nums

### 3.8 `app/admin/components/AdminNavbar.tsx` & `app/admin/orders/page.tsx`
- ปรับ Navbar ผู้ดูแลระบบให้คมชัด โลโก้แบรนด์ใช้ Icon Badge สวยงาม
- ตารางคำสั่งซื้อ:
  - ยอดรวมเงินจัดฟอร์แมตทศนิยม 2 ตำแหน่ง พร้อม Tabular Nums
  - แถบ Bulk Action และปุ่มจัดการแถว เปลี่ยนจากอีโมจิ `⏳`, `✅`, `🎉`, `🖼️` เป็น Line Icons ชัดเจน (`bi-check-lg`, `bi-file-earmark-check`, `bi-box-seam`)

### 3.9 `app/components/HomeAlternateLayouts.tsx`
- เคลียร์อีโมจิในเลย์เอาต์ทางเลือก (Portal, Split, Bento, App Dock) ให้สอดคล้องกับมาตรฐานเดียวกัน

---

## 4. ข้อแนะนำและข้อห้ามสำหรับการพัฒนาต่อในอนาคต (Do's & Don'ts)

| ❌ สิ่งที่ห้ามทำ (จะทำให้กลับไปดูเหมือน AI Template) | ✅ สิ่งที่ควรทำ (รักษามาตรฐานโมเดิร์น พิมพ์นิยม) |
|---|---|
| ห้ามใส่อีโมจิในปุ่ม, หัวข้อ, หรือ Badge สถานะ | ใช้ **Bootstrap Icons** หรือ SVG Icons เสมอ |
| ห้ามเทสีพื้นหลังทั้งจอเป็นสีสด (เช่น ฟ้า, ชมพู, ส้มสด) | ใช้พื้นหลังแบบ **Off-white (`#f8fafc`)** และให้การ์ดสีขาวเป็นตัวขับเน้น |
| ห้ามใส่แอนิเมชันปุ่มขยายตัว `scale(1.05)` หรือเด้งไปมา | ใช้การขยับขึ้นเบาๆ `translateY(-1px)` พร้อมเงา Soft Shadow |
| ห้ามใช้เส้นคลื่นหยักการ์ตูน SVG คั่นส่วนเนื้อหา | ใช้เส้นแบ่งบาง `1px solid #e2e8f0` หรือจัดระดับด้วยสีพื้นหลังอ่อน |
| ห้ามแสดงตัวเลขเงินหรือจำนวนโดยไม่จัดฟอร์แมต | ใช้คลาส `.tabular-nums` และจัดฟอร์แมต `.toLocaleString()` สม่ำเสมอ |
