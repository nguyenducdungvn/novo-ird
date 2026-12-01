# Vá ui.html + core6.js từ v1.4 lên v1.5 (chạy một lần trong Nguon v1.5)
p='ui.html'; s=open(p,encoding='utf-8').read()
def rep(a,b,n=1):
    global s
    assert s.count(a)==n,(a[:80],s.count(a)); s=s.replace(a,b)
blk=open('parts/v15.js',encoding='utf-8').read()
rep("/* ================= About (v1.3) ================= */", blk+"\n/* ================= About (v1.3) ================= */")
rep("      await detect(img);\n    }","      await detect(img); measRestore(img);\n    }")
rep("MS.list.push(m); MS.view = 'list'; MS.flash = null; logMeas(m, d.im); }","MS.list.push(m); MS.view = 'list'; MS.flash = null; logMeas(m, d.im); measSave(d.im.id); }")
rep("b.onclick = function () { MS.list = MS.list.filter(function (z) { return z.id !== +b.dataset.del; }); renderMeasBox(); renderAll(); };",
    "b.onclick = function () { MS.list = MS.list.filter(function (z) { return z.id !== +b.dataset.del; }); measSave(S.cur.id); renderMeasBox(); renderAll(); };")
rep("  MS.list = MS.list.filter(function (m) { return m.img !== id; }); delete MS.pipes[id]; delete MS.anom[id];\n  S.panes.forEach",
    "  MS.list = MS.list.filter(function (m) { return m.img !== id; }); delete MS.pipes[id]; delete MS.anom[id]; measSave(id);\n  S.panes.forEach")
rep("function measCsv() {","async function measCsv() {")
rep("  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})); a.download = im.name.replace(/\\.tiff?$/i, '') + '_do.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);\n  log('Đã xuất ' + a.download + ' (' + (rows.length - 1) + ' dòng)');",
    "  try { var o = await saveNear(im, im.name.replace(/\\.tiff?$/i, '') + '_do.csv', new TextEncoder().encode(csv), 'text/csv'); log('CSV đo: ' + o.name + ' (' + (rows.length - 1) + ' dòng, ' + o.status + (o.dir ? ' → ' + o.dir : '') + ')'); }\n  catch (e) { alert('Lỗi ghi CSV: ' + e.message); }")
rep("<button class=\"sm\" id=\"mCsv\">Xuất CSV</button> <button class=\"sm\" id=\"mClr\">Xoá (ảnh này)</button>",
    "<button class=\"sm\" id=\"mPdf\" title=\"Báo cáo một trang A4: ảnh khung đang chọn (như đang hiển thị, có lớp đo) và các bảng. Lưu theo lựa chọn nơi lưu của Xuất (mặc định cạnh ảnh gốc).\">Báo cáo PDF</button> <button class=\"sm\" id=\"mCsv\" title=\"Ghi &lt;tên ảnh&gt;_do.csv theo lựa chọn nơi lưu của Xuất (mặc định cạnh ảnh gốc)\">CSV</button> <button class=\"sm\" id=\"mClr\">Xoá (ảnh này)</button>")
rep("  on('#mCsv', measCsv); on('#mClr', measClear);","  on('#mCsv', measCsv); on('#mPdf', measReportPdf); on('#mClr', measClear);")
rep("<div class=\"mi sm2\" data-act=\"csv\">Xuất CSV các phép đo</div>","<div class=\"mi sm2\" data-act=\"pdf\">Báo cáo đo PDF</div><div class=\"mi sm2\" data-act=\"csv\">Xuất CSV các phép đo</div>")
rep("else if (a === 'csv') measCsv();","else if (a === 'csv') measCsv(); else if (a === 'pdf') measReportPdf();")
rep("    h += '<div class=\"mut\">Đo trên khung: <b>' + esc(paneLabel(p)) + '</b>",
    "    var pd = p && paneData(p), nOn = pd && pd.kind === 'img' && !pd.res ? pd.im.lines.filter(function (l) { return l.on !== false; }).length : 0;\n    if (nOn) h += '<div class=\"note\" style=\"background:#fffaeb;border-color:#fedf89\">Khung đang là <b>ảnh gốc còn ' + nOn + ' line chưa sửa</b>. Nên chạy thuật toán (phím R) rồi đo trên khung kết quả: line nằm dọc thành làm sai số đo.</div>';\n    h += '<div class=\"mut\">Đo trên khung: <b>' + esc(paneLabel(p)) + '</b>")
rep("(m.fit && m.fit.ok ? 'khớp mô hình (đỉnh–mép ' + fmt(m.tRaw, 1) + ')' : 'đỉnh–mép')",
    "(m.fit && m.fit.ok ? 'khớp mô hình (đỉnh–mép ' + fmt(m.tRaw, 1) + ')' : '<span title=\"Khoảng cách mép ngoài – đỉnh tiếp tuyến trong, chưa bù độ nhoè (mô hình không khớp đủ tốt): có thể nhỏ hơn thật 1–3 px\">đỉnh–mép</span>') + (m.restored ? ' · <span title=\"Khôi phục từ lần làm trước (lưu trong trình duyệt)\">đã lưu</span>' : '')")
rep("v1.3 giao diện: nút Chạy trên thanh trên, thu gọn bảng kết quả, About' + (IRD.MEAS ? ' · v1.4 Đo và xem sơ bộ: đo theo đường vẽ, nhiều ống / ống cong, bản đồ bất thường, đo từ một điểm' : '') + '</td></tr>' +",
    "v1.3 giao diện: nút Chạy trên thanh trên, thu gọn bảng kết quả, About · v1.4 Đo và xem sơ bộ: đo theo đường vẽ, nhiều ống / ống cong, bản đồ bất thường, đo từ một điểm · v1.5 lưu phép đo, báo cáo đo PDF, ghi CSV / PDF cạnh ảnh gốc, chạy được khi mất mạng, phím tắt' + (S.webOld ? ' · <a href=\"' + S.webOld + '\">mở bản trước v1.4</a>' : '') + '</td></tr>' +\n  '<tr><td class=\"mut\">Phím tắt</td><td><b>R</b> chạy &amp; chấm · <b>T</b> thu gọn / hiện bảng kết quả · <b>M</b> menu Đo · <b>D</b> đo theo đường vẽ · <b>P</b> đo từ một điểm · <b>F</b> vừa khung · <b>1</b> 1:1 · <b>H</b> soi line · <b>O</b> tô line · <b>Esc</b> thoát đo / đóng hộp</td></tr>' +")
rep("'<p class=\"mut\">Mục lục: <a href=\"#h-v14\">","'<p class=\"mut\">Mục lục: <a href=\"#h-v15\">Mới trong v1.5</a> · <a href=\"#h-v14\">")
i=s.index("'<h4 id=\"h-v14\">")
s=s[:i]+"""'<h4 id="h-v15">Mới trong v1.5</h4><ul>' +
  '<li><b>Phép đo được lưu</b> trong trình duyệt theo tên + cỡ file ảnh. Mở lại đúng ảnh đó thì các phép đo tay hiện lại (ghi <i>đã lưu</i>). <i>Xoá (ảnh này)</i> trong bảng đo xoá cả bản lưu. Kết quả tự dò ống và bản đồ bất thường không lưu (chạy lại vài giây).</li>' +
  '<li><b>Báo cáo đo PDF</b> (bảng đo hoặc menu Đo): một trang A4 gồm ảnh khung đang chọn đúng như đang hiển thị (có lớp đo), bảng phép đo, bảng ống, 10 vùng bất thường nổi bật, ghi chú phương pháp, ô ký. Phóng to tới vùng cần đưa vào báo cáo trước khi bấm.</li>' +
  '<li><b>CSV và PDF đo được ghi cạnh ảnh gốc</b> (<i>tên ảnh</i>_do.csv, _do.pdf) theo lựa chọn nơi lưu trong hộp Xuất (cùng thư mục / thư mục con IRD_xuat / thư mục khác / tải về). Huỷ hộp chọn thư mục thì file được tải về.</li>' +
  '<li>Bảng đo <b>cảnh báo khi đang đo trên ảnh gốc còn line chưa sửa</b>.</li>' +
  '<li><b>Phím tắt</b>: R chạy &amp; chấm, T thu gọn bảng, M menu Đo, D đo theo đường vẽ, P đo từ một điểm (xem About).</li>' +
  '<li><b>Dùng trên web</b> (novo-ird.phateco.vn): sau lần mở đầu, trang vẫn mở được khi mất mạng; có thể cài như ứng dụng (biểu tượng cài trên thanh địa chỉ Chrome / Edge). Ảnh vẫn chỉ xử lý trong máy, không gửi đi. Bản trước ở <i>/v1.4/</i>.</li>' +
  '<li>Lỗi bất ngờ được ghi vào Nhật ký (dòng bắt đầu bằng <i>Lỗi:</i>) để báo lại.</li>' +
  '<li>Sửa: đường vẽ dọc thành có thể đổi phía ngoài/trong ở một điểm; bản đồ bất thường bớt vùng giả ở hai đầu mỗi ống.</li></ul>' +
  """+s[i:]
open(p,'w',encoding='utf-8').write(s)

p='core6.js'; s=open(p).read()
rep("  R.VERSION = '1.4';","  R.VERSION = '1.5';")
rep("      for (var dirOut = -1; dirOut <= 1; dirOut += 2) {","      for (var dirOut = -1; dirOut <= 1; dirOut += 2) { if (opt.dirOut && dirOut !== opt.dirOut) continue;")
rep("      if (ref) { o.tExp = ref.t; o.tolT = Math.max(8, 0.6 * ref.t); }\n      var m = measureAt(G, S[i][0], S[i][1], n[0], n[1], o);\n      if (m.ok && ref && m.nox * ref.nox + m.noy * ref.noy < 0) m = measureAt(G, S[i][0], S[i][1], n[0], n[1], Object.assign({}, o, {need: 'click'})); // đổi phía: giữ cùng phía với điểm trước\n      if (m.ok && ref && m.nox * ref.nox + m.noy * ref.noy < 0) m = {ok: false};",
    "      if (ref) { o.tExp = ref.t; o.tolT = Math.max(8, 0.6 * ref.t); o.dirOut = ref.nox * n[0] + ref.noy * n[1] >= 0 ? 1 : -1; } // giữ cùng phía ngoài với điểm trước\n      var m = measureAt(G, S[i][0], S[i][1], n[0], n[1], o);\n      if (m.ok && ref && m.nox * ref.nox + m.noy * ref.noy < 0) m = {ok: false};")
rep("Rs[ys * Ww + xa] = au >= p.od / 2 - 5 ? NaN : at(Gm, c.x + u * c.nx, c.y + u * c.ny); } }",
    "Rs[ys * Ww + xa] = au >= p.od / 2 - 5 || xa < 16 || xa > Ww - 17 ? NaN : at(Gm, c.x + u * c.nx, c.y + u * c.ny); } } // bỏ 16 px hai đầu: đường tâm kém chắc ở đầu dải")
open(p,'w').write(s)
print('ok')
