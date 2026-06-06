# 🚀 Hướng dẫn Triển khai Production Zalo Mini App LearningCare

Tài liệu này hướng dẫn các bước cuối cùng để đưa Zalo Mini App lên Production một cách an toàn.

## Bước 1: Thiết lập Secrets (Quan trọng)

Chạy các lệnh thiết lập Secret cho Firebase Functions (nếu chưa làm):
Xem chi tiết tại `scripts/PRODUCTION_ZALO_SETUP.md`.

```bash
# Ví dụ thiết lập ID ứng dụng
firebase functions:secrets:set ZALO_APP_ID
firebase functions:secrets:set ZALO_APP_SECRET
```

## Bước 2: Kiểm tra Inventory Functions

Đảm bảo hệ thống đang ở trạng thái 55/55 functions:

```bash
node scripts/verify-functions-list.cjs
```

## Bước 3: Deploy Backend (Firebase)

Nếu có thay đổi code backend hoặc sau khi cập nhật Secrets, hãy deploy lại:

```bash
# Chỉ deploy functions để tránh ảnh hưởng hosting khác
firebase deploy --only functions
```

## Bước 4: Deploy Mini App (Zalo)

1. Mở [Zalo Developer Console](https://developers.zalo.me/).
2. Chọn ứng dụng có ID: `1712776410811337542`.
3. Sử dụng công cụ `zmp-cli` hoặc giao diện Web để upload thư mục `learningcare-mini-app`.
4. Sau khi upload, chọn "Thiết lập phiên bản" và gửi xét duyệt (nếu cần).

## Bước 5: Kiểm soát an toàn

- Lần đầu chạy, hãy đảm bảo `ZALO_REAL_SEND_ENABLED` được đặt là `false` để kiểm tra log.
- Kiểm tra log trên Firebase Console để xác nhận không có lỗi API Zalo.

---
*Chúc mừng! Bạn đã sẵn sàng đưa LearningCare lên Zalo Production.*
