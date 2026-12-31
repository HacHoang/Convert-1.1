# Phương án đọc tập trung

Mục tiêu: bản dịch là nội dung chính ở cả desktop và mobile. Giao diện mặc định chỉ giữ các thao tác cần cho việc đọc chương và dịch nhanh. Các chức năng khác vẫn truy cập được qua mô-đun có thể bật hoặc ẩn.

## Thứ bậc chức năng

1. **Dịch nhanh** là màn hình mặc định. Bản dịch chiếm vùng rộng nhất; tên chương, chế độ dịch, lưu chương và chuyển chương ở gần nội dung.
2. **Dịch hàng loạt** là mục điều hướng thứ hai, luôn có nhãn rõ ràng nhưng không chiếm diện tích vùng đọc.
3. **Bản gốc, Tra từ nhanh, Từ điển, Thư viện, Cài đặt đọc** nằm trong bảng Mô-đun. Người dùng bật để dùng, tắt để lấy lại không gian.

## Desktop

- Thanh điều hướng mỏng bên trái và hai mục chính trên đầu: Dịch nhanh, Dịch hàng loạt.
- Cột đọc rộng, nền giấy ấm, chữ serif, chiều dài dòng vừa phải để đọc lâu.
- Bản gốc mặc định thu gọn; bật lại thành cột bên cạnh hoặc ngăn kéo có thể đổi kích thước.
- Tra từ nhanh mở thành bảng bên phải khi chọn cụm từ; đóng bảng sẽ khôi phục chiều rộng vùng đọc.
- Các mục Từ điển, Thư viện và Cài đặt đọc được mở từ Mô-đun; trạng thái hiển thị được lưu theo thiết bị.

## Mobile

- Thanh trên có Dịch nhanh, Hàng loạt và Mô-đun. Chạm Mô-đun mở bảng chọn từ dưới lên.
- Bản dịch dùng toàn bộ chiều ngang hữu ích. Điều hướng chương ở sát cuối màn hình và tránh vùng an toàn của thiết bị.
- Bản gốc và Tra từ nhanh mở dạng bảng trượt; đóng bảng trả lại vùng đọc. Thao tác mở không làm mất vị trí đang đọc.
- Khi chuyển sang Hàng loạt, các bước nhập, tiến độ và lưu kết quả chỉ xuất hiện theo trạng thái tác vụ.

## Quy tắc chung

- Tên chức năng luôn hiện bằng chữ ở các lối vào chính; không dùng biểu tượng khó đoán làm lối vào duy nhất.
- Tùy chọn mô-đun được nhớ sau khi đóng ứng dụng. Có nút khôi phục bố cục mặc định.
- Cỡ chữ, giãn dòng và màu nền đọc là tùy chọn riêng của trình đọc, không phụ thuộc theme giao diện.
- Vùng chạm chính tối thiểu 44 × 44 px; hỗ trợ bàn phím, focus rõ, tương phản chữ đạt 4.5:1 và giảm chuyển động theo cài đặt hệ thống.

## Hình tham khảo

- [Desktop](./05-doc-tap-trung-desktop.png)
- [Mobile](./06-doc-tap-trung-mobile.png)

Các hình là concept tĩnh. Chúng minh họa cấu trúc và thứ bậc thông tin để chốt hướng trước khi triển khai vào ứng dụng.
