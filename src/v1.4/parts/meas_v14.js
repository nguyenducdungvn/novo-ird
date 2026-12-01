/* ================= v1.4: Đo và xem sơ bộ ================= */
var MS = {tool: null, list: [], pipes: {}, anom: {}, paneIdx: null, drag: null, show: true, nextId: 1, min: false,
  gCache: new WeakMap(), pCache: new WeakMap(), zt: LS.get('meas.zt', 4)};
var MTOOLS = {
  draw: {name: '1. Đo chiều dày theo đường vẽ tay', hint: '<b>Kéo một đoạn cắt ngang thành ống</b> (từ nền ngoài ống, qua hết thành, vào lòng ống): đo 1 điểm, tự quy về hướng vuông góc với thành.<br><b>Vẽ dọc theo thành</b> (đường dài, cong được): đo liên tục mỗi 24 px dọc đường vẽ, đánh dấu đoạn nghi mỏng.'},
  pipes: {name: '2. Đo nhiều ống và ống cong', hint: 'App tự tìm mọi thành ống trên ảnh của khung đang chọn, bám theo thành (đi được qua cút, ống cong), đo chiều dày dọc thành và ghép hai thành đối diện thành một ống.'},
  anom: {name: '3a. Bản đồ bất thường trong lòng ống', hint: 'Trừ phần "ống đều" (profile ngang ống + xu hướng chậm dọc trục), chuẩn hoá theo nhiễu. <span style="color:#1d7fe0">Xanh</span>: giảm vật liệu (nghi ăn mòn, hố, bọt). <span style="color:#e07b00">Cam</span>: tăng vật liệu (cặn, vật lạ, ống khác chồng lên).'},
  point: {name: '3b. Đo từ một điểm trên thành ống', hint: '<b>Bấm một điểm trên thành ống</b> (giữa mép ngoài và lòng ống). App tự tìm hướng thành, dò sang hai bên tìm mép ngoài và đỉnh tiếp tuyến trong rồi đo chiều dày.'}
};
(function () {
  var hb = $('#bHelp'), b = document.createElement('span');
  b.className = 'mwrap';
  b.innerHTML = '<button id="bMeas" title="Đo chiều dày thành, dò nhiều ống / ống cong, bản đồ bất thường trong lòng ống">Đo và xem sơ bộ ▾</button>' +
    '<div id="measMenu" class="mmenu">' +
    Object.keys(MTOOLS).map(function (k) { return '<div class="mi" data-tool="' + k + '"><b>' + MTOOLS[k].name + '</b><div class="mut">' + MTOOLS[k].hint.replace(/<br>/g, ' ') + '</div></div>'; }).join('') +
    '<div class="msep"></div><div class="mi sm2" data-act="panel">Bảng kết quả đo</div><div class="mi sm2" data-act="csv">Xuất CSV các phép đo</div><div class="mi sm2" data-act="clear">Xoá phép đo trên ảnh đang chọn</div><div class="mi sm2" data-act="exit">Thoát chế độ đo (Esc)</div></div>';
  hb.parentNode.insertBefore(b, hb);
  var box = document.createElement('div'); box.id = 'measBox'; $('#viewer').appendChild(box);
  $('#bMeas').onclick = function (e) { e.stopPropagation(); var m = $('#measMenu'); m.style.display = m.style.display === 'block' ? 'none' : 'block'; };
  document.addEventListener('click', function (e) { if (!e.target.closest('.mwrap')) $('#measMenu').style.display = 'none'; });
  $('#measMenu').onclick = function (e) {
    var it = e.target.closest('.mi'); if (!it) return; $('#measMenu').style.display = 'none';
    if (it.dataset.tool) { startTool(it.dataset.tool); return; }
    var a = it.dataset.act;
    if (a === 'panel') { MS.min = false; renderMeasBox(true); } else if (a === 'csv') measCsv(); else if (a === 'clear') measClear(); else if (a === 'exit') setTool(null);
  };
  window.addEventListener('mousemove', function (e) { if (MS.drag) measMove(e); });
  window.addEventListener('mouseup', function (e) { if (MS.drag) measUp(e); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#measMenu').contains(document.activeElement)) { if (MS.drag) { MS.drag = null; renderAll(); } else if (MS.tool) setTool(null); } });
})();

function measPane() {
  if (MS.paneIdx != null && S.panes[MS.paneIdx] && paneData(S.panes[MS.paneIdx])) return S.panes[MS.paneIdx];
  for (var i = S.panes.length - 1; i >= 0; i--) { var d = paneData(S.panes[i]); if (d && d.kind === 'img' && d.res) { MS.paneIdx = i; return S.panes[i]; } }
  MS.paneIdx = 0; return S.panes[0];
}
function paneLabel(p) { var o = p && p.sel && p.sel.options[p.sel.selectedIndex]; return o ? o.text : '–'; }
function gridOf(d) {
  var g = MS.gCache.get(d.arr); if (g) return g;
  g = IRD.darkMap(d.arr, d.W, d.H, d.im.T.info && d.im.T.info.negative); MS.gCache.set(d.arr, g); return g;
}
function mag() { var s = +LS.get('meas.sdd', 0), o = +LS.get('meas.ofd', 0); return IRD.magnification(s, o); }
function mmOf(im, t) { return t == null ? null : t * pxmm(im); }
function setTool(t) {
  MS.tool = t === 'draw' || t === 'point' ? t : null; MS.drag = null;
  S.panes.forEach(function (p, i) { p.cv.style.cursor = MS.tool ? 'crosshair' : 'grab'; p.el.style.outline = MS.tool && i === MS.paneIdx ? '2px solid #18794e' : ''; p.el.style.outlineOffset = '-2px'; });
  $('#bMeas').classList.toggle('on', !!MS.tool); renderMeasBox(); renderAll();
}
async function startTool(t) {
  if (!S.cur) { alert('Mở ảnh trước khi đo.'); return; }
  var p = measPane(); if (!p || !paneData(p)) { alert('Khung đang chọn chưa có ảnh.'); return; }
  MS.lastTool = t; MS.min = false;
  if (t === 'draw' || t === 'point') { setTool(t); return; }
  setTool(null); MS.lastTool = t;
  try { if (t === 'pipes') await runPipes(p); else if (t === 'anom') await runAnom(p); }
  catch (e) { console.error(e); alert('Lỗi khi đo: ' + e.message); }
  unbusy(); renderMeasBox(true); renderAll();
}
function yieldUI(txt, f) { busy(txt, f); return new Promise(function (r) { setTimeout(r, 0); }); }
async function pipesFor(p) {
  var d = paneData(p), c = MS.pCache.get(d.arr); if (c) return c;
  await yieldUI('Tìm thành ống…', 0.02);
  var G = gridOf(d); c = await IRD.findPipes(G, {}, yieldUI); c.src = paneLabel(p); c.img = d.im.id; MS.pCache.set(d.arr, c); return c;
}
async function runPipes(p) {
  var d = paneData(p), r = await pipesFor(p); MS.pipes[d.im.id] = r; MS.view = 'pipes';
  log('Đo nhiều ống (' + paneLabel(p) + '): ' + r.pipes.length + ' ống, ' + r.tracks.length + ' thành, ' + (r.ms / 1000).toFixed(1) + ' s');
  r.pipes.forEach(function (q) { log('  Ống ' + q.id + ': OD ' + fmt(q.od, 0) + ' px, thành ' + q.tMed.map(function (v) { return fmt(v, 1); }).join(' / ') + ' px' + (q.bent ? ', cong ' + fmt(Math.abs(q.turn), 0) + '°' : '')); });
}
function lineSkip(d) {
  if (!(d.kind === 'img' || d.kind === 'mask') || d.res) return {};
  var rows = new Uint8Array(d.H), cols = new Uint8Array(d.W), n = 0;
  d.im.lines.forEach(function (l) { if (l.on === false) return; var a = Math.max(0, l.a - 2), b = l.b + 2; for (var i = a; i <= b; i++) { if (l.dir === 'h' && i < d.H) rows[i] = 1; if (l.dir === 'v' && i < d.W) cols[i] = 1; } n++; });
  return n ? {skipRows: rows, skipCols: cols} : {};
}
async function runAnom(p) {
  var d = paneData(p); if (d.kind === 'anom') { p.src = {img: d.im.id, key: MS.anom[d.im.id].srcKey}; d = paneData(p); }
  var pr = await pipesFor(p), G = gridOf(d), src = pr.pipes.length ? {pipes: pr.pipes} : {pipe: d.im.pipe};
  await yieldUI('Tính bản đồ bất thường…', 0.9);
  var o = Object.assign({zt: MS.zt, minArea: 120}, lineSkip(d)), A = IRD.anomalyMap(G, src, o);
  A.srcKey = p.src.key; A.src = paneLabel(p); A.img = d.im.id; A.base = d.arr; MS.anom[d.im.id] = A; MS.view = 'anom';
  log('Bản đồ bất thường (' + A.src + '): ' + {pipes: 'theo đường tâm ' + pr.pipes.length + ' ống', straight: 'ống thẳng (v1.2)', general: 'chế độ chung (không thấy ống)'}[A.mode] + ', ' + A.blobs.length + ' vùng |z| ≥ ' + MS.zt + ', ' + (A.ms / 1000).toFixed(1) + ' s');
  p.src = {img: d.im.id, key: 'anom'}; renderPaneSel();
}
/* ---- chuột ---- */
function imgPt(p, e) {
  var r = p.cv.getBoundingClientRect(), v = viewOf(p), Wc = Math.max(1, Math.floor(r.width)), Hc = Math.max(1, Math.floor(r.height));
  return [v.cx - Wc / 2 / v.sc + (e.clientX - r.left) / v.sc - 0.5, v.cy - Hc / 2 / v.sc + (e.clientY - r.top) / v.sc - 0.5];
}
function measDown(p, idx, e) {
  if (!paneData(p)) return; MS.paneIdx = idx; S.panes.forEach(function (q, i) { q.el.style.outline = i === idx ? '2px solid #18794e' : ''; });
  MS.drag = {p: p, pts: [imgPt(p, e)], sx: e.clientX, sy: e.clientY, len: 0}; e.preventDefault();
}
function measMove(e) {
  var g = MS.drag, q = imgPt(g.p, e), l = g.pts[g.pts.length - 1];
  g.len = Math.max(g.len, Math.hypot(e.clientX - g.sx, e.clientY - g.sy));
  if (Math.hypot(q[0] - l[0], q[1] - l[1]) * viewOf(g.p).sc >= 3) { g.pts.push(q); renderPane(g.p); }
}
function measUp(e) {
  var g = MS.drag; MS.drag = null; if (!g) return;
  var d = paneData(g.p); if (!d) return; var G = gridOf(d), pts = g.pts, m, a = pts[0], b = pts[pts.length - 1];
  busy('Đo…', 0.5);
  setTimeout(function () {
    try {
      if (MS.tool === 'point' || g.len < 6) { m = IRD.measureClick(G, a[0], a[1]); m.how = MS.tool === 'point' ? 'Đo từ một điểm' : 'Bấm 1 điểm'; }
      else {
        var chord = Math.hypot(b[0] - a[0], b[1] - a[1]), dev = 0; pts.forEach(function (q) { dev = Math.max(dev, Math.abs((q[0] - a[0]) * (b[1] - a[1]) - (q[1] - a[1]) * (b[0] - a[0])) / Math.max(1, chord)); });
        var st = IRD.normalAt(G, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 28), cross = chord > 0 ? Math.abs(((b[0] - a[0]) * st.nx + (b[1] - a[1]) * st.ny) / chord) : 0;
        if (dev < Math.max(6, 0.08 * chord) && (cross > 0.7 || chord < 160)) { m = IRD.measureSegment(G, a[0], a[1], b[0], b[1]); m.how = 'Đoạn cắt ngang thành'; }
        else { m = IRD.measurePath(G, pts, {step: 24}); m.how = 'Đường vẽ dọc thành'; }
      }
      if (!m.ok) { log('Đo: ' + (m.why || 'không tìm thấy thành ống')); MS.flash = {pts: pts, why: m.why || 'Không đo được'}; }
      else { delete m.P; m.id = MS.nextId++; m.img = d.im.id; m.src = paneLabel(g.p); m.time = new Date(); MS.list.push(m); MS.view = 'list'; MS.flash = null; logMeas(m, d.im); }
    } catch (err) { console.error(err); log('Lỗi đo: ' + err.message); }
    unbusy(); renderMeasBox(true); renderAll();
  }, 10);
}
function logMeas(m, im) {
  var M = mag(), px = pxmm(im);
  if (m.kind === 'path') log('Đo #' + m.id + ' (' + m.how + '): ' + m.nValid + ' điểm, trung vị ' + fmt(m.tMed, 1) + ' px (' + fmt(m.tMed * px / M, 2) + ' mm), nhỏ nhất ' + fmt(m.tMin, 1) + ' px' + (m.thin.length ? ', ' + m.thin.length + ' đoạn nghi mỏng' : ''));
  else log('Đo #' + m.id + ' (' + m.how + '): t = ' + fmt(m.t, 1) + ' px = ' + fmt(m.t * px / M, 2) + ' mm' + (m.fit && m.fit.ok ? ' (khớp mô hình; đỉnh–mép ' + fmt(m.tRaw, 1) + ' px)' : '') + (m.angle != null ? ', đoạn vẽ lệch ' + fmt(m.angle, 0) + '° so với pháp tuyến' : ''));
}
/* ---- lớp vẽ trên khung xem ---- */
function drawMeas(ctx, p, d, v, x0, y0, Wc, Hc) {
  if (!d || !d.im) return;
  var id = d.im.id, sc = v.sc, X = function (x) { return (x + 0.5 - x0) * sc; }, Y = function (y) { return (y + 0.5 - y0) * sc; }, M = mag(), px = pxmm(d.im);
  ctx.save(); ctx.font = '12px Segoe UI, system-ui, sans-serif'; ctx.lineJoin = 'round';
  function label(t, x, y, col) { var w = ctx.measureText(t).width + 8; ctx.fillStyle = 'rgba(10,14,20,.78)'; ctx.fillRect(x, y - 14, w, 18); ctx.fillStyle = col || '#fff'; ctx.fillText(t, x + 4, y); }
  function poly(P, col, w, dash) { if (P.length < 2) return; ctx.strokeStyle = col; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); P.forEach(function (q, i) { if (i) ctx.lineTo(X(q[0]), Y(q[1])); else ctx.moveTo(X(q[0]), Y(q[1])); }); ctx.stroke(); ctx.setLineDash([]); }
  function dot(x, y, col, r) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(X(x), Y(y), r || 3, 0, 7); ctx.fill(); }
  function seg(q, col, w) { // một điểm đo: mép ngoài -> đỉnh trong
    var ex = q.emx != null ? q.emx : q.ex, ey = q.emy != null ? q.emy : q.ey, ix = ex - q.nox * q.t, iy = ey - q.noy * q.t;
    ctx.strokeStyle = col; ctx.lineWidth = w || 2; ctx.beginPath(); ctx.moveTo(X(ex), Y(ey)); ctx.lineTo(X(ix), Y(iy)); ctx.stroke();
    var tx = -q.noy * 6 / Math.max(0.2, sc), ty = q.nox * 6 / Math.max(0.2, sc); [[ex, ey], [ix, iy]].forEach(function (z) { ctx.beginPath(); ctx.moveTo(X(z[0] - tx), Y(z[1] - ty)); ctx.lineTo(X(z[0] + tx), Y(z[1] + ty)); ctx.stroke(); });
    return [ex, ey, ix, iy];
  }
  if (MS.show) {
    var A = MS.anom[id];
    if (A && (p.src && p.src.key === 'anom' || MS.view === 'anom')) A.blobs.forEach(function (b) {
      var col = b.sign < 0 ? '#3d9bff' : '#ff9b2e'; ctx.strokeStyle = col; ctx.lineWidth = MS.selBlob === b.id ? 2.5 : 1.2; ctx.setLineDash([4, 3]);
      ctx.strokeRect(X(b.x0) - 2, Y(b.y0) - 2, (b.x1 - b.x0) * sc + 4, (b.y1 - b.y0) * sc + 4); ctx.setLineDash([]);
      if ((b.x1 - b.x0) * sc > 6 || MS.selBlob === b.id) label('B' + b.id, X(b.x1) + 3, Y(b.y0) + 10, col); });
    var P = MS.pipes[id];
    if (P) {
      P.tracks.forEach(function (tk) {
        var g = tk.pts.filter(function (q) { return q.ok; }), dim = tk.inside ? 0.45 : 1;
        poly(g.map(function (q) { return [q.emx != null ? q.emx : q.ex, q.emy != null ? q.emy : q.ey]; }), 'rgba(40,220,255,' + dim + ')', 1.6, tk.inside ? [5, 4] : null);
        poly(g.map(function (q) { var e = [q.emx != null ? q.emx : q.ex, q.emy != null ? q.emy : q.ey]; return [e[0] - q.nox * q.t, e[1] - q.noy * q.t]; }), 'rgba(255,225,60,' + dim + ')', 1.4, tk.inside ? [5, 4] : null);
        g.forEach(function (q) { if (q.thin) seg(q, '#ff3b30', 3); else if (q.skip) dot(q.ex, q.ey, '#999', 2.5); });
        if (g.length && !tk.inside) { var q0 = g[Math.floor(g.length / 2)]; if (sc > 0.12) label('T' + tk.id + ' ' + fmt(tk.tMed, 1) + ' px', X(q0.ex) + 6, Y(q0.ey) - 6, '#7fe9ff'); }
      });
      P.pipes.forEach(function (pp) {
        poly(pp.center, 'rgba(120,255,140,.85)', 1.3, [8, 6]);
        var c = pp.center[Math.floor(pp.center.length / 2)];
        label('Ống ' + pp.id + ': OD ' + fmt(pp.od, 0) + ' px · thành ' + pp.tMed.map(function (v) { return fmt(v, 1); }).join('/') + (pp.bent ? ' · cong ' + fmt(Math.abs(pp.turn), 0) + '°' : ''), X(c[0]) + 6, Y(c[1]), '#9dffb0');
      });
    }
    MS.list.forEach(function (m) {
      if (m.img !== id) return; var sel = MS.selMeas === m.id;
      if (m.kind === 'path') {
        poly(m.path, 'rgba(255,255,255,.55)', 1, [3, 3]);
        var g2 = m.pts.filter(function (q) { return q.ok; });
        poly(g2.map(function (q) { return [q.emx != null ? q.emx : q.ex, q.emy != null ? q.emy : q.ey]; }), '#28dcff', sel ? 2.4 : 1.6);
        poly(g2.map(function (q) { var e = [q.emx != null ? q.emx : q.ex, q.emy != null ? q.emy : q.ey]; return [e[0] - q.nox * q.t, e[1] - q.noy * q.t]; }), '#ffe13c', sel ? 2.2 : 1.4);
        g2.forEach(function (q) { if (q.thin) seg(q, '#ff3b30', 3); });
        var s0 = m.path[0]; label('#' + m.id + ' TV ' + fmt(m.tMed, 1) + ' · min ' + fmt(m.tMin, 1) + ' px', X(s0[0]) + 6, Y(s0[1]) - 8, '#7fe9ff');
      } else {
        if (m.seg) poly([[m.seg[0], m.seg[1]], [m.seg[2], m.seg[3]]], 'rgba(255,255,255,.6)', 1, [4, 3]);
        if (m.x0 != null) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(X(m.x0), Y(m.y0), 5, 0, 7); ctx.stroke(); }
        var e = seg(m, sel ? '#7CFC00' : '#28dcff', sel ? 3 : 2);
        label('#' + m.id + ' ' + fmt(m.t, 1) + ' px · ' + fmt(m.t * px / M, 2) + ' mm', X(Math.max(e[0], e[2])) + 10, Y((e[1] + e[3]) / 2), '#fff');
      }
    });
  }
  if (MS.drag && MS.drag.p === p) poly(MS.drag.pts, '#7CFC00', 2);
  if (MS.flash && MS.flash.pts) poly(MS.flash.pts, 'rgba(255,80,80,.8)', 2, [4, 3]);
  ctx.restore();
}
/* ---- bảng đo ---- */
function renderMeasBox(open) {
  var box = $('#measBox'); if (!box) return;
  if (open) box.style.display = 'block';
  if (box.style.display !== 'block') return;
  var im = S.cur, t = MS.tool ? MTOOLS[MS.tool] : MS.lastTool ? MTOOLS[MS.lastTool] : null, M = mag(), px = im ? pxmm(im) : 0.148, p = S.panes.length ? measPane() : null;
  var h = '<div class="mhd"><b>' + (t ? esc(t.name) : 'Đo và xem sơ bộ') + '</b>' + (MS.tool ? ' <span class="tag" style="background:#dcfae6;color:#067647">đang đo</span>' : '') + '<span style="flex:1"></span>' +
    (MS.tool ? '<button class="sm" id="mStop" title="Thoát chế độ đo (Esc)">Dừng</button>' : '') + '<button class="sm" id="mMin" title="Thu gọn / mở bảng">' + (MS.min ? '▴' : '▾') + '</button><button class="sm" id="mX" title="Đóng bảng (các phép đo vẫn giữ)">✕</button></div>';
  if (!MS.min) {
    h += '<div class="mbody">';
    if (t) h += '<div class="note" style="margin-top:0">' + t.hint + (MS.tool ? '<div class="mut" style="margin-top:3px">Lăn chuột: phóng to. Kéo chuột phải hoặc giữ Alt khi kéo: di chuyển ảnh. Esc: thoát.</div>' : '') + '</div>';
    if (MS.flash && MS.flash.why) h += '<div class="note" style="background:#fef3f2;border-color:#fecdca">' + esc(MS.flash.why) + '</div>';
    h += '<div class="mut">Đo trên khung: <b>' + esc(paneLabel(p)) + '</b> <span title="Bấm vào khung khác (khi đang đo) để đổi. Nên đo trên kết quả đã sửa line.">ⓘ</span></div>';
    h += '<div class="row" style="margin:4px 0"><span title="Khoảng cách nguồn → mặt tấm">SDD</span><input id="mSdd" size="5" value="' + (LS.get('meas.sdd', '') || '') + '"> mm <span title="Khoảng cách mặt tấm → trục ống (mặt phẳng tiếp tuyến). Theo EN 16407-1: chiều dày thật = chiều dày đo tại tấm / M, M = SDD / (SDD − OFD)">OFD</span><input id="mOfd" size="5" value="' + (LS.get('meas.ofd', '') || '') + '"> mm <span class="mut">M = ' + M.toFixed(3) + '</span></div>';
    // danh sách đo của ảnh này
    var L = im ? MS.list.filter(function (m) { return m.img === im.id; }) : [];
    h += '<div class="msec">Điểm / đường đo <span class="n">' + L.length + '</span></div>';
    if (L.length) h += '<table class="mt"><tr><th>#</th><th>Cách đo</th><th>t (px)</th><th>t tấm (mm)</th><th title="Chia hệ số phóng đại M">t thật (mm)</th><th></th></tr>' + L.map(function (m) {
      var tv = m.kind === 'path' ? m.tMed : m.t, note = m.kind === 'path' ? ('min ' + fmt(m.tMin, 1) + ' px · ' + m.nValid + ' điểm' + (m.thin.length ? ' · <span class="badv">' + m.thin.length + ' đoạn nghi mỏng</span>' : '') + (m.blur && m.blur.bias != null ? ' · bù nhoè ' + (m.blur.bias >= 0 ? '+' : '') + fmt(m.blur.bias, 1) + ' px' : '')) : (m.fit && m.fit.ok ? 'khớp mô hình (đỉnh–mép ' + fmt(m.tRaw, 1) + ')' : 'đỉnh–mép') + (m.angle != null ? ' · đoạn vẽ lệch ' + fmt(m.angle, 0) + '°' : '');
      return '<tr data-m="' + m.id + '" class="' + (MS.selMeas === m.id ? 'sel' : '') + '"><td>' + m.id + '</td><td>' + esc(m.how) + (m.kind === 'path' ? ' (TV)' : '') + '<div class="mut" style="font-size:11px;white-space:normal">' + note + '</div></td><td class="num">' + fmt(tv, 1) + '</td><td class="num">' + fmt(tv * px, 2) + '</td><td class="num"><b>' + fmt(tv * px / M, 2) + '</b></td><td><button class="sm" data-go="' + m.id + '">Xem</button> <button class="sm" data-del="' + m.id + '">✕</button></td></tr>'; }).join('') + '</table>';
    else h += '<div class="mut">Chưa có. Chọn công cụ 1 hoặc 3b trong menu <i>Đo và xem sơ bộ</i> rồi vẽ / bấm trên ảnh.</div>';
    // ống
    var P = im && MS.pipes[im.id];
    if (P) {
      h += '<div class="msec">Ống trên ảnh <span class="n">' + P.pipes.length + '</span> <span class="mut" style="font-weight:400">· ' + esc(P.src) + ' · ' + (P.ms / 1000).toFixed(1) + ' s</span></div>';
      h += P.pipes.length ? '<table class="mt"><tr><th>Ống</th><th>OD</th><th>Thành (TV, px)</th><th>Hình dạng</th><th></th></tr>' + P.pipes.map(function (q) {
        var tk = q.walls.map(function (w) { return P.tracks.find(function (z) { return z.id === w; }); }), thin = tk.reduce(function (s, z) { return s + z.thin.length; }, 0);
        return '<tr><td>' + q.id + '</td><td class="num">' + fmt(q.od, 0) + ' px<div class="mut">' + fmt(q.od * px / M, 1) + ' mm</div></td><td class="num">' + tk.map(function (z) { return fmt(z.tMed, 1); }).join(' / ') + '<div class="mut">' + tk.map(function (z) { return fmt(z.tMed * px / M, 2); }).join(' / ') + ' mm</div>' + (thin ? '<div class="badv">' + thin + ' đoạn nghi mỏng (min ' + fmt(Math.min.apply(null, tk.map(function (z) { return z.tMin; })), 1) + ' px)</div>' : '') + '</td><td style="white-space:normal">' + (q.bent ? 'cong ' + fmt(Math.abs(q.turn), 0) + '°' + (q.rBend ? ', R tâm ≈ ' + fmt(q.rBend, 0) + ' px (' + fmt(q.rBend / Math.max(1, q.od), 1) + '×OD)' : '') : 'thẳng') + '<div class="mut">dài ' + fmt(q.len, 0) + ' px</div></td><td><button class="sm" data-pipe="' + q.id + '">Xem</button></td></tr>'; }).join('') + '</table>' : '<div class="mut">Không ghép được cặp thành đối diện nào.</div>';
      var odd = P.tracks.filter(function (z) { return !P.pipes.some(function (q) { return q.walls.indexOf(z.id) >= 0; }); });
      if (odd.length) h += '<div class="mut" style="margin-top:4px">Thành lẻ: ' + odd.map(function (z) { return '<a href="#" data-track="' + z.id + '">T' + z.id + '</a> ' + fmt(z.tMed, 1) + ' px' + (z.inside ? ' <i>(trong lòng ống ' + z.inside + ': mực chất lỏng / cặn?)</i>' : ''); }).join(' · ') + '</div>';
    }
    // bất thường
    var A = im && MS.anom[im.id];
    if (A) {
      h += '<div class="msec">Vùng bất thường <span class="n">' + A.blobs.length + '</span> <span class="mut" style="font-weight:400">· ' + {pipes: 'theo đường tâm ống', straight: 'ống thẳng', general: 'chế độ chung'}[A.mode] + ' · ' + esc(A.src) + '</span></div>' +
        '<div class="row" style="margin-bottom:4px"><span>Ngưỡng |z| ≥</span><select id="mZt">' + [3, 4, 5, 6, 8].map(function (z) { return '<option' + (z === MS.zt ? ' selected' : '') + '>' + z + '</option>'; }).join('') + '</select><span class="mut">nhiễu σ = ' + fmt(A.info.noise * 100, 2) + '% độ đen</span></div>';
      h += A.blobs.length ? '<div style="max-height:180px;overflow:auto"><table class="mt"><tr><th>#</th><th>Loại</th><th>Vị trí (x, y)</th><th>Cỡ (mm)</th><th>z</th><th title="Chênh lệch độ đen trung bình so với ống đều">ΔD</th><th></th></tr>' + A.blobs.map(function (b) {
        return '<tr class="' + (MS.selBlob === b.id ? 'sel' : '') + '"><td>B' + b.id + '</td><td style="color:' + (b.sign < 0 ? '#1d7fe0' : '#c26400') + '">' + (b.sign < 0 ? 'giảm vật liệu' : 'tăng vật liệu') + '</td><td class="num">' + Math.round(b.x) + ', ' + Math.round(b.y) + '</td><td class="num">' + fmt((b.x1 - b.x0) * px, 1) + '×' + fmt((b.y1 - b.y0) * px, 1) + '</td><td class="num">' + fmt(b.zPeak, 0) + '</td><td class="num">' + fmt(b.dDmean * 100, 1) + '%</td><td><button class="sm" data-blob="' + b.id + '">Xem</button></td></tr>'; }).join('') + '</table></div>' : '<div class="mut">Không có vùng nào vượt ngưỡng.</div>';
    }
    h += '<div class="row" style="margin-top:8px;border-top:1px solid var(--line);padding-top:6px"><label><input type="checkbox" id="mShow"' + (MS.show ? ' checked' : '') + '> hiện lớp đo</label><span style="flex:1"></span><button class="sm" id="mCsv">Xuất CSV</button> <button class="sm" id="mClr">Xoá (ảnh này)</button></div>';
    h += '<div class="mut" style="font-size:11px;margin-top:4px">Số đo sơ bộ trên ảnh, để so sánh và tìm vùng nghi ngờ. Chiều dày chính thức theo EN 16407-1 và quy trình. Không đo qua line chưa sửa.</div></div>';
  }
  box.innerHTML = h; box.classList.toggle('min', MS.min);
  var on = function (s, f) { var el = box.querySelector(s); if (el) el.onclick = f; };
  on('#mX', function () { box.style.display = 'none'; setTool(null); });
  on('#mMin', function () { MS.min = !MS.min; renderMeasBox(); });
  on('#mStop', function () { setTool(null); });
  on('#mCsv', measCsv); on('#mClr', measClear);
  var sh = box.querySelector('#mShow'); if (sh) sh.onchange = function () { MS.show = this.checked; renderAll(); };
  ['#mSdd', '#mOfd'].forEach(function (s) { var el = box.querySelector(s); if (el) el.onchange = function () { LS.set(s === '#mSdd' ? 'meas.sdd' : 'meas.ofd', +this.value || 0); renderMeasBox(); renderAll(); }; });
  var zt = box.querySelector('#mZt'); if (zt) zt.onchange = function () { MS.zt = +this.value; LS.set('meas.zt', MS.zt); var A2 = MS.anom[S.cur.id]; if (A2) { A2.blobs = IRD.anomalyBlobs(A2, {zt: MS.zt, minArea: 120}); } renderMeasBox(); renderAll(); };
  box.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { var m = MS.list.find(function (z) { return z.id === +b.dataset.go; }); MS.selMeas = m.id; zoomMeas(m); renderMeasBox(); }; });
  box.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { MS.list = MS.list.filter(function (z) { return z.id !== +b.dataset.del; }); renderMeasBox(); renderAll(); }; });
  box.querySelectorAll('[data-blob]').forEach(function (b) { b.onclick = function () { var A3 = MS.anom[S.cur.id], q = A3.blobs.find(function (z) { return z.id === +b.dataset.blob; }); MS.selBlob = q.id; zoomRect(q.x0, q.y0, q.x1, q.y1, 6); renderMeasBox(); }; });
  box.querySelectorAll('[data-pipe]').forEach(function (b) { b.onclick = function () { var q = MS.pipes[S.cur.id].pipes.find(function (z) { return z.id === +b.dataset.pipe; }), xs = q.center.map(function (c) { return c[0]; }), ys = q.center.map(function (c) { return c[1]; }); zoomRect(Math.min.apply(null, xs) - q.od / 2, Math.min.apply(null, ys) - q.od / 2, Math.max.apply(null, xs) + q.od / 2, Math.max.apply(null, ys) + q.od / 2, 0); }; });
  box.querySelectorAll('[data-track]').forEach(function (b) { b.onclick = function (e) { e.preventDefault(); var tk = MS.pipes[S.cur.id].tracks.find(function (z) { return z.id === +b.dataset.track; }), g = tk.pts.filter(function (q) { return q.ok; }); zoomRect(Math.min.apply(null, g.map(function (q) { return q.ex; })) - 60, Math.min.apply(null, g.map(function (q) { return q.ey; })) - 60, Math.max.apply(null, g.map(function (q) { return q.ex; })) + 60, Math.max.apply(null, g.map(function (q) { return q.ey; })) + 60, 0); }; });
}
function zoomRect(x0, y0, x1, y1, pad) {
  var p = measPane() || S.panes[0], r = p.el.getBoundingClientRect(), w = Math.max(40, x1 - x0 + 2 * (pad || 0)), h = Math.max(40, y1 - y0 + 2 * (pad || 0));
  var sc = Math.min(32, Math.max(0.05, Math.min(r.width / w, r.height / h) * 0.8)), v = {cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, sc: sc};
  S.view = v; S.panes.forEach(function (q) { q.view = Object.assign({}, v); }); renderAll();
}
function zoomMeas(m) {
  if (m.kind === 'path') { var xs = m.path.map(function (q) { return q[0]; }), ys = m.path.map(function (q) { return q[1]; }); zoomRect(Math.min.apply(null, xs) - 60, Math.min.apply(null, ys) - 60, Math.max.apply(null, xs) + 60, Math.max.apply(null, ys) + 60, 0); }
  else zoomRect(Math.min(m.ex, m.px) - 3 * m.t, Math.min(m.ey, m.py) - 3 * m.t, Math.max(m.ex, m.px) + 3 * m.t, Math.max(m.ey, m.py) + 3 * m.t, 0);
}
function measClear() {
  if (!S.cur) return; var id = S.cur.id;
  MS.list = MS.list.filter(function (m) { return m.img !== id; }); delete MS.pipes[id]; delete MS.anom[id];
  S.panes.forEach(function (p) { if (p.src && p.src.img === id && p.src.key === 'anom') p.src = {img: id, key: 'orig'}; });
  MS.flash = null; renderPaneSel(); renderMeasBox(); renderAll();
}
function measForget(id) { MS.list = MS.list.filter(function (m) { return m.img !== id; }); delete MS.pipes[id]; delete MS.anom[id]; renderMeasBox(); }
function measCsv() {
  var im = S.cur; if (!im) return; var M = mag(), px = pxmm(im), rows = [['Ảnh', 'Khung đo', 'Loại dòng', 'Mã', 'Cách đo', 'Điểm', 'x mép ngoài', 'y mép ngoài', 'x đỉnh trong', 'y đỉnh trong', 't (px)', 't đỉnh-mép (px)', 't tại tấm (mm)', 'M', 't thật (mm)', 'Khớp mô hình', 'Nghi mỏng', 'Ghi chú']];
  function q2(v, d) { return v == null || v !== v ? '' : (+v).toFixed(d == null ? 2 : d); }
  function pt(src, type, code, how, i, q, note) { var ex = q.emx != null ? q.emx : q.ex, ey = q.emy != null ? q.emy : q.ey; rows.push([im.name, src, type, code, how, i, q2(ex, 1), q2(ey, 1), q2(ex - q.nox * q.t, 1), q2(ey - q.noy * q.t, 1), q2(q.t), q2(q.tRaw != null ? q.tRaw : q.t), q2(q.t * px, 3), q2(M, 3), q2(q.t * px / M, 3), q.fit && q.fit.ok ? 'có' : '', q.thin ? 'có' : '', note || q.skip || '']); }
  MS.list.filter(function (m) { return m.img === im.id; }).forEach(function (m) {
    if (m.kind === 'path') m.pts.forEach(function (q, i) { if (q.ok) pt(m.src, 'Đo tay', '#' + m.id, m.how, i + 1, q, m.blur && m.blur.bias != null ? 'bù nhoè ' + q2(m.blur.bias, 1) + ' px' : ''); });
    else pt(m.src, 'Đo tay', '#' + m.id, m.how, 1, m, m.angle != null ? 'đoạn vẽ lệch ' + q2(m.angle, 0) + ' độ' : '');
  });
  var P = MS.pipes[im.id];
  if (P) { P.pipes.forEach(function (q) { rows.push([im.name, P.src, 'Ống', 'Ống ' + q.id, 'Tự động', '', '', '', '', '', '', '', '', q2(M, 3), '', '', '', 'OD ' + q2(q.od, 1) + ' px (' + q2(q.od * px / M, 1) + ' mm); dài ' + q2(q.len, 0) + ' px; ' + (q.bent ? 'cong ' + q2(Math.abs(q.turn), 0) + ' độ, R tâm ' + q2(q.rBend, 0) + ' px' : 'thẳng') + '; thành T' + q.walls.join(', T')]); });
    P.tracks.forEach(function (tk) { tk.pts.forEach(function (q, i) { if (q.ok) pt(P.src, 'Thành (tự động)', 'T' + tk.id + (tk.inside ? ' (trong ống ' + tk.inside + ')' : ''), 'Bám thành', i + 1, q, tk.blur && tk.blur.bias != null ? 'bù nhoè ' + q2(tk.blur.bias, 1) + ' px' : ''); }); }); }
  var A = MS.anom[im.id];
  if (A) A.blobs.forEach(function (b) { rows.push([im.name, A.src, 'Vùng bất thường', 'B' + b.id, b.sign < 0 ? 'giảm vật liệu' : 'tăng vật liệu', '', q2(b.x, 0), q2(b.y, 0), '', '', '', '', '', '', '', '', '', 'cỡ ' + q2((b.x1 - b.x0) * px, 1) + ' x ' + q2((b.y1 - b.y0) * px, 1) + ' mm; diện tích ' + b.area + ' px; z ' + q2(b.zPeak, 1) + '; ΔD ' + q2(b.dDmean * 100, 2) + '%']); });
  if (rows.length === 1) { alert('Chưa có phép đo nào trên ảnh này.'); return; }
  var csv = '﻿' + rows.map(function (r) { return r.map(function (c) { c = String(c); return /[",;\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n');
  var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})); a.download = im.name.replace(/\.tiff?$/i, '') + '_do.csv'; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  log('Đã xuất ' + a.download + ' (' + (rows.length - 1) + ' dòng)');
}
