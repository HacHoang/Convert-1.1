# Kế hoạch đưa giọng VieNeu vào Hermes

**Trạng thái:** kế hoạch, chưa triển khai. **Phạm vi:** Hermes trên Windows và Android.

## Kết quả người dùng sẽ thấy

Hermes vẫn cho dùng **giọng tiếng Việt có sẵn trên máy**. Nếu máy không có giọng phù hợp, Hermes hiện nút **Tải giọng VieNeu**. Người dùng xem dung lượng, bấm tải một lần, rồi có thể nghe truyện **không cần Internet**. Sau khi tải, họ có thể đổi qua lại giữa giọng hệ thống và VieNeu trong Cài đặt.

Không ép mọi người tải mô hình: bản cài Hermes ban đầu vẫn gọn. Lần tải đầu cần mạng và đủ chỗ trống. Hermes không gửi nội dung truyện lên máy chủ để tạo giọng đọc.

| Tình huống | Hermes nên làm gì |
| --- | --- |
Máy có giọng tiếng Việt, chưa tải VieNeu | Đọc bằng giọng hệ thống; vẫn cho tải VieNeu nếu muốn. |
Máy không có giọng tiếng Việt, chưa tải VieNeu | Giải thích ngắn gọn và đưa nút **Tải giọng VieNeu**; không đọc sai bằng giọng ngôn ngữ khác. |
Đã tải VieNeu | Cho chọn một trong hai nguồn giọng; VieNeu hoạt động offline. |
Tải lỗi hoặc hết dung lượng | Báo lý do, cho thử lại; không làm hỏng giọng đang dùng. |
Đang dùng trên trình duyệt web | Chỉ dùng giọng hệ thống; giải thích tính năng VieNeu cần bản app Windows/Android. |

## Chọn cách làm

- Dùng **VieNeu-TTS v3 Nano**, bản ONNX dành cho CPU và thiết bị di động, với các giọng dựng sẵn. Bản Nano hiện còn ở giai đoạn preview, nên phải kiểm tra chất lượng trước khi phát hành rộng rãi. [Nguồn mô hình](https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Nano).
- Viết **bộ máy đọc bằng Rust** dùng chung logic cho Windows và Android. Dùng thư viện ONNX Runtime để chạy mô hình; tận dụng lõi Rust của [SEA-G2P](https://github.com/pnnbao97/sea-g2p) để xử lý cách phát âm tiếng Việt. Mã Python của [VieNeu-TTS](https://github.com/pnnbao97/VieNeu-TTS) là bản tham chiếu để so sánh kết quả, **không** chạy Python hay mở máy chủ TTS trong app.
- Tích hợp bộ máy Rust vào app theo từng nền tảng: Windows nối với Electron bằng một tiến trình/luồng nội bộ; Android nối với Capacitor qua cầu native. Cả hai dùng chung quy tắc chọn giọng và điều khiển phát. Chi tiết kỹ thuật sẽ chốt sau bước thử nghiệm đầu tiên.
- Chỉ tải **những tệp cần để đọc bằng giọng dựng sẵn**: mô hình, cấu hình, dữ liệu giọng và từ điển phát âm. Chưa làm nhân bản giọng, không tải các tệp chỉ phục vụ tính năng đó.
- Mô hình Nano được công bố khoảng **280 MB để tải/chạy**, nhưng còn dữ liệu phát âm và thành phần native; dung lượng thực tế trên Windows/Android phải đo trước khi hiện con số trong app. [Nguồn kích thước](https://huggingface.co/pnnbao-ump/VieNeu-TTS-v3-Nano).

## Các bước triển khai

### 1. Thử nghiệm kỹ thuật trước khi sửa giao diện

Tạo bản Rust tối thiểu đọc được một đoạn tiếng Việt bằng VieNeu Nano trên Windows và điện thoại Android thật. Đối chiếu âm thanh với bản Python tham chiếu; đo thời gian bắt đầu đọc, tốc độ đọc, RAM, pin/nhiệt trên Android và dung lượng tải/lưu trữ. Thử câu dài, dấu câu, số, tên riêng và đoạn truyện nhiều chương.

**Điều kiện qua bước:** cả hai nền tảng phát được âm thanh rõ, không làm đứng giao diện; chất lượng và tốc độ đủ để nghe truyện liên tục. Nếu Android không đạt, báo số đo và xem lại mô hình/cấu hình trước khi tích hợp sâu.

### 2. Tạo bộ máy đọc và bộ tải mô hình

Viết lớp điều khiển chung với các lệnh: đọc, tạm dừng, tiếp tục, dừng, chuyển đoạn, đổi tốc độ và nhận tiến độ. Chia truyện theo câu/đoạn và chuẩn bị sẵn đoạn kế tiếp để giảm khoảng lặng; không giữ toàn bộ âm thanh cả cuốn trong RAM. Chạy tạo âm thanh ngoài luồng giao diện; khi dừng/chuyển chương phải hủy việc tạo âm thanh cũ.

Bộ tải cần hiện dung lượng và tiến độ, cho thử lại khi mất mạng, kiểm tra chỗ trống và kiểm tra tệp sau khi tải. Lưu mô hình trong vùng dữ liệu riêng của app để dùng offline; cho phép xóa mô hình để lấy lại dung lượng. Chỉ thông báo “đã sẵn sàng” sau khi thử nạp thành công.

### 3. Nối vào Hermes, vẫn giữ giọng hệ thống

Giữ cách đọc hiện có trong [speechEngine.ts](../src/utils/speechEngine.ts) như một nguồn giọng. Thêm bộ chọn nguồn giọng ở tầng điều khiển đọc, để màn [dịch nhanh](../src/components/views/TranslateView.tsx), [đọc truyện](../src/components/LibraryReader.tsx) và nút thử giọng trong [Cài đặt](../src/components/views/SettingsView.tsx) cùng dùng một lựa chọn. Thay [hướng dẫn cài giọng](../src/components/VoiceSetupDialog.tsx) bằng lựa chọn rõ ràng: dùng giọng hệ thống nếu có, hoặc tải VieNeu.

Cài đặt cần có: **Nguồn giọng**, **Giọng VieNeu** (khi đã tải), **Tốc độ**, **Thử giọng**, **Dung lượng đang dùng**, **Kiểm tra cập nhật** và **Xóa giọng đã tải**. Không tự chuyển nguồn giọng trong lúc người dùng đang nghe. Nếu VieNeu gặp lỗi, báo lỗi và đề nghị chuyển sang giọng hệ thống **chỉ khi giọng đó thực sự có sẵn**.

### 4. Hoàn thiện riêng cho Windows và Android

- **Windows:** đóng gói bộ máy Rust trong ứng dụng Electron, chạy nội bộ, không cần người dùng cài Rust/Python; kiểm tra sau khi cài mới và nâng cấp Hermes.
- **Android:** đóng gói thư viện native đúng kiến trúc máy; quản lý âm thanh để nghe tiếp khi khóa màn hình, có nút phát/tạm dừng trong thông báo và xử lý cuộc gọi/tai nghe. Kiểm tra trên máy Android cấu hình thấp, không chỉ máy giả lập.
- **Bản web trên `localhost:3000`:** vẫn kiểm tra được giọng hệ thống và giao diện; thử VieNeu thật phải dùng bản Windows hoặc APK Android. Không hiển thị nút tải mô hình nếu bản web không thể chạy nó.

### 5. Cập nhật mô hình mà không làm mất khả năng nghe offline

Mỗi gói mô hình có **số phiên bản**, danh sách tệp, dung lượng, bản Hermes tối thiểu và mã kiểm tra SHA-256; khóa nguồn tải vào một bản phát hành cụ thể, không tải “bản mới nhất” không kiểm soát. Kiểm tra giấy phép và thông tin ghi công của mô hình, giọng dựng sẵn, SEA-G2P và ONNX Runtime khi đóng gói.

Khi có bản mới, Hermes thông báo và để người dùng quyết định tải. Bản mới được tải vào chỗ tạm, kiểm tra toàn bộ, thử nạp rồi mới thay bản đang dùng. **Giữ bản cũ cho đến khi bản mới chạy được**; nếu lỗi thì quay lại bản cũ. Có thể xóa bản cũ sau khi cập nhật thành công và người dùng không còn phiên đọc đang chạy.

**Phân biệt hai kiểu cập nhật:** nếu chỉ thay tệp mô hình và vẫn tương thích thì cập nhật trong app; nếu thuật toán Rust hoặc giao diện kết nối thay đổi thì phải cập nhật cả Hermes. Không buộc người dùng cập nhật mô hình chỉ để mở app hoặc nghe bản đã tải khi offline.

## Kiểm tra trước khi phát hành

- Trên máy **không có giọng tiếng Việt**, tải VieNeu xong thì đọc được truyện; tắt Wi-Fi vẫn đọc, tạm dừng, tiếp tục, chuyển đoạn và đổi chương được.
- Trên máy **có giọng tiếng Việt**, giọng hệ thống vẫn hoạt động như cũ dù chưa tải VieNeu. Người dùng tự đổi nguồn giọng được.
- Đóng/mở app, mất mạng giữa lúc tải, hết chỗ trống và mô hình bị lỗi đều có thông báo dễ hiểu; không làm mất sách hoặc bản VieNeu đang dùng.
- Đọc một chương dài không treo giao diện, không tăng RAM liên tục; Android vẫn phát khi khóa màn hình và dừng đúng khi người dùng bấm dừng.
- Cập nhật mô hình thành công rồi dùng offline; cập nhật hỏng tự trở về bản cũ. Gỡ mô hình trả lại dung lượng.
- Không có nội dung truyện đi tới dịch vụ TTS bên ngoài; bản cài Windows và Android có đủ giấy phép/ghi công cần thiết.

## Thứ tự phát hành đề xuất

1. **Bản thử nội bộ Windows + Android:** chứng minh Rust/Nano chạy thật, công bố số đo và chất lượng mẫu.
2. **Bản beta Windows:** tải mô hình, chọn hai nguồn giọng, nghe truyện offline, kiểm tra lỗi tải và phát dài.
3. **Bản beta Android:** cùng chức năng, thêm phát khi khóa màn hình và kiểm tra pin/RAM trên máy thật.
4. **Bản chính thức:** cập nhật/khôi phục mô hình an toàn, hướng dẫn người dùng, ghi công và bộ kiểm thử phát hành.

**Chưa cam kết ngày phát hành hoặc con số hiệu năng** trước bước thử nghiệm. Tiêu chí quyết định là nghe truyện ổn định trên thiết bị thật, không chỉ chạy được một câu mẫu.
