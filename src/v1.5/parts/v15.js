/* ================= v1.5: lưu phép đo, báo cáo đo PDF, ghi cạnh ảnh gốc, PWA, bắt lỗi, phím tắt ================= */
/* --- lưu / khôi phục phép đo theo ảnh (localStorage, khoá = tên + cỡ file) --- */
function measKey(im) { return 'ird.meas15.' + im.name + '|' + (im.file ? im.file.size : im.W + 'x' + im.H); }
var MKEEP = ['ok', 't', 'tRaw', 'ex', 'ey', 'px', 'py', 'emx', 'emy', 'nox', 'noy', 'cx', 'cy', 'sE', 'sP', 'prom', 'rise', 'lumen', 'outside', 'skip', 'burn', 'angle', 'x0', 'y0', 'tAlong', 'kind', 'how', 'src', 'dClick', 'seg', 'time', 'tMed', 'tMin', 'tMax', 'nValid', 'step'];
function slim(q) {
  if (!q || !q.ok) return {ok: false}; var o = {};
  MKEEP.forEach(function (k) { var v = q[k]; if (v === undefined || v === null) return; o[k] = typeof v === 'number' ? Math.round(v * 1000) / 1000 : v; });
  if (typeof q.thin === 'boolean') o.thin = q.thin;
  if (q.fit) o.fit = {ok: !!q.fit.ok, t: q.fit.t};
  return o;
}
function measSave(id) {
  var im = imgById(id); if (!im) return;
  var L = MS.list.filter(function (m) { return m.img === id; }).map(function (m) {
    var o = slim(m);
    if (m.kind === 'path') { o.pts = m.pts.map(slim); o.path = m.path.map(function (p) { return [Math.round(p[0] * 10) / 10, Math.round(p[1] * 10) / 10]; }); o.thinRuns = m.thin; o.blur = m.blur ? {bias: m.blur.bias} : null; }
    return o;
  });
  try { if (L.length) localStorage.setItem(measKey(im), JSON.stringify({v: 1, saved: Date.now(), list: L})); else localStorage.removeItem(measKey(im)); }
  catch (e) { log('Không lưu được phép đo vào trình duyệt (bộ nhớ đầy?): ' + e.message); }
}
function measRestore(im) {
  try {
    var o = JSON.parse(localStorage.getItem(measKey(im)) || 'null'); if (!o || !o.list || !o.list.length) return;
    o.list.forEach(function (m) { if (m.kind === 'path') { m.thin = m.thinRuns || []; delete m.thinRuns; } m.img = im.id; m.id = MS.nextId++; m.restored = true; MS.list.push(m); });
    log('  Khôi phục ' + o.list.length + ' phép đo đã lưu trong trình duyệt (' + new Date(o.saved).toLocaleString('vi-VN') + '). Xoá bằng "Xoá (ảnh này)" trong bảng đo.');
  } catch (e) {}
}
/* --- ghi file cạnh ảnh gốc theo lựa chọn Xuất (cùng thư mục / thư mục con / thư mục khác / tải về) --- */
async function saveNear(im, name, bytes, type) {
  var cfg = Object.assign({}, EXP);
  if (cfg.where === 'download' || (!window.showDirectoryPicker && !im.dir)) { download(name, bytes, type); return {name: name, status: 'tải về'}; }
  try {
    var dir = cfg.where === 'other' && S.outDir ? S.outDir : cfg.where === 'sub' ? await (await srcDirOf(im)).getDirectoryHandle('IRD_xuat', {create: true}) : await srcDirOf(im);
    if (await fileExists(dir, name) && !confirm('Đã có ' + name + ' trong "' + dir.name + '". Ghi đè?')) return {name: name, status: 'đã có, bỏ qua'};
    await writeFile(dir, name, bytes); return {name: name, status: 'đã lưu', dir: dir.name};
  } catch (e) {
    if (e.name === 'AbortError' || e.message === 'Đã huỷ' || e.name === 'NotAllowedError' || e.name === 'SecurityError') { download(name, bytes, type); return {name: name, status: 'tải về'}; }
    throw e;
  }
}
/* --- báo cáo đo PDF (1 trang A4): ảnh khung đang chọn kèm lớp đo + bảng --- */
function drawMeasReport(im, p) {
  var Wp = 1240, Hp = 1754, cv = document.createElement('canvas'); cv.width = Wp; cv.height = Hp;
  var c = cv.getContext('2d'), M = 50, F = '"Segoe UI",Arial,"DejaVu Sans",sans-serif', px = pxmm(im), Mg = mag(), info = im.info || {};
  c.fillStyle = '#fff'; c.fillRect(0, 0, Wp, Hp);
  function T(s, x, y, sz, o) { o = o || {}; c.font = (o.b ? '600 ' : '') + sz + 'px ' + F; c.fillStyle = o.col || '#1d2330'; c.textAlign = o.al || 'left'; c.fillText(String(s), x, y); }
  function fit(s, w, sz) { c.font = sz + 'px ' + F; s = String(s); if (c.measureText(s).width <= w) return s; while (s.length > 3 && c.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }
  function row(y, cols, xs, ws, sz, o) { cols.forEach(function (t, i) { T(fit(t, ws[i] - 6, sz), xs[i], y, sz, Object.assign({}, o || {}, {al: (o && o.al && o.al[i]) || 'left'})); }); }
  T('BÁO CÁO ĐO SƠ BỘ TRÊN ẢNH DR', M, 70, 30, {b: 1});
  T('Image Remove Deadlines v' + IRD.VERSION + ' · PHATECO', Wp - M, 70, 15, {al: 'right', col: '#667085'});
  var y = 110, kv = [['Ảnh', im.name], ['Khung đo', paneLabel(p)], ['Detector', (info.serial || '–') + (info.source ? ' · ' + info.source : '') + (info.grab ? ' · chụp ' + String(info.grab).replace('T', ' ').slice(0, 16) : '')],
    ['Điểm ảnh', fmt(px, 4) + ' mm (tại mặt tấm)'], ['Phóng đại', Mg > 1 ? 'M = ' + Mg.toFixed(3) + ' (SDD ' + LS.get('meas.sdd', 0) + ' mm, OFD ' + LS.get('meas.ofd', 0) + ' mm); mm thật = mm tại tấm / M' : 'M = 1 (chưa nhập SDD / OFD): số mm là tại mặt tấm'], ['Ngày lập', new Date().toLocaleString('vi-VN')]];
  kv.forEach(function (r, i) { T(r[0], M + (i % 2) * 570, y + Math.floor(i / 2) * 26, 14, {col: '#667085'}); T(fit(r[1], 460, 14), M + 100 + (i % 2) * 570, y + Math.floor(i / 2) * 26, 14); });
  y += 90;
  // ảnh: khung đang chọn như đang hiển thị (có lớp đo)
  var sw = p.cv.width, sh = p.cv.height, bw = Wp - 2 * M, bh = 640, s = Math.min(bw / sw, bh / sh), dw = sw * s, dh = sh * s;
  c.fillStyle = '#000'; c.fillRect(M, y, bw, dh); c.drawImage(p.cv, M + (bw - dw) / 2, y, dw, dh); c.strokeStyle = '#d9dde5'; c.strokeRect(M, y, bw, dh);
  y += dh + 22; T('Ảnh: khung đang chọn đúng như đang hiển thị (phóng to / vị trí do người đo chọn). Xanh lơ: mép ngoài; vàng: đỉnh tiếp tuyến trong; đỏ: đoạn nghi mỏng.', M, y, 12.5, {col: '#667085'});
  y += 30;
  var L = MS.list.filter(function (m) { return m.img === im.id; }), mmH = Mg > 1 ? 't thật (mm)' : 't tại tấm (mm)';
  T('Phép đo (' + L.length + ')', M, y, 18, {b: 1}); y += 24;
  var xs = [M, M + 50, M + 330, M + 430, M + 560, M + 700], ws = [50, 280, 100, 130, 140, 440];
  row(y, ['#', 'Cách đo', 't (px)', mmH, 'nhỏ nhất (px)', 'Ghi chú'], xs, ws, 13, {b: 1}); c.strokeStyle = '#d9dde5'; c.beginPath(); c.moveTo(M, y + 6); c.lineTo(Wp - M, y + 6); c.stroke(); y += 22;
  var maxRows = 14;
  L.slice(0, maxRows).forEach(function (m) {
    var tv = m.kind === 'path' ? m.tMed : m.t, note = m.kind === 'path' ? m.nValid + ' điểm' + (m.thin && m.thin.length ? ', ' + m.thin.length + ' đoạn nghi mỏng' : '') : (m.fit && m.fit.ok ? 'khớp mô hình (đỉnh–mép ' + fmt(m.tRaw, 1) + ')' : 'đỉnh–mép, chưa bù nhoè');
    if (m.burn || (m.pts && m.pts.some(function (q) { return q.burn; }))) note += '; nền cháy sát mép';
    if (m.angle != null) note += '; đoạn vẽ lệch ' + fmt(m.angle, 0) + '°';
    row(y, [m.id, m.how + (m.kind === 'path' ? ' (trung vị)' : ''), fmt(tv, 1), fmt(tv * px / Mg, 2), m.kind === 'path' ? fmt(m.tMin, 1) : '', note], xs, ws, 13); y += 20; });
  if (!L.length) { T('Không có phép đo tay.', M, y, 13, {col: '#667085'}); y += 20; }
  if (L.length > maxRows) { T('… và ' + (L.length - maxRows) + ' phép đo khác: xem file CSV.', M, y, 13, {col: '#667085'}); y += 20; }
  var P = MS.pipes[im.id];
  if (P && P.pipes.length) {
    y += 14; T('Ống tự dò (' + P.pipes.length + ')', M, y, 18, {b: 1}); y += 24;
    var xs2 = [M, M + 60, M + 260, M + 560, M + 860], ws2 = [60, 200, 300, 300, 330];
    row(y, ['Ống', 'OD', 'Thành, trung vị (px / mm)', 'Nhỏ nhất, đoạn nghi mỏng', 'Hình dạng'], xs2, ws2, 13, {b: 1}); y += 22;
    P.pipes.slice(0, 6).forEach(function (q) {
      var tk = q.walls.map(function (w) { return P.tracks.find(function (z) { return z.id === w; }); }), thin = tk.reduce(function (s2, z) { return s2 + z.thin.length; }, 0);
      row(y, [q.id, fmt(q.od, 0) + ' px = ' + fmt(q.od * px / Mg, 1) + ' mm', tk.map(function (z) { return fmt(z.tMed, 1); }).join(' / ') + ' px = ' + tk.map(function (z) { return fmt(z.tMed * px / Mg, 2); }).join(' / ') + ' mm',
        fmt(Math.min.apply(null, tk.map(function (z) { return z.tMin; })), 1) + ' px' + (thin ? ', ' + thin + ' đoạn' : ', không có'), q.bent ? 'cong ' + fmt(Math.abs(q.turn), 0) + '°, R ≈ ' + fmt(q.rBend, 0) + ' px' : 'thẳng'], xs2, ws2, 13); y += 20; });
  }
  var A = MS.anom[im.id];
  if (A && A.blobs.length) {
    y += 14; T('Vùng bất thường (|z| ≥ ' + MS.zt + ', ' + A.blobs.length + ' vùng; 10 vùng nổi bật nhất)', M, y, 18, {b: 1}); y += 24;
    var xs3 = [M, M + 60, M + 240, M + 420, M + 580, M + 680], ws3 = [60, 180, 180, 160, 100, 460];
    row(y, ['Vùng', 'Loại', 'Vị trí x, y (px)', 'Cỡ (mm)', 'z', 'ΔD (độ đen)'], xs3, ws3, 13, {b: 1}); y += 22;
    A.blobs.slice(0, 10).forEach(function (b) { row(y, ['B' + b.id, b.sign < 0 ? 'giảm vật liệu' : 'tăng vật liệu', Math.round(b.x) + ', ' + Math.round(b.y), fmt((b.x1 - b.x0) * px, 1) + ' × ' + fmt((b.y1 - b.y0) * px, 1), fmt(b.zPeak, 0), fmt(b.dDmean * 100, 2) + '%'], xs3, ws3, 13, {col: b.sign < 0 ? '#1d5fb0' : '#a35200'}); y += 20; });
  }
  // ghi chú + ô ký
  var yN = Math.max(y + 20, Hp - 230);
  ['Số đo sơ bộ trên ảnh, dùng để so sánh và khoanh vùng nghi ngờ; không thay cho phép đo chiều dày chính thức (EN 16407-1, IQI, mẫu bậc).',
    'Chiều dày = khoảng cách mép ngoài – đỉnh tiếp tuyến trong theo pháp tuyến thành. "Đỉnh–mép, chưa bù nhoè" có thể nhỏ hơn thật 1–3 px; "nền cháy sát mép": mép đo có thể lệch vào trong.',
    'Nên đo trên ảnh đã sửa line; line chưa sửa nằm dọc thành làm sai số đo.'].forEach(function (t, i) { T(fit('• ' + t, Wp - 2 * M, 12.5), M, yN + i * 20, 12.5, {col: '#475467'}); });
  var yS = Hp - 140; ['Người đo', 'Người kiểm tra'].forEach(function (t, i) { var x = M + i * 580; c.strokeStyle = '#d9dde5'; c.strokeRect(x, yS, 560, 90); T(t + ':', x + 12, yS + 24, 14, {col: '#667085'}); });
  T('© ' + new Date().getFullYear() + ' PHATECO · nddung@phateco.com', Wp / 2, Hp - 22, 12, {al: 'center', col: '#98a2b3'});
  return cv;
}
async function measReportPdf() {
  var im = S.cur; if (!im) return alert('Mở ảnh trước.');
  var p = measPane(); if (!p || !paneData(p)) return alert('Khung đang chọn chưa có ảnh.');
  try {
    busy('Lập báo cáo đo PDF…', 0.5); renderPane(p);
    var cv = drawMeasReport(im, p), jpg = await canvasJpeg(cv, 0.9), bytes = pdfFromJpeg(jpg, cv.width, cv.height, 'Bao cao do so bo - ' + noAccent(im.name), 'Do va xem so bo');
    var o = await saveNear(im, im.name.replace(/\.tiff?$/i, '') + '_do.pdf', bytes, 'application/pdf');
    log('Báo cáo đo: ' + o.name + ' (' + o.status + (o.dir ? ' → ' + o.dir : '') + ')');
  } catch (e) { alert('Lỗi lập báo cáo đo: ' + e.message); }
  unbusy();
}
/* --- bắt lỗi toàn cục: ghi vào nhật ký để người dùng báo lại --- */
window.addEventListener('error', function (e) { try { log('Lỗi: ' + (e.message || e.error) + (e.lineno ? ' (dòng ' + e.lineno + ')' : '')); unbusy(); } catch (x) {} });
window.addEventListener('unhandledrejection', function (e) { try { var r = e.reason; if (r && (r.name === 'AbortError')) return; log('Lỗi: ' + (r && r.message || r)); unbusy(); } catch (x) {} });
WK.onerror = function (e) { log('Lỗi trong luồng xử lý: ' + (e.message || 'không rõ') + '. Nên tải lại trang (F5).'); Object.keys(RQ).forEach(function (k) { RQ[k].rej(new Error('Luồng xử lý bị lỗi')); delete RQ[k]; }); unbusy(); };
/* --- phím tắt --- */
document.addEventListener('keydown', function (e) {
  if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
  if (document.querySelector('.modal[style*="flex"]')) return;
  var k = e.key.toLowerCase();
  if (k === 'r' && !$('#bRunTop').disabled) { e.preventDefault(); $('#bRunTop').click(); }
  else if (k === 't') { e.preventDefault(); $('#bFold').click(); }
  else if (k === 'm') { e.preventDefault(); $('#bMeas').click(); }
  else if (k === 'p' && S.cur) { e.preventDefault(); startTool('point'); }
  else if (k === 'd' && S.cur) { e.preventDefault(); startTool('draw'); }
});
/* --- chạy được khi mất mạng (khi mở từ trang web) --- */
(function () {
  if (!/^https?:$/.test(location.protocol)) return;
  var sub = /\/v\d+\.\d+\/?/.test(location.pathname);
  if (!sub && 'serviceWorker' in navigator) {
    var l = document.createElement('link'); l.rel = 'manifest'; l.href = 'manifest.webmanifest'; document.head.appendChild(l);
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
  S.webOld = (sub ? '../' : './') + 'v1.4/';
})();
