# Bàn giao: Image Remove Deadlines v1.4 — Đo và xem sơ bộ

23/11/2026 · Nguyễn Đức Dũng (PHATECO) · Tấm NOVO-22W SN 18024A

Bổ sung cho **Bàn giao v1.3** (giao diện) và **v1.2** (giữ thành ống, `pipeFind`, `wallThickness`). Bản v1.4 có mọi thứ của v1.3 và thêm nút xổ xuống **Đo và xem sơ bộ ▾** cạnh *Hướng dẫn*, gồm 3 nhóm công cụ:

1. **Đo chiều dày theo đường vẽ tay trên ảnh** (đoạn cắt ngang thành, hoặc đường vẽ dọc thành).
2. **Đo nhiều ống và ống cong** (tự dò, bám thành qua cút).
3. **a. Bản đồ bất thường trong lòng ống**, **b. Đo từ một điểm**: bấm một điểm trên thành, app tự dò sang hai bên tìm mép ngoài và đỉnh trong rồi đo.

| File trong `D:\NDT Training Book\DR TIFF Analysis\Image Remove Deadlines` | Nội dung |
|---|---|
| `Image Remove Deadlines v1.4.html` | Ứng dụng v1.4 (≈ 458 KB) |
| `Nguon v1.4\` | Mã nguồn: `core1–5.js` (như v1.3), **`core6.js`** (mới, lõi đo), `ui.html`, `parts\meas_v14.js` (bản sao khối giao diện đo đã chèn vào `ui.html`), `build.py`, `thu_nghiem\` (thêm `gen_bend.py`, `t14.js`, `tfit.js`, `mktiff_w.py`, `ui14*.py`) |
| `Ket qua thu nghiem v1.3 v1.4\` | Ảnh chụp giao diện `v14_*.jpg`, CSV mẫu |

**Dựng lại:** trong `Nguon v1.4`, chạy `python build.py "..\Image Remove Deadlines v1.4.html" 23/11/2026`.

## 1. Cách dùng
- Mọi phép đo làm trên **khung đang chọn**: khung có viền xanh lá; bấm vào khung khác để đổi. **Nên đo trên kết quả đã sửa line**, vì line chưa sửa nằm dọc thành làm sai số đo.
- Kết quả hiện trong **bảng đo nổi** ở góc phải khung xem và được vẽ lên ảnh. Bảng kéo đi được (nắm thanh tiêu đề) và thu nhỏ được (▾).
- Khi đang vẽ / bấm: lăn chuột để phóng to; kéo chuột phải, hoặc giữ Alt khi kéo, để di chuyển ảnh; Esc để thoát.
- **SDD / OFD** (nhập trong bảng đo): M = SDD / (SDD − OFD), chiều dày thật = chiều dày tại tấm / M (EN 16407-1; OFD = khoảng cách mặt tấm → trục ống). Để trống thì M = 1.
- **Xuất CSV** (UTF-8, mở bằng Excel; hiện tải về thư mục Tải xuống), mỗi điểm đo một dòng:
  - toạ độ mép ngoài và đỉnh trong;
  - t (px), t đỉnh–mép, t tại tấm (mm), M, t thật (mm);
  - có khớp mô hình hay không, có nghi mỏng hay không, ghi chú (nền cháy, chồng vật khác, bù nhoè);
  - thêm một dòng tóm tắt cho mỗi ống và mỗi vùng bất thường.

| Công cụ | Thao tác | Kết quả |
|---|---|---|
| 1. Đường vẽ tay | **Kéo đoạn ngắn cắt ngang thành** (từ nền, qua hết thành, vào lòng ống) | Một điểm đo; tự quy về hướng vuông góc với thành và ghi góc lệch của đoạn vẽ |
| | **Vẽ đường dọc theo thành** (thẳng hay cong) | Đo mỗi 24 px dọc đường: trung vị, nhỏ nhất, số điểm, đoạn nghi mỏng tô đỏ |
| 2. Nhiều ống, ống cong | Chọn trong menu (không cần vẽ) | Mọi thành ống (T1, T2…), chiều dày dọc thành, các ống (OD, đường tâm, thẳng / cong, góc cong, bán kính cong), đoạn nghi mỏng, thành lẻ trong lòng ống |
| 3a. Bản đồ bất thường | Chọn trong menu | Khung chuyển sang **Bản đồ bất thường**: xanh = giảm vật liệu (nghi ăn mòn, hố, bọt), cam = tăng vật liệu (cặn, vật lạ, ống khác chồng lên). Bảng vùng: vị trí, cỡ (mm), z, ΔD; đổi ngưỡng \|z\| tại chỗ; nút *Xem* phóng tới vùng |
| 3b. Đo từ một điểm | Bấm vào thành ống | Tự tìm hướng thành, mép ngoài, đỉnh tiếp tuyến trong; đo. Bấm xa thành (> max(40 px, t)) thì app báo không thấy thành sát điểm bấm |

## 2. Thuật toán (`core6.js`)
Quy ước như v1.2: D = log(giá trị âm bản), vật liệu dày → D cao.

**Đo một chỗ (`measureAt`):**
- Lấy profile dọc pháp tuyến: mỗi vị trí lấy trung vị trên dải ±8 px theo hướng thành.
- Tìm cặp (đỉnh tiếp tuyến trong, mép ngoài) với cùng tiêu chí v1.2:
  - đỉnh là cực đại;
  - mép ngoài là chỗ dốc xuống mạnh nhất về phía nền, và việc tìm dừng khi gặp vật khác;
  - D phía nền thấp hơn đỉnh ≥ 0,1; lòng ống thấp hơn đỉnh ≥ 0,03;
  - t trong khoảng 4–160 px.
- Phía lòng ống phải cao hơn phía nền (nếu không, điểm số bị hạ). Vị trí mép và đỉnh được tinh chỉnh dưới px.

**Bù độ nhoè (`fitWall`):**
- Đỉnh tiếp tuyến là một mũi nhọn; độ nhoè kéo đỉnh ra phía thành, nên đo đỉnh–mép cho t **nhỏ hơn thật 2–3 px**.
- App khớp mô hình thành ống bằng Nelder–Mead: dây cung qua vành khuyên + bậc hai + nội dung lòng ống, làm mờ Gauss. Bán kính, độ nhoè và độ phi tuyến là tham số tự do.
- Kết quả mô hình chỉ được dùng khi sai số ≤ 2,5 × nhiễu và lệch so với đỉnh–mép không quá max(6 px, 40%). Nếu không, app giữ số đỉnh–mép.
- Mỗi lần khớp ≈ 75 ms. Đường vẽ và thành tự dò chỉ khớp 5 điểm đại diện, lấy độ bù trung vị cộng cho mọi điểm (`blurBias`).

**Bấm một điểm (`measureClick`):**
- Lấy hướng thành bằng tensor cấu trúc của gradient D trong bán kính 28 px.
- Lấy profile ±200 px; ưu tiên cặp mép–đỉnh chứa điểm bấm.
- Đo thêm 2 điểm cách ±20 px dọc thành, lấy hướng nối hai mép ngoài làm pháp tuyến mới (2 lượt), rồi khớp mô hình.

**Đoạn cắt ngang (`measureSegment`):** đo dọc đoạn vẽ, chỉ nhận cặp nằm trong đoạn, rồi đo lại theo pháp tuyến thật và ghi góc lệch.

**Đường dọc thành (`measurePath`):**
- Lấy mẫu mỗi 24 px theo chiều dài đường, đo vuông góc với đường; giữ cùng một phía ngoài cho cả đường.
- Lượt 2: pháp tuyến lấy theo đường mép ngoài vừa đo.
- Điểm có nền phía ngoài khác hẳn phần còn lại (> 0,12) bị bỏ khi xét mỏng (chồng nhánh, mặt bích).
- Nghi mỏng khi t < trung vị − max(2 px, 10%, 3·MAD), như v1.2.

**Bám thành (`trackWall`) và dò nhiều ống (`findPipes`):**
- Điểm mầm là mép mạnh trên ảnh thu nhỏ (gradient D, chỉ giữ cực đại, lấy 15% mạnh nhất, tối đa 4000 điểm).
- Mỗi điểm mầm được đo, xác nhận pháp tuyến, rồi bám về hai phía từng bước 24 px. Hướng cập nhật theo hai mép ngoài liên tiếp (làm trơn), nên đi được qua cút.
- **Dừng khi:**
  - gặp góc gấp (đổi hướng > 25° trong một bước: chữ T, mặt bích, đầu ống);
  - chiều dày **tăng** đột ngột (> trung vị + max(8 px, 40%) và > 1,35 × lớn nhất đã gặp, 2 lần liền). Thành mỏng đi (ăn mòn) không làm dừng;
  - hụt quá 2 điểm, ra mép ảnh, hoặc gặp thành khác.
- Một lưới đánh dấu tránh dò trùng. Thành < 8 điểm bị bỏ.
- **Ghép ống (`pairTracks`):**
  - tia từ mép ngoài của thành A đi vào trong phải gặp mép ngoài của thành B có pháp tuyến ngược chiều (≥ 40% số điểm);
  - OD = trung vị độ dài tia; đường tâm = trung điểm, làm trơn;
  - cong khi tổng góc ≥ 20° và bán kính phần cong (độ cong > 35% cực đại) trong khoảng 0,5–12 × OD.
- Thành lẻ nằm trong lòng một ống đã ghép (≥ 60% điểm) được ghi *trong lòng ống k* và không tính là thành: thường là mặt thoáng chất lỏng, lớp cặn, hoặc ống khác chồng lên.
- Chạy theo từng phần có cập nhật thanh tiến độ, giới hạn 16 thành và 30 s.

**Bản đồ bất thường (`anomalyMap`):**
- Có ống từ công cụ 2: **duỗi thẳng từng ống theo đường tâm cong** (mẫu 1 px, pháp tuyến làm trơn). Không có: dùng ống thẳng của `pipeFind` v1.2, hoặc trừ nền trơn (chế độ chung).
- Trên dải duỗi thẳng:
  - trừ profile ngang (trung vị dọc trục);
  - trừ xu hướng chậm dọc trục (cửa sổ 301 px, **loại hẳn ngoại lai 3 lượt**);
  - làm mờ Gauss σ 2,5; chia nhiễu (MAD) thành z;
  - che dải ±5 px quanh mép ngoài.
- Rải ngược về ảnh. Tách vùng \|z\| ≥ ngưỡng (mặc định 5), liên thông, ≥ 200 px².
- Line chưa sửa (khi đo trên ảnh gốc) và vùng cháy được che.

**Nền cháy (`darkMap`, ảnh thật):**
- Nền quanh ống trên Input 21 thường cháy (giá trị ≤ 300). Nếu coi là "không có dữ liệu" thì không thấy mép ngoài. App coi vùng cháy là nền thấp cố định, giống `pipeFind` v1.2.
- Điểm có nền cháy sát mép (trong 8 px) được đánh dấu **nền cháy sát mép**: mép đo được là chỗ ảnh hết cháy, có thể lệch vào trong, nên t có thể nhỏ hơn thật. Ở các điểm này app không khớp mô hình.

## 3. Kết quả thử nghiệm
**Ảnh mô phỏng `SIM-BEND 1` có đáp án** (`gen_bend.py`, 2200 × 1800):
- ống 1 OD 360, t 30, cút 90° bán kính tâm 450, lưng cút mỏng dần còn 18 px;
- ống 2 chéo −35°, OD 220, t 18;
- 2 hố và 1 cặn trong lòng ống 1; độ nhoè 1,2 px, nhiễu Poisson.

| Đại lượng | Thật | v1.4 | Đo đỉnh–mép (không bù) |
|---|---|---|---|
| Thành ống 1 (trung vị 2 thành, tự dò) | 30 | 30,2 / 29,6 | 27,1 / 27,1 |
| Thành ống 1: bấm điểm / đoạn cắt / đường vẽ | 30 | 29,5 / 29,4 / 29,7 | 27,1 |
| Chỗ mỏng nhất lưng cút: tự dò / bấm điểm | 18 | 18,6 / 18,2 | 15,4–17,4 |
| Thành ống 2 | 18 | 18,2 / 18,3 | 15,3 |
| OD ống 1 / ống 2 | 360 / 220 | 358,5 / 218,7 | |
| Góc cút / bán kính tâm | 90° / 450 | 90,0° / 481–493 | |
| Hố (300, 520), hố (520, 470), cặn (700, 540) | | B5 z −43, B6 z −29, B4 z +36 | |
| Lưng cút mỏng; chỗ ống 2 chồng ống 1 | | B1 (giảm), B2 (tăng) | |

Thời gian: dò ống 0,8–2 s, bản đồ bất thường 0,7 s (trong Chrome).

**Ảnh mô phỏng ống thẳng `SIM-P01`** (của v1.2: t 60, ăn mòn mặt trong x 800–950 sâu 22 px, hố ngoài, cặn đáy, mực chất lỏng):
- Thành trên 56,4 px: mô hình không khớp đạt ngưỡng nên giữ số đỉnh–mép; v1.2 đo 57,4.
- **Tìm đúng đoạn ăn mòn** x 832–928, nhỏ nhất 34,7 px (thật 38).
- Thành dưới 45,9 px: lớp cặn sát thành làm sai (như v1.2).
- 2 dải *trong lòng ống 1* (mặt thoáng chất lỏng) không bị nhận là thành.
- Bản đồ: ăn mòn trong z −117, hố ngoài (1401, 602) z −40, cặn đáy (1074, 1009) dương. Hết quầng giả hai bên vết (bản đầu tiên có quầng do trừ xu hướng bằng trung bình có kẹp).

**Ảnh thật Input 21 (file `_IRD` đã sửa line; chạy lõi bằng Node trên máy anh, 1,7–4 s mỗi ảnh 2876 × 2350):**

| Ảnh | Ống chính: OD / thành (px) | Nhánh: OD / thành (px) | Đối chiếu |
|---|---|---|---|
| 24-V-010 2 ok | 632 / 35,8 – 35,5 | 195 / 22,0 – 23,0 | v1.2: 35,2 / 35,1 |
| 24-V-175 (014) 1 | 654 / 35,9 – 37,6 | 194 / 19,3 – 19,3 | v1.2 (`pipeFind`): thành trái 34,6 |
| 24-V-067 Deadleg | 632 / 37,1 – 36,7 | 194 / 22,1 – 22,5 | |
| 24-V-019 2 ok | 639 / 38,8 – 38,0 | 196 / 23,1 – 21,9 | |

- Bốn ảnh cùng loại ống cho OD và chiều dày nhất quán: ống chính ≈ 89–92 mm OD tại tấm, thành 5,0–5,5 mm tại tấm; nhánh ≈ 27 mm OD.
- Thành phải của ống chính được ngắt đúng ở chỗ chữ T. Bản đầu bám vòng qua góc sang nhánh (đổi hướng 104°); đã thêm điều kiện dừng.
- **Giao diện với vùng cắt ảnh thật** 24-V-010 2 ok (1300 × 900, quanh chỗ chữ T):
  - công cụ 2 ra 2 ống (35,4 / 36,0 px và nhánh);
  - bấm điểm trên thành: 34,9 và 36,9 px;
  - bấm vào đoạn côn không có thành: app từ chối đúng;
  - bản đồ bất thường ra 5 vùng (chỗ côn nối nhánh, hạt nhiễu ở mép khung cắt).
- Trên ảnh thật, nền cháy sát mép nên phần lớn điểm dùng số **đỉnh–mép** (không khớp mô hình): có thể nhỏ hơn thật 1–3 px.

**Giao diện** (Chrome tự động, không lỗi JavaScript):
- menu, 4 công cụ, bảng đo (kéo / thu nhỏ), lớp vẽ, khung *Bản đồ bất thường*, đổi ngưỡng;
- Xem / Xoá, SDD / OFD, CSV (342 dòng trên SIM-BEND), Esc;
- các tính năng v1.3 vẫn chạy.

**Chưa thử:** Chrome/Edge thật trên máy anh, ảnh nguyên khổ trong giao diện (đường truyền chậm nên chỉ kéo về được vùng cắt 1,9 MB), số đo so với chiều dày thật đo bằng UT.

## 4. Đúc rút kinh nghiệm
1. **Một phép đo điểm tốt là viên gạch chung.** Bấm điểm, đoạn vẽ, đường vẽ và tự dò đều dùng `measureAt` với cùng tiêu chí v1.2, nên số đo nhất quán giữa các công cụ (29,4–30,2 px trên cùng một thành).
2. **Đỉnh tiếp tuyến bị nhoè kéo ra phía thành:** đo đỉnh–mép thấp hơn thật 2–3 px (≈ 10% với thành 30 px, ≈ 15% với thành 18 px). Mô hình bán kính cố định, tuyến tính không khớp ảnh âm bản; phải để bán kính và số hạng bậc hai tự do.
3. **Tối ưu hàm mô hình**: mảng có kiểu, không closure trong vòng lặp tích chập → nhanh 10 lần (0,5 s → 75 ms). Với chuỗi điểm, khớp vài điểm rồi lấy độ bù trung vị là đủ.
4. **Ảnh thật khác ảnh mô phỏng ở nền cháy.** Coi vùng cháy là "không dữ liệu" thì mất mép ngoài; phải coi là nền thấp như v1.2 và đánh dấu số đo bị ảnh hưởng.
5. **Điều kiện dừng khi bám thành phải phân biệt ăn mòn với chỗ nối:**
   - chỉ dừng khi thành **dày lên** đột ngột;
   - mốc so sánh là cả đoạn đã đi và giá trị lớn nhất đã gặp. Điểm mầm có thể rơi đúng vào đoạn mỏng; ba phiên bản đầu của điều kiện này hoặc đứt đúng chỗ ăn mòn, hoặc không dừng ở chữ T.
6. **Bản đồ bất thường:** trung bình có kẹp vẫn bị vết sâu kéo lệch và tạo quầng giả; phải loại hẳn ngoại lai. Mô hình ống thẳng sai hoàn toàn với ống cong / nhiều ống; duỗi theo đường tâm thì dùng chung được một thuật toán.
7. **Thành lẻ trong lòng ống** (mặt thoáng chất lỏng) giống hệt một thành dày 140–160 px; lọc bằng hình học (nằm trong ống đã ghép), không lọc bằng ngưỡng chiều dày.
8. **Bảng nổi phải kéo đi / thu nhỏ được.** Lần thử đầu, bảng che đúng chỗ cần bấm.
9. **Làm việc qua mạng chậm:**
   - chạy lõi bằng Node trên máy anh;
   - kéo về vùng cắt nén `xz` (1,9 MB), vì file 6 MB bị quá thời gian;
   - sau mỗi lần gửi file lên máy, kiểm tra lại nội dung (`grep`): một lần, gói gửi đi là bản cũ do kho tạm chưa cập nhật kịp.

## 5. Còn tồn
- [ ] Mở `Image Remove Deadlines v1.4.html` bằng Chrome/Edge thật, chạy 4 công cụ trên ảnh nguyên khổ Input 21 (nên dùng kết quả đã sửa line hoặc file `_IRD`).
- [ ] **Chưa đối chiếu với chiều dày thật** (UT, ống mẫu có bậc). Số đo hiện là px / mm tại tấm, nhất quán giữa các ảnh nhưng chưa hiệu chuẩn tuyệt đối.
- [ ] Nền cháy sát mép: không bù được, chỉ cảnh báo. Đo trên ảnh `_HDR-IRD` (v1.2.2) hoặc chụp phơi ngắn hơn.
- [ ] SDD / OFD nhập tay, chưa đọc từ thẻ ảnh. Phép đo chưa lưu theo phiên (đóng app là mất), chưa vào báo cáo PDF. CSV chỉ tải về, chưa ghi cạnh ảnh gốc.
- [ ] Bản đồ bất thường còn vùng nhỏ giả ở chỗ đổi hướng đầu cút, chỗ côn / chữ T và mép khung. Chưa quy ΔD ra mm thép.
- [ ] Ống có bảo ôn, ống chứa đầy chất lỏng có lớp cặn sát thành: thành dưới SIM-P01 đo 45,9 so với 60 (như v1.2).
- [ ] Chạy trong luồng giao diện: ảnh lớn khoá giao diện 2–4 s (có thanh tiến độ).
- [ ] File tạm trên máy (`_src12.tgz`, `_core14.tgz`, `_crop.tgz`, `C010.tif.xz`, `_a175.png`) đã chuyển vào thư mục `_to_delete\`. Anh xoá được thư mục này.

## 6. Gợi ý tính năng tiếp theo
1. **Đưa phép đo vào báo cáo PDF:** trang 2 gồm bảng điểm đo, ảnh có lớp đo, profile chiều dày dọc từng thành, bản đồ bất thường.
2. **Lưu phiên đo** (`<ảnh>_do.json` + CSV) cạnh ảnh gốc bằng cơ chế lưu của v1.1; mở lại ảnh thì hiện lại phép đo.
3. **Hiệu chuẩn chiều dày:** nhập chiều dày danh nghĩa của một đoạn thành tốt (hoặc mẫu bậc trong ảnh), tính hệ số quy đổi; tự đọc SDD nếu thẻ ảnh có.
4. **Quy ΔD ra độ sâu ăn mòn (mm thép):** lấy hệ số suy giảm hiệu dụng từ chính thành ống đã đo (D theo dây cung), đổi vùng bất thường thành "mất ≈ x mm thép xuyên chiếu".
5. **Theo dõi theo thời gian (CML):** căn hai lần chụp theo đường tâm ống, vẽ diễn biến chiều dày từng đoạn, ước tốc độ ăn mòn.
6. **Tự chọn ảnh tốt nhất để đo:** ưu tiên `_HDR-IRD` / kết quả đã sửa, cảnh báo khi đo trên ảnh gốc có line dọc thành.
7. **Đo hàng loạt trong Xử lý thư mục:** thêm cột "thành nhỏ nhất / OD / số vùng bất thường" vào nhật ký, chạy công cụ 2 trong worker.
8. **Đo theo chuẩn EN 16407-1 đầy đủ hơn:** đo hai thành đối diện cùng mặt cắt, kiểm tra độ không đảm bảo theo độ nhoè hình học (từ kích thước nguồn, SDD, OFD).

## Quy ước mã (v1.4)
- **`core6.js`** (`R.VERSION = '1.4'`, `R.MEAS`):
  - Bản đồ: `darkMap(px, W, H, negative)` → `{W, H, D, burnFrac}`; `BURN` = log(300) − 0,5. Lấy mẫu: `at`, `profileAt`, `normalAt` (tensor cấu trúc).
  - Đo một chỗ: `analyzeProfile(P, L, opt)` với `need = click | segment | track | seed`, `MEAS_PARAM`; `measureAt(G, cx, cy, nx, ny, opt)` → `{ok, t, tRaw, ex, ey, px, py, nox, noy (hướng ra nền), cx, cy, prom, rise, lumen, outside, burn, fit}`.
  - Khớp mô hình: `fitWall`, `wallCurve`, `nelder`; `blurBias(G, pts)`.
  - Công cụ: `measureClick`, `measureSegment`, `measurePath`, `thinFlags`, `trackWall`, `findPipes(G, opt, prog)` (async) → `{tracks[{id, pts, len, turn, tMed, tMin, thin, blur, inside}], pipes[{id, walls, od, center, len, turn, bent, rBend}]}`; `pairTracks`, `bendOf`.
  - Bất thường: `anomalyMap(G, {pipes} | {pipe} | null, opt)` → `{Z, dD, mode, info, blobs}`; `anomalyBlobs`; `magnification(sdd, ofd)`.
- **`ui.html`** (khối `parts\meas_v14.js`):
  - Trạng thái: `MS` (`tool`, `list`, `pipes[imgId]`, `anom[imgId]`, `paneIdx`, `zt`), `MTOOLS`.
  - Chạy công cụ: `startTool`, `setTool`, `runPipes`, `runAnom`, `pipesFor` (cache theo mảng điểm ảnh), `gridOf`, `lineSkip`.
  - Chuột và lớp vẽ: `measDown` / `measMove` / `measUp`, `drawMeas` (gọi cuối `renderPane`).
  - Bảng đo: `renderMeasBox`, `measCsv`, `measClear`, `measForget`, `zoomRect`.
  - Khung xem: nguồn khung mới `anom` (`paneData`, `srcOptions`, nhánh tô màu trong `renderPane`).
  - localStorage `ird.meas.sdd`, `ird.meas.ofd`, `ird.meas.zt`.
- **`thu_nghiem`:**
  - `gen_bend.py` (ảnh có đáp án), `t14.js` (`pipes` / `click` / `anom`; `IRD_DEBUG=1`), `tfit.js`;
  - `ui14.py`, `ui14_anh_that.py`, `ui14_menu.py`, `ui13.py`.
