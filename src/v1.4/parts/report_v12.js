/* ================= v1.2: bản đồ học, phân xử, ống, gợi ý ảnh 2, báo cáo PDF 1 trang ================= */
S.learnSent = {};
async function ensureLearn(serial) {
  serial = serial || '?'; if (S.learnSent[serial]) return;
  var L = LS.get('learn.' + serial, null) || (IRD.SEED_LEARN && IRD.SEED_LEARN[serial]) || null;
  await call({cmd: 'setLearn', serial: serial, learn: L}); S.learnSent[serial] = 1;
}
function saveLearn(learn) { if (learn && learn.serial) { LS.set('learn.' + learn.serial, learn); S.learn = learn; } }
function learnText(L) {
  if (!L || !L.items) return 'Chưa có.';
  var k = L.items.filter(function (q) { return q.n >= 2; }).length;
  return (L.serial && L.serial !== '?' ? 'Tấm ' + esc(L.serial) + ': ' : '') + k + ' line thấy ở ≥ 2 cảnh khác nhau (' + (L.nScenes || 0) + ' cảnh đã học).';
}
function renderPipe() {
  var im = S.cur, el = $('#pipeInfo'); if (!el) return;
  if (!im) { el.innerHTML = '<span class="mut">Chưa có ảnh.</span>'; return; }
  var p = im.pipe, px = pxmm(im), h = '';
  if (p && p.ok) {
    h += '<div class="kv"><span>Ống</span><span>' + (p.dir === 'h' ? 'nằm ngang' : 'nằm dọc') + ' trên ảnh, lệch ' + fmt(Math.abs(p.angle), 2) + '°</span>';
    p.walls.forEach(function (w) { h += '<span>Thành ' + (w.side === 'top' ? (p.dir === 'h' ? 'trên' : 'trái') : (p.dir === 'h' ? 'dưới' : 'phải')) + '</span><span>' + fmt(w.t, 1) + ' px ≈ ' + fmt(w.t * px, 2) + ' mm <span class="mut">(tại mặt tấm)</span></span>'; });
    if (p.fluid) h += '<span>Mực chất lỏng</span><span>' + (p.dir === 'h' ? 'hàng ' : 'cột ') + p.fluid.y + ' (~' + Math.round(p.fluid.frac * 100) + '% đường kính trong)</span>';
    h += '</div>';
    if (im.onWall && im.onWall.length) h += '<div class="note">Line nằm dọc thành ống: #' + im.onWall.join(', #') + '. Phần này sửa bằng mô hình thành ống; nên chụp ảnh 2 để có dữ liệu thật.</div>';
  } else h += '<div class="mut">Không thấy ống thẳng chạy suốt ảnh (ảnh có cút, mặt bích, van…): không đo chiều dày tự động, vẫn phân xử line theo đoạn.</div>';
  var st = (im.lines || []).filter(function (l) { return l.guard === 'struct'; });
  if (st.length) h += '<div class="mut" style="margin-top:4px">Dải giữ nguyên vì giống cấu trúc vật: ' + st.map(function (l) { return '#' + l.id; }).join(', ') + ' (tô xanh nét đứt).</div>';
  if (im.shot) h += '<div style="margin-top:6px;font-weight:600">Gợi ý chụp ảnh 2</div><ul style="margin:2px 0 0 16px;padding:0">' + im.shot.text.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>';
  h += '<div class="mut" style="margin-top:6px">Bản đồ line học: ' + learnText(S.learn) + ' <button class="sm" id="bLearnClr" title="Xoá bản đồ line đã học của tấm này (giữ bản đồ mẫu có sẵn)">Xoá</button></div>';
  el.innerHTML = h;
  var b = $('#bLearnClr'); if (b) b.onclick = async function () {
    if (!S.learn || !confirm('Xoá bản đồ line đã học của tấm ' + S.learn.serial + '?')) return;
    LS.set('learn.' + S.learn.serial, null); S.learnSent[S.learn.serial] = 0; await ensureLearn(S.learn.serial); S.learn = null; renderPipe();
  };
}

/* ---- PDF: một trang A4 = ảnh JPEG vẽ bằng canvas (giữ được tiếng Việt), kèm thông tin tài liệu ---- */
function pdfStr(s) { return noAccent(String(s)).replace(/[^\x20-\x7e]/g, '').replace(/([()\\])/g, '\\$1'); }
function pdfFromJpeg(jpeg, wPx, hPx, title, subject) {
  var enc = new TextEncoder(), parts = [], offs = [], len = 0;
  function add(x) { var b = typeof x === 'string' ? enc.encode(x) : x; parts.push(b); len += b.length; }
  function obj(n, body) { offs[n] = len; add(n + ' 0 obj\n'); body.forEach(add); add('\nendobj\n'); }
  add('%PDF-1.4\n'); add(new Uint8Array([37, 226, 227, 207, 211, 10]));
  obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  obj(2, ['<< /Type /Pages /Kids [3 0 R] /Count 1 >>']);
  obj(3, ['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>']);
  obj(4, ['<< /Type /XObject /Subtype /Image /Width ' + wPx + ' /Height ' + hPx + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpeg.length + ' >>\nstream\n', jpeg, '\nendstream']);
  var cs = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
  obj(5, ['<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream']);
  var d = new Date(), z = function (n) { return (n < 10 ? '0' : '') + n; };
  obj(6, ['<< /Title (' + pdfStr(title) + ') /Subject (' + pdfStr(subject || '') + ') /Producer (Image Remove Deadlines v' + IRD.VERSION + ') /Creator (PHATECO) /CreationDate (D:' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + z(d.getHours()) + z(d.getMinutes()) + z(d.getSeconds()) + ') >>']);
  var xref = len, x = 'xref\n0 7\n0000000000 65535 f \n';
  for (var i = 1; i <= 6; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
  add(x + 'trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
  var out = new Uint8Array(len), o = 0; parts.forEach(function (p) { out.set(p, o); o += p.length; }); return out;
}
function canvasJpeg(cv, q) { return new Promise(function (res) { cv.toBlob(function (b) { b.arrayBuffer().then(function (a) { res(new Uint8Array(a)); }); }, 'image/jpeg', q || 0.9); }); }

/* Vẽ báo cáo 1 trang. r: kết quả; im: ảnh; d: dữ liệu từ worker (lệnh report) */
function drawReport(r, im, d) {
  var Wp = 1240, Hp = 1754, cv = document.createElement('canvas'); cv.width = Wp; cv.height = Hp;
  var c = cv.getContext('2d'), M = 50, FONT = '"Segoe UI",Arial,"DejaVu Sans",sans-serif', px = pxmm(im), m = r.metrics || {}, info = im.info || {};
  c.fillStyle = '#fff'; c.fillRect(0, 0, Wp, Hp);
  function T(s, x, y, sz, opt) { opt = opt || {}; c.font = (opt.b ? '600 ' : '') + sz + 'px ' + FONT; c.fillStyle = opt.col || '#1d2330'; c.textAlign = opt.al || 'left'; c.textBaseline = 'alphabetic'; c.fillText(s, x, y); }
  function wrap(s, x, y, w, sz, lh, opt) { c.font = ((opt && opt.b) ? '600 ' : '') + sz + 'px ' + FONT; var words = String(s).split(' '), line = '', n = 0;
    for (var i = 0; i < words.length; i++) { var t = line ? line + ' ' + words[i] : words[i]; if (c.measureText(t).width > w && line) { T(line, x, y + n * lh, sz, opt); n++; line = words[i]; } else line = t; }
    if (line) { T(line, x, y + n * lh, sz, opt); n++; } return n * lh; }
  function box(x, y, w, h, col) { c.strokeStyle = col || '#d9dde5'; c.lineWidth = 1.5; c.strokeRect(x, y, w, h); }
  // tiêu đề
  c.fillStyle = '#0b3d6e'; c.fillRect(0, 0, Wp, 96);
  T('BÁO CÁO XỬ LÝ ẢNH DR', M, 52, 34, {b: 1, col: '#fff'}); T('Xoá line lỗi detector – giữ thành ống', M, 82, 18, {col: '#cfe0f5'});
  T('Image Remove Deadlines v' + IRD.VERSION + ' · PHATECO', Wp - M, 50, 17, {col: '#fff', al: 'right'}); T('Lập: ' + new Date().toLocaleString('vi-VN'), Wp - M, 78, 15, {col: '#cfe0f5', al: 'right'});
  // thông tin
  var y = 126, st = m.status || IRD.resultStatus(m), lv = {dat: ['#dcfae6', '#067647'], than_trong: ['#fef0c7', '#93370d'], chi_xem: ['#fee4e2', '#b42318'], na: ['#eef0f4', '#667085']}[st.level || 'na'];
  var used = (im.lines || []).filter(function (l) { return l.on !== false; }), structs = (im.lines || []).filter(function (l) { return l.guard === 'struct'; });
  var rows = [['Ảnh gốc', im.name], ['Kết quả', r.label + (r.kind === 'fuse' && r.helperNames && r.helperNames.length ? ' với ' + r.helperNames.join(', ') : '')],
    ['Chụp lúc', (info.grab || '–').replace('T', ' ').slice(0, 19) + (info.source ? ' · nguồn ' + info.source : '') + (info.exposure ? ' · ' + (info.exposure / 1000) + ' s' : '')],
    ['Detector', (info.serial || '–') + ' · điểm ảnh ' + px.toFixed(3) + ' mm · ' + im.W + '×' + im.H],
    ['Hiệu chuẩn', im.calUsed === 'on' ? 'có dùng' + (S.cal && S.cal.bundle ? ' (' + S.cal.bundle + ')' : '') : 'không dùng'],
    ['Line', used.length + ' line đã sửa (' + used.filter(function (l) { return l.kind === 'dead'; }).length + ' chết) · ' + structs.length + ' dải giữ nguyên (cấu trúc vật)']];
  rows.forEach(function (rw, i) { T(rw[0], M, y + i * 26, 16, {col: '#667085'}); T(String(rw[1]).slice(0, 110), M + 130, y + i * 26, 16); });
  // ô đánh giá
  var bx = Wp - M - 330, by = 112; c.fillStyle = lv[0]; c.fillRect(bx, by, 330, 150); T('Đánh giá', bx + 16, by + 30, 15, {col: lv[1]}); T(st.text || '–', bx + 16, by + 66, 30, {b: 1, col: lv[1]});
  var mm = ['Giữ chỉ thị ' + pct(m.keepSpot) + ' / ' + pct(m.keepCrack), 'Lệch còn lại max ' + fmt(m.resMax) + 'σ · độ nhám ' + fmt(m.noiseRatio, 2),
    m.keepWall != null ? 'Giữ thành ống ' + pct(m.keepWall) + ' · lệch dày ' + fmt(m.dThick, 1) + ' px' : 'Giữ thành ống: không đo (không thấy ống)'];
  mm.forEach(function (s, i) { T(s, bx + 16, by + 92 + i * 20, 14, {col: lv[1]}); });
  y = 290;
  // hai ảnh
  var iw = (Wp - 2 * M - 20) / 2, ih = Math.round(iw * d.h / d.w);
  function drawThumb(arr, x0, y0, marks) {
    var cvt = document.createElement('canvas'); cvt.width = d.w; cvt.height = d.h; var ct = cvt.getContext('2d'), id = ct.createImageData(d.w, d.h);
    for (var i = 0; i < arr.length; i++) { var v = arr[i]; id.data[4 * i] = id.data[4 * i + 1] = id.data[4 * i + 2] = v; id.data[4 * i + 3] = 255; }
    ct.putImageData(id, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(cvt, x0, y0, iw, ih); box(x0, y0, iw, ih, '#98a2b3');
    if (!marks) return; var sx = iw / (d.w * d.ds), sy = ih / (d.h * d.ds);
    (d.lines || []).forEach(function (l) {
      var s = l.guard === 'struct'; if (!s && l.on === false) return;
      c.strokeStyle = s ? 'rgba(0,170,230,.95)' : l.kind === 'dead' ? 'rgba(230,40,40,.95)' : 'rgba(255,140,0,.95)'; c.lineWidth = 2; c.setLineDash(s ? [6, 5] : []);
      c.beginPath(); if (l.dir === 'h') { var yy = y0 + (l.a + l.b + 1) / 2 * sy; c.moveTo(x0, yy); c.lineTo(x0 + 14, yy); c.moveTo(x0 + iw - 14, yy); c.lineTo(x0 + iw, yy); }
      else { var xx = x0 + (l.a + l.b + 1) / 2 * sx; c.moveTo(xx, y0); c.lineTo(xx, y0 + 14); c.moveTo(xx, y0 + ih - 14); c.lineTo(xx, y0 + ih); } c.stroke(); c.setLineDash([]);
    });
  }
  T('Ảnh gốc (vạch đỏ/cam: line đã sửa · xanh đứt: giữ nguyên)', M, y - 6, 14, {col: '#667085'}); T('Sau xử lý', M + iw + 20, y - 6, 14, {col: '#667085'});
  drawThumb(d.A, M, y, true); drawThumb(d.B, M + iw + 20, y, false);
  y += ih + 34;
  // ống: profile + chiều dày
  T('Thành ống', M, y, 20, {b: 1}); y += 12;
  var cw = (Wp - 2 * M - 30) / 2, ch = 250;
  if (d.prof && d.pipe && d.pipe.ok) {
    chartLine(c, M, y, cw, ch, [{v: d.prof.a, col: '#98a2b3', w: 2, dash: [5, 4], name: 'gốc'}, {v: d.prof.b, col: '#0b6bcb', w: 2, name: 'sau xử lý'}], d.prof.y0,
      'Profile ngang qua ống (đoạn giữa), log mức xám', (d.pipe.dir === 'h' ? 'hàng' : 'cột') + ' (px)', d.pipe.walls.reduce(function (a, w) { return a.concat([w.outer, w.inner]); }, []), FONT);
    var ser = [], cols = ['#0b6bcb', '#b54708'];
    (d.thick.res || []).forEach(function (w, i) {
      var o = d.thick.orig[i]; ser.push({xy: o.pts.filter(function (q) { return q.t != null; }).map(function (q) { return [q.x, q.t * px]; }), col: '#98a2b3', w: 1.5, dash: [4, 3], name: 'gốc'});
      ser.push({xy: w.pts.filter(function (q) { return q.t != null; }).map(function (q) { return [q.x, q.t * px]; }), col: cols[i], w: 2.5, name: 'thành ' + (w.side === 'top' ? (d.pipe.dir === 'h' ? 'trên' : 'trái') : (d.pipe.dir === 'h' ? 'dưới' : 'phải'))});
    });
    chartXY(c, M + cw + 30, y, cw, ch, ser, 'Chiều dày thành dọc trục ống (mm, tại mặt tấm)', 'vị trí dọc trục (px)', FONT, (d.thick.res || []).reduce(function (a, w) { return a.concat(w.thin.map(function (q) { return [q.x0, q.x1]; })); }, []));
    y += ch + 18;
    var tl = (d.thick.res || []).map(function (w, i) { var o = d.thick.orig[i];
      return 'Thành ' + (w.side === 'top' ? (d.pipe.dir === 'h' ? 'trên' : 'trái') : (d.pipe.dir === 'h' ? 'dưới' : 'phải')) + ': trung vị ' + fmt(w.tMed * px, 2) + ' mm (' + fmt(w.tMed, 1) + ' px; ảnh gốc ' + fmt(o.tMed, 1) + ' px)' +
        (w.thin.length ? ' · NGHI MỎNG THÀNH tại ' + w.thin.map(function (q) { return q.x0 + '–' + q.x1 + ' px (min ' + fmt(q.tMin * px, 2) + ' mm)'; }).join(', ') : ' · không thấy đoạn mỏng bất thường'); });
    if (d.pipe.fluid) tl.push('Có bậc mức chất lỏng trong lòng ống ở ' + (d.pipe.dir === 'h' ? 'hàng ' : 'cột ') + d.pipe.fluid.y + ' (~' + Math.round(d.pipe.fluid.frac * 100) + '% đường kính trong).');
    tl.forEach(function (s) { y += wrap(s, M, y + 4, Wp - 2 * M, 15, 20); });
    if (im.onWall && im.onWall.length) y += wrap('Line nằm dọc thành ống: #' + im.onWall.join(', #') + ' — đã sửa bằng mô hình thành ống; giá trị chiều dày ngay tại các line này cần xác nhận bằng ảnh 2.', M, y + 4, Wp - 2 * M, 15, 20, {col: '#93370d'});
  } else { y += 10; y += wrap('Không thấy ống thẳng chạy suốt ảnh (cút, mặt bích, van…), nên không đo chiều dày tự động. Các dải giống cấu trúc vật vẫn được giữ nguyên.', M, y + 14, Wp - 2 * M, 15, 20) + 10; }
  // gợi ý ảnh 2
  y += 16; var sh = d.shot || {text: []}, gy = y; T('Gợi ý chụp ảnh 2', M, y + 6, 20, {b: 1}); y += 18;
  var tx = M + 230, tw = Wp - M - tx; sh.text.forEach(function (s) { y += wrap('• ' + s, tx, y + 14, tw, 15, 20); });
  shotDiagram(c, M, gy + 18, 200, 150, sh); y = Math.max(y, gy + 180);
  // ghi chú & ký
  y += 14; c.strokeStyle = '#d9dde5'; c.beginPath(); c.moveTo(M, y); c.lineTo(Wp - M, y); c.stroke(); y += 8;
  ['Chiều dày đo theo phương pháp tiếp tuyến trên ảnh (mép ngoài → đỉnh tiếp tuyến trong), đơn vị mm tại mặt tấm: chưa chia hệ số phóng đại hình học. Dùng để so sánh, phát hiện vùng mỏng; số đo chính thức theo quy trình (EN 16407-1) có hiệu chỉnh phóng đại.',
   'Vùng line chết và line nằm dọc thành ống là dữ liệu nội suy / mô hình, không phải dữ liệu đo. Chất lượng ảnh vẫn đánh giá bằng IQI / SNR theo ISO 17636-2.'].forEach(function (s) { y += wrap(s, M, y + 16, Wp - 2 * M, 13, 18, {col: '#667085'}) + 2; });
  y = Math.max(y + 16, Hp - 150);
  ['Người xử lý', 'Người kiểm tra'].forEach(function (s, i) { var x = M + i * ((Wp - 2 * M) / 2 + 10); box(x, y, (Wp - 2 * M) / 2 - 10, 100); T(s, x + 12, y + 24, 15, {col: '#667085'}); });
  T(im.name + ' · ' + new Date().toISOString().slice(0, 10) + ' · trang 1/1', Wp / 2, Hp - 18, 12, {col: '#98a2b3', al: 'center'});
  return cv;
}
function chartFrame(c, x, y, w, h, title, xlab, FONT) {
  c.fillStyle = '#fafbfc'; c.fillRect(x, y, w, h); c.strokeStyle = '#d9dde5'; c.lineWidth = 1; c.strokeRect(x, y, w, h);
  c.font = '600 14px ' + FONT; c.fillStyle = '#1d2330'; c.textAlign = 'left'; c.fillText(title, x + 8, y + 18);
  c.font = '12px ' + FONT; c.fillStyle = '#667085'; c.textAlign = 'right'; c.fillText(xlab, x + w - 6, y + h - 6);
  return {x: x + 46, y: y + 28, w: w - 56, h: h - 52};
}
function axes(c, P, x0, x1, y0, y1, FONT, fmtY) {
  c.font = '11px ' + FONT; c.fillStyle = '#667085'; c.strokeStyle = '#eef0f4'; c.lineWidth = 1;
  for (var k = 0; k <= 4; k++) { var v = y0 + (y1 - y0) * k / 4, yy = P.y + P.h - P.h * k / 4; c.beginPath(); c.moveTo(P.x, yy); c.lineTo(P.x + P.w, yy); c.stroke(); c.textAlign = 'right'; c.fillText(fmtY(v), P.x - 4, yy + 4); }
  for (k = 0; k <= 4; k++) { var xv = x0 + (x1 - x0) * k / 4, xx = P.x + P.w * k / 4; c.textAlign = 'center'; c.fillText(Math.round(xv), xx, P.y + P.h + 14); }
}
function chartLine(c, x, y, w, h, series, off, title, xlab, marks, FONT) {
  var P = chartFrame(c, x, y, w, h, title, xlab, FONT), n = series[0].v.length, lo = Infinity, hi = -Infinity;
  series.forEach(function (s) { s.v.forEach(function (v) { if (v === v && v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); } }); });
  if (!isFinite(lo)) return; var pad = (hi - lo) * 0.06 + 1e-6; lo -= pad; hi += pad;
  axes(c, P, off, off + n - 1, lo, hi, FONT, function (v) { return v.toFixed(2); });
  (marks || []).forEach(function (mv) { var xx = P.x + P.w * (mv - off) / (n - 1); if (xx < P.x || xx > P.x + P.w) return; c.strokeStyle = 'rgba(24,121,78,.6)'; c.setLineDash([3, 3]); c.beginPath(); c.moveTo(xx, P.y); c.lineTo(xx, P.y + P.h); c.stroke(); c.setLineDash([]); });
  series.forEach(function (s) { c.strokeStyle = s.col; c.lineWidth = s.w || 2; c.setLineDash(s.dash || []); c.beginPath(); var st = false;
    s.v.forEach(function (v, i) { if (!(v === v) || v == null) { st = false; return; } var xx = P.x + P.w * i / (n - 1), yy = P.y + P.h * (1 - (v - lo) / (hi - lo)); if (!st) { c.moveTo(xx, yy); st = true; } else c.lineTo(xx, yy); }); c.stroke(); c.setLineDash([]); });
  legend(c, P, series, FONT);
}
function chartXY(c, x, y, w, h, series, title, xlab, FONT, bands) {
  var P = chartFrame(c, x, y, w, h, title, xlab, FONT), x0 = Infinity, x1 = -Infinity, lo = Infinity, hi = -Infinity;
  series.forEach(function (s) { s.xy.forEach(function (q) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); lo = Math.min(lo, q[1]); hi = Math.max(hi, q[1]); }); });
  if (!isFinite(x0)) { c.font = '13px ' + FONT; c.fillStyle = '#667085'; c.textAlign = 'center'; c.fillText('không đo được', x + w / 2, y + h / 2); return; }
  lo = Math.max(0, lo - (hi - lo) * 0.3 - 0.2); hi = hi + (hi - lo) * 0.15 + 0.2; if (x1 === x0) x1 = x0 + 1;
  (bands || []).forEach(function (b) { c.fillStyle = 'rgba(180,35,24,.15)'; var a = P.x + P.w * (b[0] - x0) / (x1 - x0), e = P.x + P.w * (b[1] - x0) / (x1 - x0); c.fillRect(Math.max(P.x, a), P.y, Math.min(P.x + P.w, e) - Math.max(P.x, a), P.h); });
  axes(c, P, x0, x1, lo, hi, FONT, function (v) { return v.toFixed(1); });
  series.forEach(function (s) { c.strokeStyle = s.col; c.lineWidth = s.w || 2; c.setLineDash(s.dash || []); c.beginPath();
    s.xy.forEach(function (q, i) { var xx = P.x + P.w * (q[0] - x0) / (x1 - x0), yy = P.y + P.h * (1 - (q[1] - lo) / (hi - lo)); if (!i) c.moveTo(xx, yy); else c.lineTo(xx, yy); }); c.stroke(); c.setLineDash([]); });
  legend(c, P, series.filter(function (s, i) { return i % 2 === 1 || series.length === 1; }).concat(series.length > 1 ? [{col: '#98a2b3', dash: [4, 3], name: 'ảnh gốc'}] : []), FONT);
}
function legend(c, P, series, FONT) {
  c.font = '12px ' + FONT; var xx = P.x + P.w - 6; c.textAlign = 'right';
  series.slice().reverse().forEach(function (s) { var tw = c.measureText(s.name).width; c.fillStyle = '#1d2330'; c.fillText(s.name, xx, P.y + 12); xx -= tw + 6; c.strokeStyle = s.col; c.lineWidth = 2.5; c.setLineDash(s.dash || []); c.beginPath(); c.moveTo(xx - 18, P.y + 8); c.lineTo(xx, P.y + 8); c.stroke(); c.setLineDash([]); xx -= 30; });
}
/* sơ đồ: tấm (khung xám) + vật (hình chữ nhật) + mũi tên dịch */
function shotDiagram(c, x, y, w, h, sh) {
  c.strokeStyle = '#98a2b3'; c.lineWidth = 2; c.strokeRect(x + 30, y + 20, w - 60, h - 40);
  c.fillStyle = '#eef0f4'; c.fillRect(x + 30, y + 20, w - 60, h - 40);
  var dh = (sh.dirs || []).find(function (d) { return d.dir === 'h'; }), dv = (sh.dirs || []).find(function (d) { return d.dir === 'v'; });
  var dy = dh && dh.pick ? Math.sign(dh.pick.px) : 0, dx = dv && dv.pick ? Math.sign(dv.pick.px) : 0, cx = x + w / 2, cy = y + h / 2;
  c.strokeStyle = '#e02424'; c.lineWidth = 1.5; for (var k = 0; k < 3; k++) { c.beginPath(); c.moveTo(x + 30, y + 40 + k * 30); c.lineTo(x + w - 30, y + 40 + k * 30); c.stroke(); }
  if (!dx && !dy) return;
  var ex = cx + dx * 46, ey = cy + dy * 34; c.strokeStyle = '#0b6bcb'; c.fillStyle = '#0b6bcb'; c.lineWidth = 4; c.beginPath(); c.moveTo(cx, cy); c.lineTo(ex, ey); c.stroke();
  var a = Math.atan2(ey - cy, ex - cx); c.beginPath(); c.moveTo(ex, ey); c.lineTo(ex - 14 * Math.cos(a - 0.45), ey - 14 * Math.sin(a - 0.45)); c.lineTo(ex - 14 * Math.cos(a + 0.45), ey - 14 * Math.sin(a + 0.45)); c.closePath(); c.fill();
  c.font = '12px sans-serif'; c.fillStyle = '#1d2330'; c.textAlign = 'center'; c.fillText('vật dịch trên ảnh 2', cx, y + h - 4);
}
async function makeReport(r, im) {
  var u = r.u16.slice(), res = await call({cmd: 'report', id: im.id, u16: u.buffer, opt: {pitch: pxmm(im)}}, [u.buffer]);
  var cv = drawReport(r, im, res.rep), jpg = await canvasJpeg(cv, 0.9);
  return pdfFromJpeg(jpg, cv.width, cv.height, 'Bao cao xu ly anh DR - ' + im.name, r.label);
}
function reportName(im, cfg) { return outName(im.name, '', 'derived', cfg).replace(/\.tiff?$/i, '.pdf'); }
/* Ghi báo cáo cạnh ảnh kết quả (cùng chỗ với exportResult) */
async function saveReport(r, im, cfg, otherDir, ask) {
  var bytes = await makeReport(r, im), nm = reportName(im, cfg);
  var dir = cfg.where === 'same' ? await srcDirOf(im) : cfg.where === 'other' ? otherDir : cfg.where === 'sub' ? await (await srcDirOf(im)).getDirectoryHandle('IRD_xuat', {create: true}) : null;
  if (!dir) { download(nm, bytes, 'application/pdf'); return {name: nm, status: 'tải về'}; }
  if (await fileExists(dir, nm) && !cfg.overwrite) { if (!(ask && confirm('Đã có ' + nm + '. Ghi đè?'))) return {name: nm, status: 'đã có, bỏ qua'}; }
  await writeFile(dir, nm, bytes); return {name: nm, status: 'đã lưu', dir: dir.name};
}
$('#bReport').onclick = async function () {
  var r = S.expSel; if (!r) { var b = bestFor(S.cur); r = b ? getRes(b.img, b.key) : null; }
  if (!r) return alert('Chạy thuật toán trước, rồi chọn một kết quả trong bảng.');
  var cfg = Object.assign({}, EXP); cfg.suffix = cleanSuffix(cfg.suffix) || 'IRD';
  try { busy('Lập báo cáo PDF…', 0.5); var o = await saveReport(r, imgById(r.img), cfg, S.outDir, true); log('Báo cáo: ' + o.name + ' (' + o.status + (o.dir ? ' → ' + o.dir : '') + ')'); }
  catch (e) { if (e.name !== 'AbortError' && e.message !== 'Đã huỷ') alert('Lỗi lập báo cáo: ' + e.message); }
  unbusy();
};
