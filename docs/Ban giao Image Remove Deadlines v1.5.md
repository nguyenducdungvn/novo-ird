# Bàn giao: Image Remove Deadlines v1.5 — xuất bản web novo-ird.phateco.vn

01/12/2026 · Nguyễn Đức Dũng (PHATECO)

Bổ sung cho **Bàn giao v1.4** (Đo và xem sơ bộ) và **v1.3** (giao diện). Phần này gồm:

- Xuất bản v1.4 lên GitHub và GitHub Pages với tên miền `novo-ird.phateco.vn`.
- Rà soát, sửa lỗi và hoàn thiện thành **v1.5**, xuất bản lại.
- Giữ nguyên v1.4 để quay lại nếu v1.5 không như ý.

Thuật toán sửa line (v1.0–v1.2.2) **không đổi**. Lõi đo (`core6.js`) chỉ sửa hai chỗ nhỏ, kết quả đo trùng v1.4.

## 1. Xuất bản
| Mục | Trạng thái |
|---|---|
| Kho `github.com/nguyenducdungvn/novo-ird` | Đã đẩy. Nhánh `main` (nguồn + trang), `gh-pages` (bản sao để GitHub Pages xuất bản), **`release-v1.4`** (đóng băng v1.4), **`release-v1.5`** |
| Trang chính `/` (`index.html`) | **v1.5** |
| Bản cố định | `/v1.4/` (v1.4, không đổi một byte), `/v1.5/` |
| `CNAME` | `novo-ird.phateco.vn` |
| Mã nguồn | `src/v1.4/`, `src/v1.5/` (dựng lại trùng từng byte với `index.html`) |
| Bàn giao | `docs/` (v1.3, v1.4, v1.5) |

**Anh cần làm thêm (tôi không làm được từ đây):**

1. **DNS của phateco.vn:** thêm bản ghi **CNAME** `novo-ird` → `nguyenducdungvn.github.io.`
2. **GitHub → kho novo-ird → Settings → Pages:**
   - *Source*: *Deploy from a branch*, nhánh **`gh-pages`**, thư mục **/ (root)**. Nếu GitHub đã tự bật Pages khi nhận nhánh `gh-pages` thì mục này đã có sẵn.
   - *Custom domain*: `novo-ird.phateco.vn`. Đợi kiểm tra DNS xong thì tích **Enforce HTTPS**.
3. Mở `https://novo-ird.phateco.vn` và `https://novo-ird.phateco.vn/v1.4/`. Góc trên trái phải hiện v1.5 và v1.4.

Lý do tôi không làm được: đường mạng của phiên làm việc chặn API cấu hình Pages của GitHub và chặn truy cập `github.io` / DNS, nên tôi không bật được Pages, không gắn được tên miền và không kiểm tra được trang đã lên chưa. Đẩy **thẻ git** `v1.4` cũng bị từ chối, nên tôi dùng nhánh `release-v1.4` thay cho thẻ.

## 2. Quay lại v1.4 nếu v1.5 không như ý
- **Ngay lập tức, không sửa gì:** dùng `https://novo-ird.phateco.vn/v1.4/`. About của v1.5 cũng có link *mở bản trước v1.4*.
- **Đưa trang chính về v1.4:**
  1. chép `v1.4/index.html` đè lên `index.html`;
  2. commit, đẩy lên cả `main` và `gh-pages`;
  3. hoặc nhờ Claude: "đưa novo-ird về v1.4".

  Service worker dùng chiến lược *mạng trước*, nên máy có mạng thấy bản mới ngay. Muốn gỡ hẳn phần chạy offline thì xoá thêm `sw.js` (trình duyệt sẽ dùng bản đã lưu tới khi có mạng lại).
- **File trên máy:** `Image Remove Deadlines v1.4.html` vẫn dùng bình thường (mở trực tiếp, không cần mạng).

## 3. Rà soát và thay đổi v1.5
| # | Phát hiện khi rà soát | Đã làm trong v1.5 |
|---|---|---|
| 1 | **Lỗi v1.4:** chọn công cụ *1. Đường vẽ* hoặc *3b. Đo từ một điểm* làm công cụ đầu tiên thì bảng đo (có hướng dẫn) không tự mở | Mở bảng ngay khi chọn công cụ |
| 2 | Phép đo mất khi đóng ảnh / tải lại trang | **Lưu phép đo tay trong trình duyệt** theo tên + cỡ file; mở lại đúng ảnh thì hiện lại, ghi *đã lưu*. *Xoá (ảnh này)* xoá cả bản lưu. Kết quả tự dò ống và bản đồ bất thường không lưu (chạy lại vài giây) |
| 3 | Chỉ có CSV tải về; không có báo cáo đo | **Báo cáo đo PDF** một trang A4: ảnh khung đang chọn đúng như đang hiển thị (có lớp đo), bảng phép đo, bảng ống, 10 vùng bất thường nổi bật, ghi chú phương pháp, ô ký Người đo / Người kiểm tra |
| 4 | CSV chỉ tải về | **CSV và PDF đo ghi cạnh ảnh gốc** (`<tên>_do.csv`, `_do.pdf`) theo nơi lưu của hộp *Xuất* (cùng thư mục / `IRD_xuat` / thư mục khác / tải về). Huỷ hộp chọn thư mục thì tải về |
| 5 | Dễ đo nhầm trên ảnh gốc còn line | Bảng đo **cảnh báo** khi khung đang chọn là ảnh gốc còn line chưa sửa |
| 6 | Đường vẽ dọc thành: khi một điểm bị lật phía ngoài/trong, đoạn "đo lại" của v1.4 gọi lại y hệt lần đầu (không có tác dụng) | Thêm ràng buộc phía ngoài (`opt.dirOut`) vào `analyzeProfile`; mọi điểm cùng phía với điểm đầu |
| 7 | Bản đồ bất thường có vùng giả ở hai đầu dải duỗi thẳng | Bỏ 16 px hai đầu mỗi ống |
| 8 | Lỗi bất ngờ chỉ hiện trong console, người dùng không thấy | **Bắt lỗi toàn cục**: ghi *Lỗi: …* vào Nhật ký. Luồng xử lý (worker) hỏng thì báo và giải phóng các lệnh đang chờ (trước đây treo màn "đang xử lý") |
| 9 | Dùng nhiều thao tác lặp | **Phím tắt:** R chạy & chấm, T thu gọn bảng, M menu Đo, D đo theo đường vẽ, P đo từ một điểm (cùng F, 1, H, O, Esc sẵn có); liệt kê trong About |
| 10 | Bản web cần dùng ngoài hiện trường | **PWA:** `sw.js` (mạng trước, mất mạng dùng bản đã lưu), `manifest.webmanifest`, biểu tượng 192/512, `favicon.ico`. Sau lần mở đầu, trang mở được khi mất mạng; cài được như ứng dụng trên Chrome / Edge. Chỉ bật ở trang gốc khi mở qua http(s), không bật khi mở file trên máy hay ở `/v1.x/` |
| 11 | About chưa có bản trước, phím tắt | About thêm mốc v1.5, phím tắt, link *mở bản trước v1.4* (khi mở trên web) |
| 12 | Trang chưa có biểu tượng, mô tả | Thêm biểu tượng, `meta description`, `theme-color` |

**Đã thử nhưng bỏ:** bù độ nhoè trên ảnh thật.
- Ở v1.4, mô hình thành ống không khớp đủ tốt trên ảnh thật (sai số 0,018–0,03, gấp 4–6 lần nhiễu), nên ảnh thật chỉ có số đỉnh–mép.
- Tôi thử thêm vào mô hình nhoè một đuôi tán xạ (Gauss + Laplace), và coi dữ liệu nền cháy là dữ liệu bị cắt ngưỡng.
- Trên vùng cắt thật 24-V-010 2 ok, sai số không giảm (0,018–0,02), t mô hình vô lý (21–25 px so với đỉnh–mép 35–37), chạy chậm gấp 5 lần.
- Profile thật: đỉnh tiếp tuyến rất yếu (nổi ≈ 0,05), lòng ống có chất lỏng làm D tăng dần về phía thành. Mô hình vật lý đơn giản không mô tả được. Đã hoàn lại mô hình v1.4.

## 4. Kiểm thử (01/12/2026)
**Lõi (Node):** SIM-BEND, SIM-P01 cho kết quả **trùng v1.4**:
- ống 1: OD 358,5, thành 30,2 / 29,6, cút 90°, R 493;
- ống 2: 18,3 / 18,2;
- bản đồ ra đủ 2 hố + 1 cặn (SIM-BEND), ăn mòn trong + hố ngoài + cặn (SIM-P01);
- đường vẽ dọc thành phải trên vùng cắt ảnh thật 24-V-010 2 ok: 34/34 điểm, trung vị 35,6 px, cùng một phía (như v1.4).

**Giao diện (Chrome tự động), không lỗi JavaScript:**

| Bài thử | Kết quả |
|---|---|
| `ui13.py` (tính năng v1.3) | Đạt |
| `ui14.py` (SIM-BEND, 4 công cụ) | Số đo trùng v1.4 (18,3 / 18,2 / 29,5 / 29,4 / 29,7 px); CSV 330 dòng |
| `ui14_anh_that.py` (vùng cắt thật) | 2 ống (35,4 / 36,0; nhánh OD 195), bấm điểm 34,9 / 36,9 px |
| `ui15.py` qua http://localhost (giống GitHub Pages) | Service worker hoạt động; **tải lại khi mất mạng vẫn mở v1.5**; `/v1.4/` vẫn là v1.4; R chạy (9 kết quả), T thu gọn, M mở menu, P vào công cụ đo điểm; 2 phép đo lưu (874 byte) và **khôi phục sau khi tải lại trang**; báo cáo PDF đúng tiếng Việt; CSV; nơi lưu "cạnh ảnh gốc" khi trình duyệt không cho thư mục thì tải về, không treo; lỗi giả lập ghi vào Nhật ký |

Kiểm thử phát hiện và đã sửa: lỗi số 1 ở bảng trên; trang `/v1.4/` xin `/favicon.ico` bị 404 (đã thêm file).

**Chưa thử:**
- trang thật trên `novo-ird.phateco.vn` (cần anh làm mục 1);
- Chrome / Edge thật với ảnh nguyên khổ;
- hộp chọn thư mục thật khi lưu cạnh ảnh gốc từ trang web (chạy thử ở đây không có hộp chọn).

## 5. Đúc rút kinh nghiệm
1. **Xuất bản qua đường mạng bị giới hạn:**
   - đẩy mã (git push nhánh) được, nhưng API cấu hình Pages, thẻ git và truy cập `github.io` / DNS bị chặn;
   - phải dùng nhánh `gh-pages` + file `CNAME`, dùng nhánh `release-*` thay thẻ, và giao phần DNS / Settings cho chủ kho, kèm hướng dẫn kiểm tra.
2. **Luôn giữ đường lui khi phát hành bản thử:** thư mục `/v1.4/` cố định + nhánh `release-v1.4` + link trong About. Service worker phải là **mạng trước**: nếu cache trước, quay lại bản cũ sẽ bị bản lưu che mất.
3. **Kiểm thử qua http như trên web thật** (`python -m http.server`), không chỉ mở `file://`: service worker, manifest, đường dẫn tương đối của `/v1.x/`, 404 favicon chỉ lộ ra khi chạy qua http.
4. **Bài thử của chính mình cũng cần rà:**
   - lỗi "bảng không tự mở" của v1.4 bị che vì bài thử v1.4 luôn chạy công cụ 2 trước;
   - thứ tự thao tác trong bài thử phải đa dạng như người dùng thật;
   - cấu hình đặt vào localStorage chỉ có hiệu lực sau khi tải lại trang.
5. **Không thêm tham số cho mô hình khi chưa có dữ liệu chuẩn.** Mô hình phức tạp hơn khớp không tốt hơn mà chậm hơn. Muốn bù sai số đo trên ảnh thật cần **ống mẫu đã biết chiều dày** chụp cùng điều kiện, rồi hiệu chuẩn thực nghiệm.
6. **Lưu trạng thái theo "tên + cỡ file"** là đủ để nhận lại đúng ảnh mà không phải băm cả file. Chỉ lưu các trường cần vẽ lại (≈ 0,4 KB mỗi điểm đo), không lưu profile.

## 6. Còn tồn
- [ ] Anh làm mục 1 (DNS, Pages), rồi kiểm tra `novo-ird.phateco.vn` và `/v1.4/`.
- [ ] Kiểm tra thực tế v1.5 với ảnh nguyên khổ. Nếu không như ý: dùng `/v1.4/` hoặc đưa trang chính về v1.4 (mục 2).
- [ ] Sai số đo trên ảnh thật chưa hiệu chuẩn (cần ống mẫu biết chiều dày, chụp cùng điều kiện).
- [ ] Phép đo lưu trong trình duyệt của từng máy (xoá dữ liệu trình duyệt là mất). Muốn chia sẻ thì dùng CSV / PDF.
- [ ] Các mục tồn của v1.4 (SDD/OFD nhập tay, chưa quy ΔD ra mm, chạy công cụ 2/3 trong luồng giao diện) và v1.2.

## 7. Gợi ý tiếp theo
1. **Hiệu chuẩn chiều dày bằng ống mẫu:** chụp ống mẫu đã biết chiều dày cùng điều kiện, đo bằng app, lập bảng hệ số bù theo chiều dày / độ nhoè, lưu theo tấm detector.
2. **Báo cáo đo nhiều trang:** profile chiều dày dọc từng thành, ảnh phóng to từng vùng bất thường; gộp vào báo cáo xử lý ảnh của v1.2.
3. **Mở phiên đo từ file:** nạp lại `_do.csv` (hoặc thêm `_do.json`) để tiếp tục đo trên máy khác.
4. **Theo dõi theo thời gian (CML)** trên trang web: kho dữ liệu đo theo vị trí, đồ thị chiều dày theo ngày chụp (cần nơi lưu chung).
5. **Chạy công cụ 2 / 3 trong worker** cho ảnh lớn; đo hàng loạt trong *Xử lý thư mục*.
6. **Tên miền và phiên bản:** trang `/phien-ban/` liệt kê các bản, ghi chú thay đổi, cho người dùng tự chọn.

## Quy ước mã (v1.5)
- **`core6.js`:** `R.VERSION = '1.5'`; `analyzeProfile` nhận `opt.dirOut` (±1); `measurePath` dùng nó; `anomalyMap` bỏ 16 px hai đầu dải ống.
- **`ui.html`** (khối `parts/v15.js`, chèn trước khối About):
  - Lưu phép đo: `measKey(im)` (`ird.meas15.<tên>|<cỡ>`), `slim`, `MKEEP`, `measSave(id)`, `measRestore(im)` (gọi sau `detect` trong `openItems`).
  - Ghi file và báo cáo: `saveNear(im, name, bytes, type)` (theo `EXP.where`), `drawMeasReport(im, p)`, `measReportPdf()`; `measCsv` thành `async` và dùng `saveNear`.
  - Bắt lỗi: `window` `error` / `unhandledrejection`, `WK.onerror`.
  - Phím tắt: R T M D P.
  - PWA: đăng ký `sw.js` và chèn manifest khi `http(s)` và không ở `/v1.x/`; `S.webOld` là link v1.4.
  - Khác: `startTool` mở bảng đo cho công cụ 1 / 3b; cảnh báo ảnh gốc còn line trong `renderMeasBox`; favicon nhúng, `meta description`, `theme-color`.
- **Trang web (gốc kho):** `index.html`, `v1.4/`, `v1.5/`, `sw.js` (`CACHE = 'novo-ird-v1.5'`: đổi tên khi phát hành bản mới), `manifest.webmanifest`, `icon-192.png`, `icon-512.png`, `favicon.ico`, `CNAME`, `.nojekyll`.
- **Dựng lại:** `cd src/v1.5 && python build.py ../../index.html 01/12/2026`, rồi chép sang `v1.5/index.html`.
