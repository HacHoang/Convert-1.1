# Đưa bản web Hermes lên Cloudflare Pages qua GitHub

Cloudflare Pages lấy mã từ nhánh `main` của repository [HacHoang/Convert-1.1](https://github.com/HacHoang/Convert-1.1), tự build và triển khai mỗi khi nhánh này được cập nhật. Bản web cần cả thư mục `dist` (giao diện) và `functions/api/auth/` (đăng nhập Google); không chọn cách chỉ upload tệp tĩnh.

## Thiết lập lần đầu

1. Đăng nhập [Cloudflare Dashboard](https://dash.cloudflare.com/), vào **Workers & Pages → Create → Pages → Import an existing Git repository**. Kết nối GitHub và chọn `HacHoang/Convert-1.1`.
2. Chọn **production branch `main`**, **build command `npm ci && npm run build`**, **output directory `dist`**, **root directory** để trống. Dùng Node.js 22 hoặc mới hơn. Vì repository còn `bun.lock` cũ, đặt thêm biến build `SKIP_DEPENDENCY_INSTALL=1` để Cloudflare không tự chạy Bun trước lệnh npm.
3. Trong **Settings → Variables and Secrets** của Pages, đặt cả Production và Preview:
   - `GOOGLE_CLIENT_ID`: OAuth Client ID loại Web application trong Google Auth Platform.
   - `AUTH_COOKIE_SECRET`: chuỗi bí mật ngẫu nhiên ít nhất 32 ký tự; tạo riêng và **không** đưa vào GitHub. Có thể tạo bằng `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"` trên máy của bạn.
4. Tạo deployment, lấy địa chỉ `https://<tên-dự-án>.pages.dev`. Trong [Google Auth Platform](https://console.cloud.google.com/auth/clients), thêm đúng địa chỉ này vào **Authorized JavaScript origins**. Nếu dùng tên miền riêng, thêm cả origin HTTPS của tên miền đó. Không cần Google Client Secret hay redirect URI cho nút đăng nhập hiện tại.
5. Deploy lại sau khi đặt biến môi trường. Thử mở trang chủ, một đường dẫn sâu, đăng nhập/đăng xuất Google, dịch và đọc truyện. Mở `/api/auth/config` để kiểm tra `configured: true`; nếu là `false`, xem lại hai biến môi trường.

Nếu chưa có OAuth Client ID, vẫn có thể đưa giao diện lên trước; đăng nhập Google sẽ hiện chưa cấu hình. Truyện và từ điển lưu trong trình duyệt, **chưa đồng bộ giữa các máy**. VieNeu native chưa chạy trên bản web; bản web chỉ dùng giọng đọc có sẵn trong hệ điều hành/trình duyệt.

## Cập nhật sau này

Đưa thay đổi lên `main` của GitHub; Cloudflare tự build và tạo bản mới. Có thể xem kết quả trong mục **Deployments**, và trở về deployment trước nếu bản mới gặp lỗi. Không lưu khóa bí mật trong repository hoặc trong biến `VITE_*` vì những biến đó sẽ xuất hiện trong mã gửi tới trình duyệt.

API đăng nhập Cloudflare dùng cookie `Secure`, `HttpOnly`, `SameSite=Lax`; phiên có hạn 8 giờ. Khác máy chủ Express cũ, phiên được ký bằng `AUTH_COOKIE_SECRET` nên chạy được trên nhiều Cloudflare instance mà không cần kho phiên. Đổi secret sẽ làm các phiên hiện tại phải đăng nhập lại.

Tài liệu Cloudflare: [kết nối GitHub](https://developers.cloudflare.com/pages/get-started/git-integration/), [thiết lập build](https://developers.cloudflare.com/pages/configuration/build-configuration/), [Pages Functions](https://developers.cloudflare.com/pages/functions/get-started/).
