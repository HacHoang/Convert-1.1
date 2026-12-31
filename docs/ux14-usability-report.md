# Báo cáo UX-14 — Usability test và regression

Ngày chạy: 09/11/2026
Môi trường: Electron production build, Windows, dữ liệu test tách biệt bằng `userData` tạm.

## Phạm vi

Mỗi phiên thực hiện đủ ba luồng quan trọng:

1. Dịch một chương: nhập văn bản Trung, chờ VietPhrase và kiểm tra segment đồng bộ.
2. Dịch hàng loạt: nhập hai tệp TXT, dịch toàn bộ, duyệt tên và xác nhận kết quả.
3. Sửa từ điển: thêm mục VietPhrase, tìm lại, sửa nghĩa và xác nhận nghĩa mới được dùng ngay trong Dịch nhanh.

Ngoài kết quả nghiệp vụ, mỗi luồng đều kiểm tra tràn ngang, vị trí `app-frame`, trạng thái điều hướng và theme đang áp dụng.

## Năm phiên đã ghi nhận

| Phiên | Thiết bị | Theme | Dịch nhanh | Batch 2 chương | Sửa từ điển | Tổng | Kết quả |
| ---: | --- | --- | ---: | ---: | ---: | ---: | --- |
| 1 | Desktop 1280px | Dark | 902ms · 2 thao tác | 2.277ms · 4 thao tác | 5.857ms · 7 thao tác | 9.040ms | Đạt |
| 2 | Desktop 1280px | Light | 959ms · 2 thao tác | 2.204ms · 4 thao tác | 12.826ms · 7 thao tác | 15.990ms | Đạt |
| 3 | Desktop 1280px | Sepia | 1.022ms · 2 thao tác | 2.213ms · 4 thao tác | 6.050ms · 7 thao tác | 9.287ms | Đạt |
| 4 | Mobile 390px | Dark | 950ms · 2 thao tác | 2.281ms · 4 thao tác | 13.181ms · 8 thao tác | 16.420ms | Đạt |
| 5 | Mobile 390px | Sepia | 984ms · 2 thao tác | 2.214ms · 4 thao tác | 5.949ms · 8 thao tác | 9.150ms | Đạt |

Trung bình: Dịch nhanh 963ms; Batch 2.238ms; sửa từ điển 8.773ms; toàn phiên 11.977ms.

## Kết luận

- 5/5 phiên và 15/15 luồng đạt.
- Không phát hiện tràn ngang hoặc sai trạng thái điều hướng.
- Dark, light và sepia dùng ba cặp token canvas/text riêng biệt.
- Batch luôn nhập đủ hai chương, hoàn tất dịch và đóng dialog duyệt tên.
- Thêm và sửa từ điển thành công; nghĩa mới được phản ánh ngay trong bản dịch.
- Mobile cần thêm một thao tác khi sửa từ điển vì hành động nằm trong menu của hàng. Đây là chủ đích để giữ hàng dữ liệu gọn và vẫn nằm trong giới hạn hai thao tác để mở chế độ sửa.

## Cách chạy lại

```powershell
npm run test:ux14
```

Suite nằm tại `scripts/test-usability-regression.cjs` và tạo dữ liệu tạm, không thay đổi dữ liệu ứng dụng thật.
