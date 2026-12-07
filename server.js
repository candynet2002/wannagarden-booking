require('dotenv').config();
const express = require('express');
const path = require('path');

const app = express();

// เปิด CORS ให้เว็บแอดมิน (wannagarden-admin) ดึงข้อมูลข้ามโดเมนได้
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

app.use(express.json({ limit: '15mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ลิงก์ Web App URL ของ Google Apps Script (ลงท้ายด้วย /exec)
const GAS_WEBAPP_URL = process.env.GAS_WEBAPP_URL || '';

// ฟังก์ชันกลางสำหรับส่งคำสั่งไปที่ Google Apps Script
async function callGoogleScript(payload) {
  if (!GAS_WEBAPP_URL) {
    throw new Error('ยังไม่ได้ตั้งค่า GAS_WEBAPP_URL ใน Render');
  }
  const response = await fetch(GAS_WEBAPP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ source: 'render', ...payload }),
    redirect: 'follow'
  });
  return await response.json();
}

// 1. ค้นหาห้องว่าง
app.get('/api/rooms', async (req, res) => {
  try {
    const result = await callGoogleScript({
      action: 'getRooms',
      checkIn: req.query.checkIn,
      checkOut: req.query.checkOut
    });
    res.json(result.rooms || []);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. บันทึกการจอง (บันทึกเข้า Sheets + เซฟสลิปลง Drive + แจ้งเตือน LINE)
app.post('/api/bookings', async (req, res) => {
  try {
    const result = await callGoogleScript({
      action: 'submitBooking',
      data: req.body
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 3. ดึงข้อมูลสำหรับหน้า Admin
app.post('/api/admin/bookings', async (req, res) => {
  try {
    const result = await callGoogleScript({
      action: 'getAdminBookings',
      pin: req.body.pin
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 4. อัปเดตสถานะการจอง (อนุมัติ / ยกเลิก + บันทึกส่วนลด)
app.post('/api/admin/update', async (req, res) => {
  try {
    const result = await callGoogleScript({
      action: 'updateBookingGroupStatus',
      pin: req.body.pin,
      rowNumbers: req.body.rowNumbers,
      newStatus: req.body.newStatus,
      confirmedPaidAmount: req.body.confirmedPaidAmount,
      discount: req.body.discount || 0,
      discountNote: req.body.discountNote || ''
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// 5. ออกและล็อกเลขที่บิลถาวร (กันการรันเลขซ้ำเมื่อพิมพ์ใหม่)
app.post('/api/admin/issue-bill', async (req, res) => {
  try {
    const result = await callGoogleScript({
      action: 'issueAndLockBill',
      pin: req.body.pin,
      rowNumbers: req.body.rowNumbers,
      billDate: req.body.billDate
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
// 6. เพิ่มห้องพัก หรือ ที่นอนเสริม เข้าไปในใบจองเดิม
app.post('/api/admin/add-extras', async (req, res) => {
  try {
    const result = await callGoogleScript({
      action: 'addBookingExtras',
      pin: req.body.pin,
      baseId: req.body.baseId,
      extraRooms: req.body.extraRooms || [],
      extraBedQty: req.body.extraBedQty || 0,
      extraBedPricePerNight: req.body.extraBedPricePerNight || 0,
      extraDiscount: req.body.extraDiscount || 0
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
// 7. ลบ หรือ แก้ไขรายการย่อยในใบจองเดิม
app.post('/api/admin/manage-item', async (req, res) => {
  try {
    const result = await callGoogleScript({
      action: 'updateOrRemoveBookingItem',
      pin: req.body.pin,
      baseId: req.body.baseId,
      targetRow: req.body.targetRow,
      mode: req.body.mode,
      newLabel: req.body.newLabel,
      newTotal: req.body.newTotal,
      newDiscount: req.body.newDiscount,
      newDiscountNote: req.body.newDiscountNote
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
// 8. ดึงข้อมูลสำหรับหน้ารายงานแยกสิทธิ์ (Employee / Admin / CEO)
app.post('/api/admin/report', async (req, res) => {
  try {
    const result = await callGoogleScript({
      action: 'getReportData',
      pin: req.body.pin
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Wanna Garden Resort running on port ${PORT}`));
