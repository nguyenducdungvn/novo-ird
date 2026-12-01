# Bàn giao: Image Remove Deadlines v1.3

23/11/2026 · Nguyễn Đức Dũng (PHATECO) · Tấm NOVO-22W SN 18024A

Bổ sung cho **Bàn giao v1.2** (gồm v1.2.1, v1.2.2). Bản v1.3 chỉ sửa giao diện; thuật toán, file xuất và cách xử lý thư mục giữ nguyên như v1.2.2.

| File trong `D:\NDT Training Book\DR TIFF Analysis\Image Remove Deadlines` | Nội dung |
|---|---|
| `Image Remove Deadlines v1.3.html` | Ứng dụng v1.3 (≈ 369 KB) |
| `Image Remove Deadlines v1.2.html` | Bản v1.2.2, không đổi, giữ để đối chiếu |
| `Nguon v1.3\` | Mã nguồn v1.3: `core1–5.js`, `seed_18024A.js`, `worker.js`, `ui.html`, `build.py`, `parts\`, `thu_nghiem\` (thêm `ui13.py`) |
| `Ket qua thu nghiem v1.3 v1.4\v13_*.jpg` | Ảnh chụp giao diện v1.3 |

**Dựng lại:** trong `Nguon v1.3`, chạy `python build.py "..\Image Remove Deadlines v1.3.html" 23/11/2026`. Tham số thứ hai là ngày dựng hiện trong About; bỏ trống thì lấy ngày hôm nay. Từ v1.3, `build.py` tự ghép thêm `core6.js` nếu có.

## 1. Bốn thay đổi theo yêu cầu

| Yêu cầu | Đã làm |
|---|---|
| Đóng hết ảnh thì mất lời nhắc ban đầu, chỉ còn "Chưa có ảnh." | Thanh bên dùng chung một lời nhắc cho lúc mới mở app và lúc đã đóng hết ảnh: *Chưa có ảnh. Bấm **Mở ảnh…** hoặc kéo thả file TIFF vào cửa sổ…* Lời nhắc giữa khung xem (*Mở ảnh TIFF của NOVO để bắt đầu* + nút *Mở ảnh…*) cũng hiện lại. Mục *Ống & gợi ý chụp ảnh 2* ghi hướng dẫn thay cho "Chưa có ảnh." |
| Nút *Chạy & chấm điểm* nằm dưới, phải cuộn mới thấy | Thêm nút xanh lá **▶ Chạy & chấm điểm** trên thanh trên cùng, ngay cạnh *Mở ảnh…*. Nút cũ ở cuối mục Thuật toán giữ nguyên. Hai nút gọi cùng một hàm và cùng bật / tắt (khi chưa có ảnh thì cả hai mờ) |
| Bảng kết quả chiếm nhiều chỗ | Thêm nút **▾ Thu gọn** ở đầu bảng *Kết quả và chấm điểm*: bảng ẩn, chỉ còn dòng tiêu đề (vẫn ghi kết quả được gợi ý). Bấm **▴ Hiện bảng (n)** để hiện lại, n là số kết quả của ảnh đang chọn. App nhớ lựa chọn cho lần mở sau |
| Thêm mục About bên phải nút Hướng dẫn | Nút **About**: tên app, phiên bản, ngày dựng, detector, môi trường chạy, các mốc phiên bản, **© 2026 PHATECO. Bảo lưu mọi quyền.**, liên hệ **nddung@phateco.com** (bấm để gửi thư), lưu ý về số đo. Phím Esc đóng About / Hướng dẫn |

Mục *Hướng dẫn* thêm phần **Mới trong v1.3**.

## 2. Lỗi phát hiện thêm và đã sửa
1. **Lời nhắc giữa khung xem bị che từ v1.0.** Các khung xem (nền đen) được thêm vào sau lời nhắc trong cấu trúc trang nên đè lên nó, kể cả lúc mới mở app. Đã đặt lời nhắc lên trên (`z-index`).
2. **Nút *Đóng* của Hướng dẫn có thể đóng nhầm ảnh.** Đoạn mã gán nút ✕ cho từng ảnh chọn mọi phần tử `[data-close]` trên trang, trong đó có nút *Đóng* của Hướng dẫn (`data-close="1"`). Bấm *Đóng* Hướng dẫn khi đang mở ảnh số 1 sẽ đóng luôn ảnh đó. Đã giới hạn trong danh sách ảnh (`#imgs [data-close]`).
3. **Dòng gợi ý của bảng kết quả còn sót** sau khi đóng hết ảnh. Đã xoá và khoá nút *Báo cáo PDF* / *Xuất ảnh*.
4. **Ô chọn nguồn của khung xem trống** ngay sau khi mở ảnh (chỉ có sau khi chạy thuật toán). Đã cập nhật ngay khi chọn ảnh.
5. Nút ở đầu bảng kết quả bị xuống dòng khi cửa sổ hẹp: dòng gợi ý co lại và cắt bằng "…", rê chuột để xem đủ.

## 3. Kiểm thử (Chrome tự động, ảnh ống mô phỏng SIM-P01, không lỗi JavaScript)
| Thử | Kết quả |
|---|---|
| Mới mở app | Lời nhắc ở thanh bên và giữa khung xem; ▶ Chạy mờ |
| Mở ảnh → Hướng dẫn → *Đóng* | Ảnh vẫn mở (trước khi sửa: bị đóng) |
| ▶ Chạy trên thanh trên | Chạy và chấm như nút cũ |
| ▾ Thu gọn / ▴ Hiện bảng (2) | Khung xem cao thêm theo chiều cao bảng (trên ảnh thử: 681 → 766 px với 2 kết quả; bảng tối đa 38% chiều cao cửa sổ) |
| About | Hiện đủ phiên bản, bản quyền, email |
| Đóng ảnh cuối | Lời nhắc ban đầu hiện lại ở cả hai chỗ; ▶ Chạy mờ |

**Chưa thử:** Chrome/Edge thật trên máy anh.

## 4. Đúc rút kinh nghiệm
1. **Trạng thái rỗng phải giống nhau dù đến từ đâu.** Lúc khởi động và lúc đóng hết ảnh đi qua hai đoạn mã khác nhau; dùng chung một hằng (`EMPTY_HINT`) và kiểm thử cả trạng thái "sau khi xoá", không chỉ lúc mở app.
2. **Lớp phủ `position:absolute` có thể bị phần tử thêm sau che.** Kiểm tra bằng ảnh chụp màn hình thật, không chỉ bằng thuộc tính `display`.
3. **Bộ chọn phần tử phải giới hạn theo vùng.** `querySelectorAll('[data-close]')` toàn trang đã gây lỗi đóng nhầm ảnh mà không ai thấy từ v1.2.
4. **Nút trùng chức năng**: gọi cùng một hàm, đồng bộ trạng thái trong một chỗ (`setRunEnabled`), để không lệch nhau.
5. **Đổi kích thước vùng xem thì phải vẽ lại canvas** (sau khi bố cục cập nhật); lưu lựa chọn giao diện trong localStorage (`ird.fold`).

## 5. Còn tồn
- [ ] Mở `Image Remove Deadlines v1.3.html` bằng Chrome/Edge thật.
- [ ] Các mục tồn của v1.2 / v1.2.2 (MER mở bằng NOVO-DR Touch, HDR chưa tăng cường cục bộ, …) giữ nguyên.

## 6. Gợi ý tiếp theo (giao diện)
1. Phím tắt **R** = Chạy & chấm điểm, **T** = thu gọn bảng; hiện danh sách phím tắt trong About.
2. Thanh bên thu gọn theo mục (Hiệu chuẩn, Bản đồ line, Thuật toán) để màn hình nhỏ vẫn thấy hết.
3. Nhớ kích thước bảng kết quả (kéo được) thay cho chỉ bật / tắt.
4. Giao diện tiếng Anh (tồn từ v1.0).

## Quy ước mã (v1.3)
- `ui.html`: `EMPTY_HINT`; `setRunEnabled(on)`; nút `#bRunTop` gọi `#bRun.onclick`; `applyFold()`, `S.fold`, `#bFold`, CSS `#bottom.fold`; modal `#mAbout` / `#aboutBody`, nút `#bAbout`, `BUILD_DATE` (thay khi dựng); phím Esc đóng modal.
- `core5.js`: `R.VERSION = '1.3'`.
- `build.py`: tham số thứ hai là ngày dựng; tự ghép `core6.js` nếu có.
