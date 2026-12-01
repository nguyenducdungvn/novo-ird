/* ================= mở ảnh ================= */
$('#bOpen').onclick = $('#bOpen2').onclick = async function () {
  if (window.showOpenFilePicker) {
    var hs; try { hs = await window.showOpenFilePicker({multiple: true, id: 'ird-open', types: [{description: 'Ảnh TIFF', accept: {'image/tiff': ['.tif', '.tiff']}}]}); } catch (e) { return; }
    var items = []; for (var i = 0; i < hs.length; i++) items.push({file: await hs[i].getFile(), fh: hs[i]});
    openItems(items);
  } else $('#fOpen').click();
};
$('#fOpen').onchange = function () { openItems(Array.from(this.files).map(function (f) { return {file: f}; })); this.value = ''; };
document.addEventListener('dragover', function (e) { e.preventDefault(); });
document.addEventListener('drop', async function (e) {
  e.preventDefault();
  var its = Array.from(e.dataTransfer.items || []).filter(function (it) { return it.kind === 'file'; });
  var hp = its.map(function (it) { try { return it.getAsFileSystemHandle ? it.getAsFileSystemHandle() : null; } catch (x) { return null; } });
  var fs = its.map(function (it) { return it.getAsFile(); });
  var items = [];
  for (var i = 0; i < its.length; i++) {
    var h = null; try { h = await hp[i]; } catch (x) {}
    if (h && h.kind === 'directory') { openFolderModal(h); return; }
    if (fs[i] && /\.tiff?$/i.test(fs[i].name)) items.push({file: fs[i], fh: h});
  }
  if (items.length) openItems(items);
});
function isDarkName(n) { return /(black|dark|\bnen\b|flat)/i.test(n); }
async function openItems(items) {
  try {
    for (var i = 0; i < items.length; i++) {
      var file = items[i].file;
      if (isDarkName(file.name) && !confirm(file.name + ' có vẻ là ảnh nền/ảnh tối. Vẫn mở như ảnh chụp?')) continue;
      busy('Đọc ' + file.name + '…', i / items.length);
      var buf = await file.arrayBuffer(), T = IRD.readTiff(buf.slice(0)), id = S.nextId++;
      var r = await call({cmd: 'load', id: id, buf: buf, name: file.name}, [buf]);
      var img = {id: id, name: file.name, file: file, fh: items[i].fh || null, dir: items[i].dir || null, T: T, W: r.W, H: r.H, info: r.info, role: 'main', lines: [], fit: null};
      if (S.imgs.some(function (x) { return x.role === 'main'; })) img.role = 'other';
      S.imgs.push(img);
      log('Đã mở ' + file.name + ' (' + r.W + '×' + r.H + (r.info.novo ? ', NOVO ' + (r.info.serial || '') + ', ' + (r.info.source || '') + ', chụp ' + (r.info.grab || '').replace('T', ' ').slice(0, 19) : ', không có thẻ NOVO') + ')');
      if (!r.info.novo) log('  Cảnh báo: file không có thẻ XML của NOVO. Vẫn xử lý được, nhưng bản xuất có thể không mở được bằng phần mềm hãng.');
      await detect(img);
    }
    if (!S.cur && S.imgs.length) setCur(S.imgs[0]);
    else renderSide();
    autoWL(); fitView(); renderAll();
  } catch (err) { alert('Lỗi mở ảnh: ' + err.message); }
  unbusy();
}
var openFiles = function (files) { return openItems(files.map(function (f) { return {file: f}; })); };
function mainImg() { return S.imgs.find(function (x) { return x.role === 'main'; }); }
function setCur(img) {
  S.cur = img; S.sel = null;
  if (!S.panes.length) buildPanes();
  S.panes.forEach(function (p, i) { p.src = i === 0 ? {img: img.id, key: 'orig'} : (bestFor(img) || {img: img.id, key: 'orig'}); });
  renderSide(); renderScores(); renderCal(); autoWL(); fitView(); renderAll();
}
function bestFor(img) {
  var rs = S.results.filter(function (r) { return r.img === img.id; });
  if (!rs.length) return null;
  rs.sort(function (a, b) { return (a.metrics.score == null ? 99 : a.metrics.score) - (b.metrics.score == null ? 99 : b.metrics.score); });
  return {img: img.id, key: rs[0].key};
}

/* ================= hiệu chuẩn ================= */
/* entries: [{name, path, getFile()}] lấy từ chọn thư mục (input) hoặc từ thư mục Hieu chuan trong thư mục ảnh */
var CAL_DIR_RE = /^(hieu[\s_-]*chuan|calib(ration)?|detectors?)$/i;
function noAccent(s) { return String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D'); }
function isCalDirName(n) { return CAL_DIR_RE.test(noAccent(n).trim()); }
async function tiffHead(file) { // đọc kích thước TIFF từ phần đầu file (không đọc cả ảnh)
  try { var b = await file.slice(0, Math.min(file.size, 16)).arrayBuffer(); var dv = new DataView(b), le = dv.getUint8(0) === 0x49, off = dv.getUint32(4, le);
    var hb = await file.slice(off, off + 2 + 12 * 40).arrayBuffer(), hv = new DataView(hb), n = hv.getUint16(0, le), W = 0, H = 0;
    for (var i = 0; i < n && 2 + 12 * i + 12 <= hb.byteLength; i++) { var t = hv.getUint16(2 + 12 * i, le), ty = hv.getUint16(4 + 12 * i, le), v = ty === 3 ? hv.getUint16(10 + 12 * i, le) : hv.getUint32(10 + 12 * i, le); if (t === 256) W = v; if (t === 257) H = v; }
    return {W: W, H: H}; } catch (e) { return {W: 0, H: 0}; }
}
async function loadCalibEntries(entries, auto, srcLabel) {
  var xml = null, xmlE = null;
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i]; if (!/\.xml$/i.test(e.name) || /defects|lookout/i.test(e.name)) continue;
    var t = await (await e.getFile()).text(); if (/CorrectionBundles/.test(t)) { xml = t; xmlE = e; break; }
  }
  var tifs = entries.filter(function (e) { return /\.tiff?$/i.test(e.name); });
  var info = {src: srcLabel || '', mode: xml ? 'xml' : 'noxml', files: []};
  var msg;
  if (xml) {
    var dx = IRD.parseDetectorXml(xml);
    function findPix(b, p) { if (!p) return null; var c = tifs.filter(function (e) { return e.name === p.file; }); return c.find(function (e) { return (e.path || '').indexOf(b.name) >= 0; }) || c[0] || null; }
    var bundles = dx.bundles.filter(function (b) { return b.pixmaps.some(function (p) { return p.i === 1 && findPix(b, p); }); });
    if (!bundles.length) {
      if (tifs.length) { info.mode = 'noxml'; info.note = 'Có file XML nhưng không thấy ảnh của bộ hiệu chuẩn nào trong XML; dùng các ảnh TIF có trong thư mục.'; }
      else throw new Error('Có file XML (' + xmlE.name + ') nhưng không có ảnh hiệu chuẩn (pixmap….tif) của bộ nào.');
    } else {
      var pick = bundles.find(function (b) { return b.name === dx.current; }) || bundles.slice().sort(function (a, b) { return String(b.pixmaps[0].date).localeCompare(String(a.pixmaps[0].date)); })[0];
      if (!auto && bundles.length > 1) {
        var list = bundles.map(function (b, i) { return (i + 1) + '. ' + b.name + ' (' + b.source + ')' + (b.name === dx.current ? '  ← đang dùng' : ''); }).join('\n');
        var ans = prompt('Chọn bộ hiệu chuẩn (số thứ tự):\n' + list, String(bundles.indexOf(pick) + 1));
        if (ans === null) return null; var n = parseInt(ans, 10); if (n >= 1 && n <= bundles.length) pick = bundles[n - 1];
      }
      var dk = pick.pixmaps.find(function (p) { return p.i === 1; }), lt = pick.pixmaps.find(function (p) { return p.i === 2; });
      var eD = findPix(pick, dk), eL = findPix(pick, lt);
      busy('Đọc ảnh hiệu chuẩn ' + pick.name + '…', 0.1);
      var bD = await (await eD.getFile()).arrayBuffer(), bL = eL ? await (await eL.getFile()).arrayBuffer() : null;
      var r = await call({cmd: 'calib', dark: bD, light: bL, roi: dx.roi, bundle: pick.name, serial: dx.serial, date: (lt || dk).date, files: [xmlE.name, eD.name].concat(eL ? [eL.name] : [])}, [bD].concat(bL ? [bL] : []));
      info.files = [xmlE.name, eD.name].concat(eL ? [eL.name] : []); info.current = dx.current; info.source = pick.source; info.hasLight = !!eL;
      S.cal = Object.assign(r.cal, {info: info});
      msg = 'Hiệu chuẩn: ' + pick.name + ' (' + pick.source + '), ' + r.cal.lines.length + ' cột/hàng lỗi.' + (eL ? '' : ' Không có ảnh sáng: chỉ dùng ảnh tối.');
    }
  }
  if (info.mode === 'noxml') {
    var heads = [];
    for (var j = 0; j < tifs.length; j++) { var f = await tifs[j].getFile(), h = await tiffHead(f); if (h.W && h.H) heads.push({e: tifs[j], f: f, W: h.W, H: h.H}); }
    // ảnh hiệu chuẩn có kích thước khung detector (khác ảnh chụp đã cắt): chọn kích thước xuất hiện nhiều nhất, lớn nhất
    heads.sort(function (a, b) { return b.W * b.H - a.W * a.H; });
    var big = heads.filter(function (h) { return h.W === heads[0].W && h.H === heads[0].H; });
    if (!big.length) throw new Error('Không thấy ảnh hiệu chuẩn (TIF) trong thư mục hiệu chuẩn.');
    if (big.length > 2) big = big.sort(function (a, b) { return b.f.lastModified - a.f.lastModified; }).slice(0, 2);
    busy('Đọc ' + big.length + ' ảnh hiệu chuẩn (không có XML)…', 0.1);
    var bufs = []; for (var q = 0; q < big.length; q++) bufs.push(await big[q].f.arrayBuffer());
    var r2 = await call({cmd: 'calib', pix: bufs, files: big.map(function (b) { return b.e.name; })}, bufs);
    info.files = big.map(function (b) { return b.e.name; }); info.hasLight = r2.cal.lightMedian != null;
    S.cal = Object.assign(r2.cal, {info: info});
    msg = 'Hiệu chuẩn (không có XML): ' + info.files.join(', ') + ', ' + r2.cal.lines.length + ' cột/hàng lỗi. Vùng cắt sẽ được dò theo ảnh.' + (info.hasLight ? '' : ' Chỉ có ảnh tối.');
  }
  log(msg); unbusy(); return S.cal;
}
$('#bCal').onclick = function () { $('#fCal').click(); };
$('#fCal').onchange = async function () {
  var files = Array.from(this.files); this.value = '';
  var entries = files.map(function (f) { return {name: f.name, path: f.webkitRelativePath || f.name, getFile: function () { return Promise.resolve(f); }}; });
  try { var c = await loadCalibEntries(entries, false, files[0] ? (files[0].webkitRelativePath || '').split('/')[0] : ''); if (c) { LS.set('cal', c); renderCal(); await redetectAll(); } }
  catch (err) { alert('Lỗi nạp hiệu chuẩn: ' + err.message); }
  unbusy();
};
async function redetectAll() { for (var j = 0; j < S.imgs.length; j++) await detect(S.imgs[j]); unbusy(); renderSide(); renderScores(); renderCal(); renderAll(); }
function renderCal() {
  var c = S.cal, el = $('#calInfo');
  if (!c) { el.innerHTML = 'Chưa nạp. Không bắt buộc, nhưng nên có: line thấy rõ trên ảnh hiệu chuẩn mà khó thấy trên phim (sát mép vật, vùng sáng) vẫn được sửa. Xem <a href="#" id="lnkHelpCal">Hướng dẫn → Hiệu chuẩn</a>.'; var a = $('#lnkHelpCal'); if (a) a.onclick = function (e) { e.preventDefault(); openHelp('h-cal'); }; }
  else {
    var cols = c.lines.filter(function (l) { return l.ddir === 'col'; }), rows = c.lines.filter(function (l) { return l.ddir === 'row'; }), inf = c.info || {};
    el.innerHTML = '<div class="kv"><span>Detector</span><span>' + esc(c.serial || '(không rõ, không có XML)') + '</span><span>Bộ</span><span>' + esc(c.bundle || '') + (inf.current && c.bundle === inf.current ? ' <span class="tag">đang dùng</span>' : '') + '</span>' +
      (inf.source ? '<span>Nguồn</span><span>' + esc(inf.source) + '</span>' : '') + '<span>File</span><span>' + esc((inf.files || []).join(', ')) + '</span>' +
      '<span>Cột lỗi</span><span>' + cols.map(function (l) { return l.a + (l.b > l.a ? '–' + l.b : ''); }).join(', ') + '</span>' +
      (rows.length ? '<span>Hàng lỗi</span><span>' + rows.map(function (l) { return l.a + (l.b > l.a ? '–' + l.b : ''); }).join(', ') + '</span>' : '') + '</div>' +
      '<div class="row" style="margin-top:4px"><button class="sm" id="bCalOff">Bỏ hiệu chuẩn</button></div>';
    $('#bCalOff').onclick = async function () { S.cal = null; LS.set('cal', null); await call({cmd: 'clearCalib'}); renderCal(); await redetectAll(); };
  }
  var im = S.cur, cc = $('#calCmp');
  if (!im || !im.cmp) { cc.innerHTML = ''; return; }
  var k = im.cmp, V = {better: ['Có hiệu chuẩn tốt hơn', 'good'], same: ['Như nhau', 'midv'], worse: ['Không hiệu chuẩn tốt hơn', 'badv']}[k.verdict];
  cc.innerHTML = '<div style="font-weight:600;margin-bottom:2px">So sánh trên ' + esc(im.name) + ': <span class="' + V[1] + '">' + V[0] + '</span></div>' +
    '<div class="kv"><span>Có hiệu chuẩn</span><span>còn sót ' + k.withLeft + ' line' + (k.withLeftList.length ? ' (' + k.withLeftList.join(', ') + ')' : '') + ', sửa thừa ' + k.withExtra + '</span>' +
    '<span>Không hiệu chuẩn</span><span>còn sót ' + k.noLeft + ' line' + (k.noLeftList.length ? ' (' + k.noLeftList.join(', ') + ')' : '') + ', sửa thừa ' + k.noExtra + '</span>' +
    '<span>Độ khớp</span><span>' + k.calSeen + '/' + k.calIn + ' line hiệu chuẩn (vùng có vật) thấy được trên ảnh' + (im.fit ? '; góc ' + im.fit.rot + '°' + (im.fit.roiGuessed ? ', vùng cắt dò được: ' + im.fit.roi.l + ',' + im.fit.roi.t : '') : '') + '</span>' +
    '<span>Đang dùng</span><span><b>' + (im.calUsed === 'on' ? 'có hiệu chuẩn' : 'không hiệu chuẩn') + '</b></span></div>' +
    (im.warn && im.warn.length ? im.warn.map(function (w) { return '<div class="note">' + esc(w) + '</div>'; }).join('') : '');
}
$('#calMode').onchange = function () { LS.set('calMode', this.value); redetectAll(); };

/* ================= dò line ================= */
function detOpt() { return {k: +$('#kSens').value, dilate: +$('#dil').value, policy: $('#policy').value, calMode: $('#calMode').value, algo: DEF.single}; }
async function detect(img, opt) {
  var r = await call({cmd: 'detect', id: img.id, opt: opt || detOpt()});
  img.lines = r.lines; img.fit = r.fit; img.calSkipped = r.calSkipped; img.cmp = r.cmp; img.calUsed = r.used; img.warn = r.warn;
  S.results = S.results.filter(function (x) { return x.img !== img.id && !(x.others || []).includes(img.id); });
  var nd = r.lines.filter(function (l) { return l.kind === 'dead'; }).length;
  log(img.name + ': ' + r.lines.length + ' line lỗi (' + nd + ' chết)' + (r.cmp ? '; ' + {better: 'có hiệu chuẩn tốt hơn', same: 'có/không hiệu chuẩn như nhau', worse: 'KHÔNG hiệu chuẩn tốt hơn'}[r.cmp.verdict] + ' (sót ' + r.cmp.withLeft + ' / ' + r.cmp.noLeft + ' line) → ' + (r.used === 'on' ? 'dùng hiệu chuẩn' : 'không dùng hiệu chuẩn') : ''));
  (r.warn || []).forEach(function (w) { log('  Cảnh báo: ' + w); });
  unbusy(); return r;
}
$('#kSens').oninput = function () { $('#kSensV').textContent = this.value; };
$('#bRedetect').onclick = function () { redetectAll().catch(function (e) { alert(e.message); unbusy(); }); };
['#dil', '#policy'].forEach(function (s) { $(s).onchange = $('#bRedetect').onclick; });
