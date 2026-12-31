# Báo cáo audit và tối ưu hiệu năng

Ngày đo: 08/11/2026. Môi trường: Windows, Node.js 26.13.0, production build của Vite 8.3.5.

## Kiến trúc và phạm vi

- Giao diện: React 19, TypeScript 7 và Vite 8.
- Desktop: Electron 45; Android: Capacitor 8.
- Backend tùy chọn: Express 4.
- Dịch offline có hai engine: Quick Translator tương thích thuật toán cũ và engine chi tiết có phân đoạn nguồn.
- Snapshot mặc định khi đo gồm 966.813 mục VietPhrase, 136.889 Names chính và 2.300 Names phụ.

Repo chưa có cấu hình đóng gói installer Windows. Thư mục `desktop-build` chỉ chứa entry JavaScript và một bản dữ liệu tham chiếu cục bộ, không phải installer. Chưa tạo được APK trong phiên audit vì Gradle cần tải distribution từ mạng và quá thời hạn chờ.

## Benchmark dịch

Chạy bằng `npm run benchmark:translation`. Dữ liệu được nạp từ snapshot gzip thực tế trong ứng dụng. Văn bản đầu vào có cùng seed để so sánh trước/sau; SHA-256 rút gọn của toàn bộ đầu ra được giữ lại làm chốt hồi quy.

| Kích thước | Quick trước | Quick sau | Nhanh hơn | Hash sau |
| ---: | ---: | ---: | ---: | --- |
| 1.000 ký tự | 356,56 ms | 33,35 ms | 10,69× | `b9454adf70b24b4a` |
| 5.000 ký tự | 1.761,37 ms | 155,02 ms | 11,36× | `67d068a1779d722e` |
| 10.000 ký tự | 3.556,23 ms | 342,93 ms | 10,37× | `2036ce7f9a8a2474` |
| 50.000 ký tự | 16.626,29 ms | 1.565,17 ms | 10,62× | `bb7adef64ace9584` |

Khởi tạo lạnh của Quick Translator giảm từ 2.518,19 ms xuống 770,33 ms. Heap tăng thêm trong lần khởi tạo giảm từ 94,94 MiB xuống 34,34 MiB. Số đo đơn lẻ có thể dao động theo cache hệ điều hành; hash đầu ra và bộ oracle là tiêu chí chính để kiểm tra tính đúng.

CPU profile ban đầu cho thấy phần lớn mẫu nằm trong các lần `has/owns`: engine quét mọi độ dài từ khóa từ 126 xuống 1 tại mỗi vị trí. Bản tối ưu:

- lập chỉ mục tập độ dài theo ký tự đầu để bỏ qua các độ dài chắc chắn không thể khớp;
- giữ nguyên luồng Luật Nhân để không đổi thứ tự ưu tiên;
- tránh kiểm tra dictionary trùng lặp cho cùng một cụm;
- bỏ việc clone toàn bộ VietPhrase khi tạo lookup và dùng fallback trực tiếp.

## Dung lượng build

| Thành phần | Trước | Sau | Chênh lệch |
| --- | ---: | ---: | ---: |
| Production `dist` | 63,39 MiB | 23,80 MiB | -39,59 MiB |
| `public` | 61,82 MiB | 22,23 MiB | -39,59 MiB |
| Tệp đang được Git theo dõi | 67,79 MiB | 28,19 MiB | -39,60 MiB |
| `node_modules` cục bộ | 604,28 MiB | 578,14 MiB | -26,14 MiB |

Đã xóa 22 tệp nguồn QuickTranslator không được runtime tham chiếu, vẫn giữ đủ 5 bộ dữ liệu tra cứu xuất hiện trong giao diện. Hai dependency không được import là `@google/genai` và `motion` cũng đã được loại khỏi manifest và lockfile.

Các chunk JavaScript lớn nhất sau build vẫn là entry chính khoảng 400,62 kB, BackgroundTasks khoảng 344,05 kB và batch worker khoảng 291,99 kB. Phần lớn dung lượng phát hành hiện tại là snapshot từ điển mặc định 12,36 MiB và năm bộ tra cứu 8,43 MiB.

## Khởi động desktop

Hai lần đo Electron bằng smoke test:

- lần lạnh: 7.959 ms, working set 390,97 MiB, private memory 227,66 MiB;
- lần ấm: 2.413 ms, working set 440,82 MiB, private memory 280,18 MiB.
- smoke test cuối sau tối ưu: 1.622 ms, working set 587,26 MiB, private memory 473,68 MiB.

Các số liệu này bao gồm bốn process Chromium/Electron, biến động mạnh theo cache và trạng thái máy, nên không tương đương RAM riêng của renderer. Cần tạo installer thực tế trước khi đo kích thước cài đặt và startup trên máy sạch.

## Hồi quy

- TypeScript: đạt với `npm run lint`.
- Unit/integration: 130/130 đạt với `npm test`.
- Web production build: đạt.
- Desktop production build: đạt.
- Hash đầu ra Quick Translator không đổi ở cả bốn kích thước benchmark.
- Oracle kiểm tra thuật toán 0/1/2, ưu tiên Names, chữ phồn thể, cụm bỏ qua, Luật Nhân và khóa dài đều đạt.

Chưa xác nhận APK cuối cùng do giới hạn tải Gradle nêu trên. Việc đo installer/cài đặt Windows cũng chưa áp dụng vì dự án chưa cấu hình công cụ đóng gói.
