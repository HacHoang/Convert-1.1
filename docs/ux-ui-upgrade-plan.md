# Kế hoạch nâng cấp UX/UI Hermes

Trạng thái sử dụng trong bảng: `Chưa làm` → `Đang làm` → `Chờ kiểm tra` → `Hoàn tất`.

## Mục tiêu

- Giảm độ phức tạp khi người dùng mới bắt đầu dịch.
- Tối ưu thao tác một tay và khả năng đọc trên mobile.
- Làm rõ điều hướng giữa Dịch nhanh, Dịch hàng loạt, Thư viện và Từ điển.
- Chuẩn hóa component để các màn hình có cùng ngôn ngữ thiết kế.
- Không làm thay đổi kết quả dịch, dữ liệu người dùng hoặc quy trình sao lưu.

## Bảng tổng quan theo sprint

| Sprint | Trọng tâm | Hạng mục | Ước tính | Điều kiện hoàn thành | Trạng thái |
| --- | --- | --- | ---: | --- | --- |
| 1 | Accessibility và quick wins | UX-01 → UX-04 | 3–5 ngày | Các control quan trọng dễ bấm, có nhãn và toolbar Dịch nhanh được rút gọn | Hoàn tất |
| 2 | Luồng sử dụng mobile | UX-05 → UX-07 | 4–6 ngày | Dịch nhanh, Dịch hàng loạt và Thư viện dùng tốt trong khung 360–448px | Hoàn tất |
| 3 | Điều hướng và Từ điển | UX-08 → UX-10 | 5–8 ngày | Điều hướng nhất quán; drawer gọn; Từ điển không chiếm quá nhiều chiều cao mobile | Hoàn tất |
| 4 | Design system và regression | UX-11 → UX-14 | 5–7 ngày | Component dùng chung, theme ổn định và toàn bộ test/kiểm thử UX đạt | Hoàn tất |

Tổng effort dự kiến: **17–26 ngày công**, chưa tính thời gian thử nghiệm với người dùng thật.

## Backlog chi tiết

| ID | Ưu tiên | Hạng mục | Phạm vi triển khai | Tiêu chí nghiệm thu | Ước tính | Phụ thuộc | Trạng thái |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| UX-01 | P0 | Chuẩn hóa vùng chạm | Tăng IconButton quan trọng lên 40–44px; không có control tương tác nhỏ hơn 24×24px; tăng vùng bấm nút xóa tìm kiếm và yêu thích | Kiểm tra ở 360, 390 và 448px; không có nút bị chồng hoặc tràn; thao tác một tay ổn định | 1 ngày | Không | Hoàn tất |
| UX-02 | P0 | Sửa accessibility biểu mẫu | Gắn label cho hai checkbox Cài đặt; phân biệt checkbox với radio; bổ sung tên truy cập cho control còn thiếu | Accessibility tree đọc đúng tên và trạng thái; tab/Space thao tác được; checkbox không còn bị đọc vô danh | 0,5–1 ngày | Không | Hoàn tất |
| UX-03 | P1 | Chuẩn hóa cỡ chữ | Đặt type scale chung; caption tối thiểu 12px, control/body 13–14px, tiêu đề vùng 15–16px; rà các chỗ đang dùng 9–11px | Không còn nội dung quan trọng dưới 12px; không cắt chữ ở 360px; tiếng Việt và CJK hiển thị đủ dấu | 1–1,5 ngày | UX-11 có thể thực hiện sau | Hoàn tất |
| UX-04 | P0 | Rút gọn toolbar Dịch nhanh | Giữ Mở, Dán, Sao chép và Lưu ở cấp đầu; chuyển Làm mới, Xóa, Tìm/thay thế và Đồng bộ cuộn vào menu Thêm; thêm CTA có chữ trong empty state | Mobile không cuộn ngang toolbar; người dùng mới xác định được cách bắt đầu mà không cần tooltip | 1–1,5 ngày | UX-01 | Hoàn tất |
| UX-05 | P1 | Cải thiện tỷ lệ nguồn/bản dịch | Đặt mobile mặc định khoảng 35/65; chiều cao nguồn tối thiểu 140px; thêm Thu gọn/Mở rộng nguồn; lưu tỷ lệ đã kéo | Văn bản nguồn dài có thể chỉnh sửa; tỷ lệ được khôi phục sau reload; double-click vẫn trả về 50/50 | 1,5–2 ngày | UX-04 | Hoàn tất |
| UX-06 | P0 | Progressive disclosure cho Dịch hàng loạt | Chưa có tệp chỉ hiện CTA nhập; có chương mới hiện tìm kiếm/Dịch; có chương hoàn tất mới hiện phạm vi và Lưu; đang dịch ưu tiên tiến độ/Tạm dừng/Dừng | Trạng thái rỗng không còn các control disabled không cần thiết; mọi trạng thái chuyển đổi không làm nhảy bố cục bất ngờ | 1,5–2 ngày | UX-01 | Hoàn tất |
| UX-07 | P1 | Responsive Thư viện | Dưới khoảng 520px dùng danh sách ngang hoặc grid auto-fit; card một truyện sử dụng hợp lý chiều rộng; tinh chỉnh ảnh bìa và metadata | Một truyện không còn chiếm nửa màn hình và để trống phần còn lại; 2–20 truyện không gây tràn ngang | 1–2 ngày | UX-01, UX-03 | Hoàn tất |
| UX-08 | P1 | Thiết kế lại điều hướng chính | Desktop dùng navigation rail/sidebar gồm 5 mục; mobile dùng bottom navigation 4 mục chính; menu dành cho tác vụ phụ | Từ mọi màn hình, Dịch nhanh/Batch/Thư viện/Từ điển truy cập trong một lần bấm; mục hiện tại luôn rõ | 2–3 ngày | UX-11 nên làm cùng | Hoàn tất |
| UX-09 | P1 | Thu gọn drawer | Thống kê mặc định thành một hàng; utility có nhãn; tài khoản/lỗi đăng nhập thành status row; tránh nội dung bị cắt đáy | Drawer vừa màn 360×640 mà không che/cắt CTA; các chức năng Cài đặt, Tìm kiếm và API key dễ nhận biết | 1,5–2 ngày | UX-08 | Hoàn tất |
| UX-10 | P0 | Tái cấu trúc Từ điển mobile | Đổi điều hướng thành tab; giữ search sticky; đưa lọc/sắp xếp vào sheet; gom import/export/reset vào menu quản lý; row mobile dạng hai dòng với menu thao tác | Phần điều khiển đầu màn hình không vượt quá khoảng 160px; chỉnh/sửa/xóa một mục trong tối đa hai thao tác; pagination vẫn truy cập được | 2–3 ngày | UX-01, UX-03, UX-11 | Hoàn tất |
| UX-11 | P1 | Xây design primitives | Tạo Button, IconButton, Input, Select, Toggle, Toolbar, Panel và EmptyState dùng chung; quy định size/variant/focus/disabled | Các màn chính không tự định nghĩa lại button/input phổ biến; variant và vùng chạm thống nhất | 2–3 ngày | Không | Hoàn tất |
| UX-12 | P2 | Chuẩn hóa token | Gom spacing, radius, typography và semantic colors; giảm màu hex/palette trực tiếp; giữ màu tùy chỉnh của trình đọc riêng biệt | Dark/light/sepia không có control mất tương phản; không thay đổi tùy chọn màu đọc của người dùng | 1–1,5 ngày | UX-11 | Hoàn tất |
| UX-13 | P1 | Kiểm thử responsive và accessibility | Thêm test cho accessible name, keyboard, focus order, target size tối thiểu, trình đọc không vượt `app-frame` và layout 360/390/448/768/1280px | Không có control vô danh; focus không bị kẹt; không tràn ngang; trình đọc nằm trọn trong khung mobile; các dialog/drawer đóng mở đúng bằng bàn phím | 1,5–2 ngày | UX-01 → UX-12 | Hoàn tất |
| UX-14 | P1 | Usability test và regression | Kiểm thử ba luồng: dịch một chương, dịch hàng loạt, sửa từ điển; so sánh desktop/mobile và ba theme | 5 người dùng thử hoặc 5 phiên test có ghi nhận; 133 test hiện tại, lint, web build và desktop smoke test vẫn đạt | 1–2 ngày | UX-13 | Hoàn tất |

### Tiến độ UX-13

- [x] Kiểm tra tràn ngang và kích thước control ở 360/390/448/768/1280px.
- [x] Kiểm tra control hiển thị nhưng thiếu accessible name.
- [x] Kiểm tra reader luôn nằm trong `app-frame` ở chế độ khung điện thoại.
- [x] Kiểm tra sidebar desktop thu gọn, mở rộng bằng bàn phím và lưu trạng thái.
- [x] Drawer mobile nhận focus khi mở, đóng bằng Escape và trả focus về nút mở.
- [x] Toolbar Thư viện giữ một hàng ở 360–768px.
- [x] Responsive Electron suite đạt 25/25 tổ hợp màn hình và độ rộng, gồm drawer, sidebar, reader và Thư viện grid/list.

### Tiến độ UX-14

- [x] Ghi nhận 5 phiên test trên desktop/mobile và dark/light/sepia.
- [x] Kiểm thử luồng dịch một chương và segment đồng bộ.
- [x] Kiểm thử nhập hai tệp, dịch hàng loạt, duyệt tên và xác nhận kết quả.
- [x] Kiểm thử thêm, tìm, sửa từ điển và áp dụng nghĩa mới vào bản dịch.
- [x] Không phát hiện tràn ngang hoặc sai trạng thái điều hướng trong 15 luồng.
- [x] Báo cáo chi tiết tại `docs/ux14-usability-report.md`.

## Thứ tự triển khai đề xuất

1. Làm UX-01 và UX-02 trước vì đây là vấn đề usability/accessibility nền tảng.
2. Làm UX-04 và UX-06 để giảm ngay độ phức tạp của hai luồng dịch chính.
3. Hoàn thiện UX-05 và UX-07 cho trải nghiệm mobile.
4. Xây UX-11 trước khi thay đổi lớn UX-08, UX-09 và UX-10 để tránh lặp CSS/component.
5. Chốt UX-12, sau đó chạy UX-13 và UX-14 như cổng phát hành.

## Checklist nghiệm thu chung

- [x] Không có thao tác chính chỉ dựa vào icon khó đoán trên mobile.
- [x] Không có control vô danh trong accessibility tree.
- [x] Không có target tương tác nhỏ hơn 24×24px; thao tác chính đạt khoảng 40–44px.
- [x] Không có chữ quan trọng nhỏ hơn 12px.
- [x] Không có cuộn ngang ngoài các vùng dữ liệu chủ động cho phép.
- [x] Navigation hiện rõ vị trí hiện tại và không thay đổi giữa các màn.
- [x] Empty state luôn cung cấp một hành động tiếp theo rõ ràng.
- [x] Dark, light và sepia đều đủ tương phản.
- [x] Dữ liệu, kết quả dịch, sao lưu và nhập/xuất không thay đổi hành vi.
- [x] `npm run lint`, `npm test`, `npm run build` và desktop smoke test đều đạt.

### Bằng chứng nghiệm thu

- Responsive và accessibility: đạt 25/25 tổ hợp màn hình/chế độ tại 360, 390, 448, 768 và 1280px.
- Usability regression: đạt 15/15 luồng trên 5 phiên desktop/mobile và ba giao diện dark, light, sepia.
- Hồi quy chức năng: đạt 133/133 kiểm thử; dữ liệu dịch, batch, từ điển, sao lưu và nhập/xuất đều được bao phủ.
- Cổng phát hành: lint, production build và desktop smoke test đều đạt.
- Tương phản giao diện: các token chữ, nền, màu nhấn và trạng thái đều đạt ngưỡng WCAG 4.5:1 trong bộ kiểm thử theme.

## Chỉ số theo dõi trước/sau

| Chỉ số | Trước nâng cấp | Mục tiêu |
| --- | ---: | ---: |
| Control nhỏ hơn 44px ở Dịch nhanh mobile | 19/22 | Tối đa 4 control phụ |
| Control nhỏ hơn 32px ở Dịch nhanh mobile | 12/22 | 0 |
| Checkbox không có accessible name trong Cài đặt | 2 | 0 |
| Số hàng control ở Batch khi chưa có chương | 3 | 1 empty state + CTA |
| Chiều cao vùng điều khiển Từ điển mobile | Khoảng 300px | Không quá khoảng 160px |
| Cỡ chữ utility 9–11px trong component | 59 vị trí | Không dùng dưới 12px cho nội dung quan trọng |
