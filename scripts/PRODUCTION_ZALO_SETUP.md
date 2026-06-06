# 🔐 Hướng dẫn thiết lập Zalo Production Secrets

Để Zalo Mini App và hệ thống thông báo hoạt động chính xác trên môi trường Production, bạn cần thiết lập các Secret trong Firebase.

## 🚀 Các lệnh thiết lập

Vui lòng chạy các lệnh sau trong terminal tại thư mục gốc của dự án:

```bash
# 1. Thông tin ứng dụng Zalo
firebase functions:secrets:set ZALO_APP_ID
firebase functions:secrets:set ZALO_APP_SECRET
firebase functions:secrets:set ZALO_MINI_APP_ID

# 2. Thông tin Zalo Official Account (OA)
firebase functions:secrets:set ZALO_OA_ID
firebase functions:secrets:set ZALO_OA_ACCESS_TOKEN
firebase functions:secrets:set ZALO_OA_REFRESH_TOKEN

# 3. Cấu hình chế độ gửi (Chỉ dành cho lập trình viên/quản trị viên)
# ZALO_PROVIDER_MODE: 'zns' hoặc 'oa_message'
firebase functions:secrets:set ZALO_PROVIDER_MODE

# ZALO_REAL_SEND_ENABLED: 'true' để gửi thật, 'false' để chạy mô phỏng (mặc định nên là false cho lần đầu)
firebase functions:secrets:set ZALO_REAL_SEND_ENABLED
```

## 📋 Danh sách kiểm tra sau khi thiết lập

Sau khi thiết lập xong, bạn có thể kiểm tra danh sách các secret đã có bằng lệnh:

```bash
firebase functions:secrets:list
```

## ⚠️ Lưu ý an toàn

1. **KHÔNG** chia sẻ các giá trị này qua chat hoặc commit vào Git.
2. **KHÔNG** để lộ `ZALO_APP_SECRET` và `ZALO_OA_ACCESS_TOKEN`.
3. Sau khi cập nhật secret, bạn cần deploy lại functions để các giá trị mới có hiệu lực:
   ```bash
   firebase deploy --only functions
   ```


## 🔔 Cấu hình Template IDs (Tùy chọn)

Nếu bạn có các Template ID riêng đã được Zalo duyệt, bạn có thể thiết lập chúng qua biến môi trường Firebase:

```bash
firebase functions:config:set zalo_templates.tuition_due="YOUR_ID"
firebase functions:config:set zalo_templates.tuition_paid="YOUR_ID"
# ... các template khác tương tự
```

Hoặc sử dụng định nghĩa template mặc định trong `functions/notificationProviders.cjs`.
