/* ================= hướng dẫn ================= */
function openHelp(anchor) { $('#mHelp').style.display = 'flex'; if (anchor) { var el = document.getElementById(anchor); if (el) el.scrollIntoView(); } }
$('#bHelp').onclick = function () { openHelp(); };
$('#mHelp').onclick = function (e) { if (e.target === this || e.target.dataset.close) this.style.display = 'none'; };
(function () {
  var T = IRD.THRESH;
  $('#helpBody').innerHTML = '<h3>Hướng dẫn Image Remove Deadlines v' + IRD.VERSION + '</h3>' +
  '<p class="mut">Mục lục: <a href="#h-quick">Dùng nhanh</a> · <a href="#h-folder">Xử lý thư mục</a> · <a href="#h-save">Lưu file</a> · <a href="#h-score">Chấm điểm</a> · <a href="#h-thr">Ngưỡng dùng được</a> · <a href="#h-improve">Cải thiện điểm</a> · <a href="#h-cal">Hiệu chuẩn</a> · <a href="#h-note">Lưu ý</a></p>' +

  '<h4 id="h-quick">1. Dùng nhanh (từng ảnh)</h4><ol>' +
  '<li><b>Mở ảnh…</b> (hoặc kéo thả) một hay nhiều TIFF 16-bit của NOVO. Ảnh gốc chỉ được đọc, không bao giờ bị ghi.</li>' +
  '<li>Xem <b>Bản đồ line lỗi</b>: bấm một dòng để phóng tới; bỏ tích để không sửa line đó. Loại: <span class="k-dead">chết</span> (mất tín hiệu), <span class="k-gain">lệch nhạy</span> (còn tín hiệu, sửa được bằng dữ liệu thật của ảnh), <span class="k-weak">lệch nhẹ</span> (&lt; 3%).</li>' +
  '<li>Nhiều ảnh cùng vị trí: một ảnh là <b>Ảnh chính</b>, các ảnh khác là <b>Ảnh phụ</b>. App căn khớp (dịch + xoay ±10°), chỉnh mức xám, lấp line lỗi của ảnh chính bằng dữ liệu thật của ảnh phụ.</li>' +
  '<li><b>Chạy &amp; chấm điểm</b> → so sánh ở 1/2/4 khung hoặc <b>Trượt</b>; <b>Soi line</b> (phím H) để thấy line còn sót; khung <i>Nguồn điểm ảnh</i> của kết quả ghép: vàng = dữ liệu thật từ ảnh phụ, đỏ = nội suy.</li>' +
  '<li>Chọn kết quả → <b>Xuất…</b>. <b>★ Mặc định</b> đặt thuật toán cho xử lý thư mục.</li></ol>' +

  '<h4 id="h-folder">2. Xử lý thư mục (tự động)</h4><ul>' +
  '<li><b>Xử lý thư mục…</b> (hoặc kéo thả một thư mục vào cửa sổ) → chọn thư mục ảnh. App tự tìm ảnh TIF (tuỳ chọn gồm thư mục con), bỏ qua file kết quả (tên có hậu tố), ảnh tối (Black/Dark/Nen) và ảnh trong thư mục hiệu chuẩn.</li>' +
  '<li><b>Tự gom ảnh liên quan</b>: hai ảnh cùng thư mục được coi là cùng vị trí khi phần đầu tên của ảnh này là phần đầu tên của ảnh kia, sau khi bỏ hậu tố A/B/C/D, số giây ("11s"), số thứ tự cuối (" 4", "-1"). Ví dụ <i>20-V-431 4</i>, <i>20-V-431-1 5</i>, <i>20-V-431 lan2</i> cùng nhóm; <i>20-V-084</i> khác nhóm.</li>' +
  '<li><b>Tự chọn ảnh phù hợp</b>: với từng ảnh, app căn khớp với mọi ảnh trong nhóm và loại ảnh khác kích thước, khác detector, hoặc không khớp hình (điểm khớp thô &lt; 0,3, chồng lấp &lt; 50%, xoay xoay &gt; 3°gt; 10°, sai lệch mép &gt; 15%). Sau đó chọn lần lượt ảnh phủ được nhiều chỗ lỗi nhất (tối đa 3); ảnh không phủ thêm được ≥ 1% bị bỏ. Có ảnh phụ thì app (mặc định) <b>thử cả ghép lẫn sửa 1 ảnh</b>, chấm điểm cả hai rồi giữ cách có đánh giá tốt hơn (cùng mức thì điểm thấp hơn); cả hai điểm được ghi vào nhật ký. Không có ảnh phụ phù hợp thì sửa 1 ảnh bằng thuật toán mặc định. Mỗi ảnh gốc đều có file kết quả riêng.</li>' +
  '<li><b>Nhật ký</b> <code>IRD_nhat_ky.csv</code> (mở bằng Excel): mỗi lần chạy thêm dòng cho từng ảnh: đã xử lý / lỗi và lý do, cách làm, ảnh phụ đã dùng (và lý do không dùng ảnh khác), có dùng hiệu chuẩn không, các chỉ số, đánh giá, tên file xuất.</li>' +
  '<li><b>Không làm lại</b>: <code>IRD_trang_thai.json</code> ghi kích thước + thời gian sửa của từng ảnh đã làm. Mở lại thư mục: chỉ làm ảnh mới, ảnh đã thay đổi, hoặc ảnh chưa có file kết quả với hậu tố hiện tại. Ảnh lỗi lần trước chỉ làm lại khi tích <i>Làm lại file lỗi</i>. Ảnh cũ trong nhóm có ảnh mới chỉ làm lại khi tích <i>Cập nhật ảnh cũ khi có ảnh mới cùng nhóm</i> (ảnh cũ vẫn được dùng làm ảnh phụ cho ảnh mới).</li></ul>' +

  '<h4 id="h-save">3. Lưu file</h4><ul>' +
  '<li>Tên: <code>&lt;tên gốc&gt;_&lt;hậu tố&gt;.tif</code>, hậu tố mặc định <b>IRD</b>, sửa được (chữ, số, - và _), app nhớ cho lần sau. Có thể thêm mã thuật toán (<code>_IRD-gain.tif</code>) khi muốn giữ nhiều phiên bản để so.</li>' +
  '<li>Nơi lưu: <b>cạnh ảnh gốc</b> (mặc định), thư mục con <code>IRD_xuat</code> (chế độ thư mục), thư mục khác, hoặc tải về. Ảnh mở lẻ: trình duyệt không cho biết thư mục của file, nên lần đầu app mở hộp chọn thư mục ở đúng chỗ, bấm <i>Chọn thư mục</i> một lần.</li>' +
  '<li>File đích đã có: hỏi ghi đè (từng ảnh) hoặc bỏ qua (chế độ thư mục), trừ khi tích <i>Ghi đè</i>.</li>' +
  '<li><b>Bản nên giữ: _IRD (DERIVED)</b>. Cùng mở được bằng NOVO-DR Touch như bản _thegoc, nhưng có mã ảnh (SOPInstanceUID) mới và ghi rõ là ảnh đã xử lý (ImageType = DERIVED, DerivationDescription: thuật toán, line đã sửa, ảnh gốc). Bản _thegoc trùng mã ảnh với ảnh gốc nên dễ nhầm hoặc bị ghi chồng khi đưa vào hệ thống lưu trữ; chỉ bật khi thật cần.</li></ul>' +

  '<h4 id="h-score">4. Cơ chế chấm điểm</h4>' +
  '<p>App tự kiểm tra trên chính ảnh: chọn các <b>dải thử</b> là vùng ảnh tốt nằm cạnh line thật (cùng bề rộng), <b>cấy chỉ thị giả</b> vào dải thử (chấm tròn sáng hơn 10% cỡ bằng bề rộng dải, vết nứt chéo tối hơn 10% cắt qua dải), rồi đè lên đó một <b>line lỗi giả</b>: loại "chết" (mất tín hiệu) và loại "lệch độ nhạy" (×0,75 + độ lệch). Chạy thuật toán, so với ảnh thật trước khi đè.</p><ul>' +
  '<li><b>Giữ chỉ thị (chấm / nứt)</b>: độ tương phản của chỉ thị giả còn lại sau khi sửa, so với ban đầu. 100% = giữ nguyên, 0% = mất hẳn. Chỉ số quan trọng nhất cho NDT: nội suy chỉ đoán từ hai bên nên chỉ thị nằm trong line gần như mất hết; hiệu chỉnh độ nhạy và ghép ảnh dùng dữ liệu thật nên giữ được. Với ghép, chỉ thị được cấy vào cả ảnh phụ đúng vị trí vật lý.</li>' +
  '<li><b>Sai số tự thử (chết / nhạy)</b>: sai lệch RMS so với ảnh thật trên dải thử, đơn vị là nhiễu điểm ảnh (đo theo hiệu 2 điểm cách 3 px). Khoảng 1–1,5 là ngang mức nhiễu.</li>' +
  '<li><b>Độ nhám</b>: hạt nhiễu trong vùng sửa so với hai bên (sai phân bậc 2 dọc line, chuẩn hoá theo √mức xám). 1 = tự nhiên; &lt; 1 = vùng sửa trơn hơn, dễ nhìn ra; &gt; 1 = nhiễu hơn.</li>' +
  '<li><b>Lệch còn lại TB / max</b>: độ lệch của cả line so với hàng kề sau khi sửa, tính bằng trung vị dọc line, đơn vị là nhiễu của phép đo (σ). &lt; 3 là không thấy khi soi.</li>' +
  '<li><b>Điểm</b> = sai số tự thử + 0,6 × |log₂ độ nhám| + 0,15 × (lệch max − 3, nếu dương) + 1,5 × (1 − giữ chỉ thị). <b>Thấp là tốt.</b> ★ = điểm thấp nhất. Với 1 ảnh, sai số tự thử được trộn theo tỉ lệ line chết / line lệch nhạy thật của ảnh.</li></ul>' +

  '<h4 id="h-thr">5. Ngưỡng dùng được</h4>' +
  '<table><tr><th>Đánh giá</th><th>Điều kiện</th><th>Ý nghĩa</th></tr>' +
  '<tr><td>' + badge({level: 'dat', text: 'Đạt'}) + '</td><td>giữ chỉ thị (cả chấm và nứt) ≥ ' + T.keepOk * 100 + '%, lệch còn lại max ≤ ' + T.resOk + 'σ, độ nhám ' + T.nrLo + '–' + T.nrHi + '</td><td>Dùng được, kể cả để đánh giá chỉ thị nằm trong vùng line.</td></tr>' +
  '<tr><td>' + badge({level: 'than_trong', text: 'Dùng thận trọng'}) + '</td><td>giữ chỉ thị ≥ ' + T.keepMin * 100 + '%, lệch max ≤ ' + T.resMax + 'σ, độ nhám ' + T.nrLo2 + '–' + T.nrHi2 + '</td><td>Dùng được; soi lại line còn sót (Soi line) và xác nhận chỉ thị nằm trong line bằng ảnh khác.</td></tr>' +
  '<tr><td>' + badge({level: 'chi_xem', text: 'Chỉ để xem'}) + '</td><td>còn lại</td><td>Ảnh sạch hơn để xem, nhưng <b>không đánh giá chỉ thị nằm trong vùng line</b> (dữ liệu ở đó là nội suy).</td></tr></table>' +
  '<p>Về điểm tổng hợp: ≤ 1,5 tốt; 1,5–2,5 dùng được; &gt; 2,5 nên xem lại. Đây là tiêu chí kỹ thuật của app, không phải ngưỡng của ISO 17636-2 / ASTM E2737; chất lượng ảnh vẫn phải kiểm theo IQI/SNR như quy trình. Đánh giá chỉ nói về vùng line đã sửa, không nói về cả ảnh.</p>' +

  '<h4 id="h-improve">6. Muốn điểm tốt hơn</h4><ul>' +
  '<li><b>Còn line sót</b> (lệch max cao, Soi line còn thấy): hạ <b>Độ nhạy k</b> (6 → 5 hoặc 4,5) để dò thêm line mờ; tăng <b>Nới</b> lên 3 nếu mép line còn viền; nạp <b>hiệu chuẩn</b> (bắt được line sát mép vật, vùng sáng); hoặc chọn "Lấy tất cả" line hiệu chuẩn.</li>' +
  '<li><b>Giữ chỉ thị thấp</b>: đang dùng nội suy. Chọn <b>Hiệu chỉnh độ nhạy</b> hoặc <b>Tự động</b> (dùng dữ liệu thật khi line còn tín hiệu). Line chết thật thì chỉ <b>ghép ảnh</b> mới giữ được: chụp thêm ảnh B, dịch tấm <b>vuông góc với line</b>, khoảng dịch lớn hơn cụm line rộng nhất (với tấm 18024A hiện nay ≥ 5 mm, đã thử 22 mm cho kết quả 96% dữ liệu thật).</li>' +
  '<li><b>Độ nhám &lt; 0,8</b> (vùng sửa trơn): tránh Khuếch tán (PDE); dùng Hướng cạnh + vân nhiễu, Hiệu chỉnh độ nhạy, hoặc ghép. <b>Độ nhám &gt; 1,25</b>: line có độ nhạy rất thấp bị khuếch đại nhiễu: giảm Nới, hoặc dùng ghép.</li>' +
  '<li><b>Ghép kém</b> (nội suy % cao, cảnh báo khớp kém): ảnh phụ phải cùng vị trí vật, cùng detector, góc xoay nhỏ; liều gần nhau; tránh để line của hai ảnh trùng chỗ (dịch song song với line là vô ích).</li>' +
  '<li>Ở chế độ <b>Trung bình</b>, độ nhám &gt; 1 là bình thường (vùng ngoài line đã giảm nhiễu nhờ trung bình).</li></ul>' +

  '<h4 id="h-cal">7. Thư mục hiệu chuẩn</h4>' +
  '<p><b>Dùng để làm gì</b>: NOVO lưu ảnh tối (không tia) và ảnh sáng (tia đều) của bộ hiệu chuẩn. App dò các cột/hàng lỗi trên hai ảnh này (lệch mức tối, lệch độ nhạy), quay về toạ độ ảnh chụp (thử 4 góc; vùng cắt lấy từ XML hoặc tự dò), rồi gộp với line dò trên phim: line chết trên hiệu chuẩn (lệch ≥ 20%) luôn được lấy; line khác chỉ lấy khi phim xác nhận (≥ 4σ).</p>' +
  '<p><b>Cần tối thiểu</b>:</p><ul>' +
  '<li>Nên có: file <code>&lt;số seri&gt;.xml</code> (ví dụ <code>18024A.xml</code>) + 2 ảnh <code>pixmap….tif</code> của <b>bộ đang dùng lúc chụp</b> (tên bộ ở <i>CurrentBundle</i> trong XML, ví dụ thư mục <i>Gamma {2026-11-20 22-05-55}</i>: <code>pixmap7532.tif</code> ảnh tối, <code>pixmap48556.tif</code> ảnh sáng). Có thể chép nguyên thư mục <code>Detectors\\18024A</code>; app chỉ đọc XML và 2 ảnh cần thiết.</li>' +
  '<li>Không có XML: chỉ 2 ảnh pixmap (tối + sáng) vẫn dùng được. App phân biệt theo mức xám và tự dò vùng cắt (có thể lệch 1 px, được bù bằng phần nới 2 px).</li>' +
  '<li>Chỉ có ảnh tối: dùng được nhưng yếu (không thấy line lệch độ nhạy, không phân biệt line chết).</li>' +
  '<li>Không cần: <i>Default, UCF, Lookout, Root, defects.xml</i>, các bộ cũ.</li></ul>' +
  '<p><b>Khi không có hiệu chuẩn</b>: app chỉ dò line trên phim. Kết quả vẫn tốt với line thấy rõ, nhưng có thể <b>sót line</b> nằm sát mép vật, ở vùng cháy/sáng một phần, hoặc line mờ (trên ảnh 20-V-431: không hiệu chuẩn sót 2 line, trong đó 1 line lệch tới 311σ; có hiệu chuẩn: không sót).</p>' +
  '<p><b>Cách để sẵn trong thư mục ảnh</b>: tạo thư mục con <code>Hieu chuan</code> (nút <i>Tạo thư mục "Hieu chuan"</i> trong Xử lý thư mục, kèm file hướng dẫn), chép file hiệu chuẩn vào. Khi xử lý thư mục, app tự tìm thư mục tên <i>Hieu chuan / Detectors / Calibration</i>; có file thì dùng, không có thì chạy không hiệu chuẩn. Bản đồ đã tính được nhớ lại nếu các file không đổi.</p>' +
  '<p><b>So sánh có / không hiệu chuẩn</b> (chế độ <i>Tự động</i>): với mỗi ảnh, app sửa theo cả hai cách bằng cùng thuật toán, đếm <b>line còn sót</b> (mọi line thấy được trên ảnh gốc ≥ 4σ, từ bất kỳ nguồn nào, mà sau khi sửa vẫn ≥ 4σ) và <b>line sửa thừa</b> (sửa ở chỗ có vật mà ảnh gốc không thấy line), rồi chọn cách tốt hơn. Kết quả hiện ở mục Hiệu chuẩn và ghi trong nhật ký. Nếu hiệu chuẩn không có lợi và khớp kém (dưới một nửa line hiệu chuẩn thấy được trên ảnh), hoặc khác số seri detector, hoặc bộ hiệu chuẩn mới hơn lần hiệu chuẩn lúc chụp, app <b>nhắc kiểm tra lại thư mục hiệu chuẩn</b>: đúng detector, đúng bộ đang dùng khi chụp (xem <i>LastCorrectionTime</i> của ảnh và ngày của bộ).</p>' +

  '<h4 id="h-note">8. Lưu ý</h4><ul><li>Vùng nội suy không phải dữ liệu thật. Không đánh giá chỉ thị nằm trong vùng đã nội suy.</li>' +
  '<li>Căn khớp có thể nhầm với vật gần đối xứng; luôn xem khung Hiệu số / Nguồn điểm ảnh trước khi dùng kết quả ghép quan trọng.</li>' +
  '<li>Chỉ hỗ trợ TIFF 16-bit không nén (định dạng của NOVO). Chạy tốt nhất trên Chrome hoặc Edge.</li></ul>' +
  '<div class="ft"><button data-close="1">Đóng</button></div>';
})();
