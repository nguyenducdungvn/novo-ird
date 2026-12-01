# NOVO IRD — Image Remove Deadlines

Ứng dụng web chạy offline để sửa line lỗi (dead line, line lệch độ nhạy) trên ảnh DR của tấm NOVO (TIFF 16-bit), giữ nguyên thành ống và chỉ thị, kèm công cụ **Đo và xem sơ bộ**: đo chiều dày thành ống, dò nhiều ống và ống cong, bản đồ bất thường trong lòng ống.

- Địa chỉ: **https://novo-ird.phateco.vn** (bản mới nhất)
- Bản cố định: **/v1.5/**, bản trước để quay lại: **https://novo-ird.phateco.vn/v1.4/** (nhánh `release-v1.4`)
- Sau lần mở đầu, trang chạy được khi mất mạng và cài được như ứng dụng (Chrome / Edge).
- Chạy trên Chrome hoặc Edge, không cần cài đặt. Ảnh được xử lý ngay trong trình duyệt, không gửi lên máy chủ. Ảnh gốc không bao giờ bị ghi.

## Cấu trúc kho
| Đường dẫn | Nội dung |
|---|---|
| `index.html` | Ứng dụng, bản mới nhất (một file, tự chứa) — hiện là v1.5 |
| `sw.js`, `manifest.webmanifest`, `icon-*.png`, `favicon.ico` | Chạy offline / cài như ứng dụng |
| `v1.4/index.html`, `v1.5/index.html`… | Bản cố định từng phiên bản |
| `src/v1.x/` | Mã nguồn: `core1–6.js`, `worker.js`, `ui.html`, `build.py`, `thu_nghiem/` |
| `docs/` | Biên bản bàn giao từng phiên bản |
| `CNAME` | Tên miền `novo-ird.phateco.vn` cho GitHub Pages |

## Dựng lại
```
cd src/v1.5
python build.py ../../index.html 01/12/2026      # bản mới nhất
cd ../v1.4
python build.py ../../v1.4/index.html 23/11/2026  # bản v1.4
```

## Quay lại bản cũ
Bản mới nhất nằm ở `index.html`. Mỗi bản đều giữ ở thư mục riêng (`/v1.4/`) và có thẻ git (`v1.4`). Mỗi bản còn có nhánh `release-v1.x`. Muốn đưa trang chính về v1.4: chép `v1.4/index.html` đè lên `index.html` rồi đẩy lên cả `main` và `gh-pages`. Chi tiết trong `docs/Ban giao Image Remove Deadlines v1.5.md`.

## Bản quyền
© 2026 PHATECO. Bảo lưu mọi quyền. Liên hệ: nddung@phateco.com
