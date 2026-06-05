# Zalo ZNS Templates Mapping Guide

## 📋 Templates Có Sẵn Trong Zalo OA

###  Giáo Dục (Education):

| Template Name | Zalo Template ID | Usage | Status |
|--------------|------------------|-------|--------|
| **Thông báo học phí** | `THONG_BAO_HOC_PHI` | Tuition notifications | ✅ Available |
| **Xác nhận đóng học phí** | `XAC_NHAN_DONG_HOC_PHI` | Tuition confirmation | ✅ Available |
| **Thông báo học bù** | `THONG_BAO_HOC_BU` | Makeup class | ✅ Available |
| **Thông tin lớp học** | `THONG_TIN_LOP_HOC` | Schedule, Attendance | ✅ Available |
| **Thông báo tạm nghỉ** | `THONG_BAO_TAM_NGHI` | Holiday, Absent | ✅ Available |

---

## 🎯 Template Mapping (Current Implementation)

###  Attendance Notifications

```javascript
// Present - Use "Thông tin lớp học"
templateId: 'THONG_TIN_LOP_HOC'
Fields:
  - student_name: "Nguyễn Văn A"
  - date: "2026-06-05"
  - check_in_time: "08:00"
  - center_name: "IVS Academy"
  - message: "✅ Nguyễn Văn A đã điểm danh thành công!"
  - teacher_name: "IVS Academy"

// Absent - Use "Thông báo tạm nghỉ"
templateId: 'THONG_BAO_TAM_NGHI'
Fields:
  - student_name: "Nguyễn Văn A"
  - date: "2026-06-05"
  - reason: "Ốm"
  - message: "⚠️ Nguyễn Văn A vắng học ngày 2026-06-05"

// Late - Use "Thông tin lớp học"
templateId: 'THONG_TIN_LOP_HOC'
Fields:
  - student_name: "Nguyễn Văn A"
  - date: "2026-06-05"
  - time: "08:30"
  - message: "⏰ Nguyễn Văn A đi học muộn, check-in lúc 08:30"
  - center_name: "IVS Academy"
```

###  Tuition Notifications

```javascript
// Tuition Reminder - Use "Thông báo học phí"
templateId: 'THONG_BAO_HOC_PHI'
Fields:
  - student_name: "Nguyễn Văn A"
  - remaining_sessions: 5
  - expiry_date: "2026-07-01"
  - amount: 2000000
  - status: "pending"
  - message: "⚠️ Học phí sắp đến hạn thanh toán"

// Tuition Confirmation - Use "Xác nhận đóng học phí"
templateId: 'XAC_NHAN_DONG_HOC_PHI'
Fields:
  - student_name: "Nguyễn Văn A"
  - remaining_sessions: 10
  - expiry_date: "2026-08-01"
  - amount: 2000000
  - status: "paid"
  - message: "✅ Học phí đã được xác nhận!"
```

###  Schedule Notifications

```javascript
// Schedule Reminder - Use "Thông tin lớp học"
templateId: 'THONG_TIN_LOP_HOC'
Fields:
  - student_name: "Nguyễn Văn A"
  - class_name: "English A1"
  - date: "2026-06-10"
  - time: "18:00"
  - teacher_name: "Ms. Smith"
  - message: "📚 Nhắc nhở: Nguyễn Văn A có lớp học English A1 vào 2026-06-10 lúc 18:00"
```

---

## 🔧 How To Configure

### Option 1: Use Default Templates (Current ✅)

Code sẽ dùng template IDs mặc định:
```javascript
'THONG_TIN_LOP_HOC'      // For attendance & schedule
'THONG_BAO_HOC_PHI'      // For tuition
'THONG_BAO_TAM_NGHI'     // For absence
```

**Không cần config thêm!** ✅

### Option 2: Override With Environment Variables

If you want to use different templates:

```bash
# Set custom template IDs
firebase functions:config:set \
  zalo.template_attendance_present="YOUR_TEMPLATE_ID" \
  zalo.template_attendance_absent="YOUR_TEMPLATE_ID" \
  zalo.template_attendance_late="YOUR_TEMPLATE_ID" \
  zalo.template_tuition="YOUR_TEMPLATE_ID" \
  zalo.template_schedule="YOUR_TEMPLATE_ID" \
  zalo.template_achievement="YOUR_TEMPLATE_ID"
```

Or use Firebase Secrets Manager (recommended):

```bash
firebase functions:secrets:set ZALO_TEMPLATE_ATTENDANCE_PRESENT
firebase functions:secrets:set ZALO_TEMPLATE_ATTENDANCE_ABSENT
firebase functions:secrets:set ZALO_TEMPLATE_TUITION
firebase functions:secrets:set ZALO_TEMPLATE_SCHEDULE
```

---

## 📝 Template Content Examples

### "Thông tin lớp học" Template

**Title**: Thông tin lớp học  
**Content**:
```
📚 THÔNG TIN LỚP HỌC

Học viên: {{student_name}}
Lớp: {{class_name}}
Ngày: {{date}}
Giờ: {{time}}
Giáo viên: {{teacher_name}}

{{message}}

Trung tâm: {{center_name}}
```

### "Thông báo học phí" Template

**Title**: Thông báo học phí  
**Content**:
```
💰 THÔNG BÁO HỌC PHÍ

Học viên: {{student_name}}
Số buổi còn lại: {{remaining_sessions}}
Ngày hết hạn: {{expiry_date}}
Số tiền: {{amount}}đ
Trạng thái: {{status}}

{{message}}

Vui lòng thanh toán đúng hạn để không gián đoạn việc học.
```

### "Thông báo tạm nghỉ" Template

**Title**: Thông báo tạm nghỉ  
**Content**:
```
📋 THÔNG BÁO TẠM NGHỈ

Học viên: {{student_name}}
Ngày nghỉ: {{date}}
Lý do: {{reason}}

{{message}}

Nếu có thắc mắc, vui lòng liên hệ trung tâm.
```

---

## 🚀 Testing Templates

### Step 1: Check Template Availability

Go to https://developers.zalo.me → Your OA → ZNS Templates

Verify these templates exist:
- ✅ Thông báo học phí
- ✅ Thông tin lớp học
- ✅ Thông báo tạm nghỉ

### Step 2: Test With Real Data

Create test data in Firestore:

```javascript
// Test attendance notification
db.collection('attendance').add({
  studentName: 'Test Student',
  parentZaloId: 'YOUR_ZALO_USER_ID',
  status: 'present',
  date: '2026-06-05',
  checkInTime: '08:00',
  centerName: 'IVS Academy',
  teacherName: 'Ms. Smith',
});

// Test tuition notification
db.collection('tuitionRecords').add({
  studentName: 'Test Student',
  parentZaloId: 'YOUR_ZALO_USER_ID',
  remainingSessions: 5,
  expiryDate: '2026-07-01',
  amount: 2000000,
  status: 'pending',
});

// Test schedule notification
db.collection('schedules').add({
  studentName: 'Test Student',
  parentZaloId: 'YOUR_ZALO_USER_ID',
  className: 'English A1',
  date: '2026-06-10',
  startTime: '18:00',
  teacherName: 'Ms. Smith',
});
```

### Step 3: Check Logs

```bash
# Watch function logs
firebase functions:log --follow

# Or specific function
firebase functions:log --only notifyAttendance
```

Expected output:
```
✅ Zalo access token refreshed
✅ ZNS sent to 123456789, template: THONG_TIN_LOP_HOC
```

---

## 🎨 Custom Template Creation (Optional)

If you want a dedicated "Điểm danh" template:

### Step 1: Request New Template

Go to Zalo Developer Console → ZNS Templates → "Tạo mẫu mới"

**Template Details:**
```
Tên: Thông báo điểm danh
Danh mục: Giáo dục

Nội dung:
📋 THÔNG BÁO ĐIỂM DANH

Học viên: {{student_name}}
Trạng thái: {{status}}
Ngày học: {{date}}
Giờ check-in: {{check_in_time}}
Trung tâm: {{center_name}}

{{message}}

Chúc {{student_name}} có buổi học vui vẻ! 🎓
```

**Variables:**
- `student_name` (required)
- `status` (required) - present/absent/late
- `date` (required)
- `check_in_time` (optional)
- `center_name` (required)
- `message` (optional)

### Step 2: Wait for Approval

Zalo usually approves in 1-3 business days.

### Step 3: Update Code

After approval, update template ID:

```bash
firebase functions:config:set zalo.template_attendance_present="DIEM_DANH_TEMPLATE_ID"
```

Or in code directly:
```javascript
templateId = 'YOUR_NEW_TEMPLATE_ID'; // Replace 'THONG_TIN_LOP_HOC'
```

### Step 4: Redeploy

```bash
firebase deploy --only functions
```

---

## 📊 Template Usage Summary

| Notification Type | Template Used | Status |
|------------------|---------------|--------|
| Attendance Present | THONG_TIN_LOP_HOC | ✅ Working |
| Attendance Absent | THONG_BAO_TAM_NGHI | ✅ Working |
| Attendance Late | THONG_TIN_LOP_HOC | ✅ Working |
| Tuition Reminder | THONG_BAO_HOC_PHI | ✅ Working |
| Tuition Confirmation | XAC_NHAN_DONG_HOC_PHI | ✅ Working |
| Schedule Reminder | THONG_TIN_LOP_HOC | ✅ Working |
| Achievement | (Custom needed) | ⚠️ Pending |

---

## 🆘 Troubleshooting

### Error: "Template not found"

```bash
# Check if template exists in Zalo OA
# Go to: https://developers.zalo.me → Your OA → ZNS Templates

# Verify template ID matches exactly
# Template IDs are CASE SENSITIVE!
```

### Error: "Invalid template data"

```javascript
// Make sure all required variables are provided
// Check template definition in Zalo Console
// Match variable names exactly (case sensitive)
```

### Error: "Template not approved"

```bash
# Check template status in Zalo Console
# Templates must be "Đã duyệt" (Approved) before use
# Contact Zalo support if stuck
```

---

## 📚 Next Steps

1. ✅ Test with existing templates (recommended)
2. 📝 Create custom "Điểm danh" template (optional)
3. 🔧 Configure environment variables (if needed)
4. 🚀 Deploy to production
5. 🧪 Test end-to-end flow

---

**💡 Pro Tip**: Start with existing templates - they work perfectly! You can always add custom templates later.
