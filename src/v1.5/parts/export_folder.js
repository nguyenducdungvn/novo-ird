/* ================= đặt tên, lưu ================= */
var EXP = Object.assign({suffix: 'IRD', algo: false, orig: false, where: 'same', overwrite: false}, LS.get('exp', {}));
function cleanSuffix(s) { return noAccent(String(s || '')).replace(/^[\s_]+|\s+$/g, '').replace(/[^A-Za-z0-9_-]/g, ''); }
function codeOf(r) { return r.kind === 'fuse' ? 'ghep' + (r.mode && r.mode !== 'replace' ? '-' + r.mode : '') : r.key; }
function outName(base, code, v, cfg) {
  cfg = cfg || EXP; var stem = base.replace(/\.tiff?$/i, ''), suf = cleanSuffix(cfg.suffix) || 'IRD';
  return stem + '_' + suf + (cfg.algo && code ? '-' + code : '') + (v === 'orig' ? '_thegoc' : '') + '.tif';
}
function isOutputName(n, cfg) { // file do app tạo (hậu tố hiện tại hoặc mặc định)
  var sufs = [cleanSuffix((cfg || EXP).suffix) || 'IRD', 'IRD'].map(function (s) { return s.replace(/[-]/g, '\\-'); });
  return new RegExp('_(' + sufs.join('|') + ')(-[A-Za-z0-9-]+)?(_thegoc)?\\.tiff?$', 'i').test(n);
}
function descOf(r, im) {
  var lines = im.lines.filter(function (l) { return l.on !== false; }), dt = new Date();
  var s = 'Image Remove Deadlines v' + IRD.VERSION + '; ' + new Date(dt - dt.getTimezoneOffset() * 60000).toISOString().slice(0, 19) + '; ' +
    (r.kind === 'fuse' ? 'ghep ' + (r.mode || 'replace') + ' voi ' + (r.helperNames || (r.others || []).map(function (id) { var o = imgById(id); return o ? o.name : id; })).join(', ') : 'thuat toan ' + r.key) +
    '; hieu chuan: ' + (im.calUsed === 'on' ? 'co' : 'khong') + '; ' + lines.length + ' line: ' + lines.map(function (l) { return (l.dir === 'h' ? 'H' : 'V') + l.a + '-' + l.b; }).join(' ') + '; anh goc ' + im.name + ' SOP ' + ((im.info && im.info.sop) || '');
  return noAccent(s);
}
async function fileExists(dir, name) { try { await dir.getFileHandle(name); return true; } catch (e) { return false; } }
async function writeFile(dir, name, bytes) { var fh = await dir.getFileHandle(name, {create: true}), w = await fh.createWritable(); await w.write(bytes); await w.close(); }
function download(name, bytes, type) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], {type: type || 'image/tiff'})); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000); }
/* Thư mục chứa ảnh gốc: có sẵn (mở từ thư mục) hoặc hỏi một lần, mở sẵn ở đúng chỗ, kiểm tra đúng thư mục */
S.dirs = [];
async function srcDirOf(im) {
  if (im.dir) return im.dir;
  for (var i = 0; i < S.dirs.length; i++) if (await dirHas(S.dirs[i], im)) return (im.dir = S.dirs[i]);
  if (!window.showDirectoryPicker) throw new Error('Trình duyệt không cho ghi vào thư mục. Dùng Chrome hoặc Edge, hoặc chọn "Tải về".');
  alert('Trình duyệt không cho biết thư mục của ' + im.name + '.\nHộp chọn thư mục sẽ mở ở đó (nếu được): bấm "Chọn thư mục" một lần để cho phép lưu cạnh ảnh gốc.');
  var opt = {mode: 'readwrite', id: 'ird-src'}; if (im.fh) opt.startIn = im.fh;
  var d = await window.showDirectoryPicker(opt);
  if (!(await dirHas(d, im))) { if (!confirm('Thư mục "' + d.name + '" không chứa ' + im.name + '. Vẫn lưu vào đó?')) throw new Error('Đã huỷ'); }
  S.dirs.push(d); im.dir = d; return d;
}
async function dirHas(d, im) {
  try { if (im.fh && d.resolve) { var p = await d.resolve(im.fh); if (p && p.length === 1) return true; } } catch (e) {}
  try { var f = await (await d.getFileHandle(im.name)).getFile(); return f.size === (im.file ? im.file.size : -1); } catch (e) { return false; }
}
/* Ghi kết quả r của ảnh im. cfg: {suffix, algo, orig, where, overwrite}; dir cho where='other'. Trả về [{name, status}] */
async function exportResult(r, im, cfg, otherDir, askOverwrite) {
  var variants = ['derived'].concat(cfg.orig ? ['orig'] : []), u = r.u16.slice();
  var res = await call({cmd: 'export', id: im.id, u16: u.buffer, variants: variants, desc: descOf(r, im)}, [u.buffer]), out = [];
  var dir = cfg.where === 'same' ? await srcDirOf(im) : cfg.where === 'other' ? otherDir : cfg.where === 'sub' ? await (await srcDirOf(im)).getDirectoryHandle('IRD_xuat', {create: true}) : null;
  for (var i = 0; i < res.files.length; i++) {
    var f = res.files[i], nm = outName(im.name, codeOf(r), f.v, cfg);
    if (!dir) { download(nm, new Uint8Array(f.bytes)); out.push({name: nm, status: 'tải về'}); continue; }
    if (nm === im.name) throw new Error('Tên file kết quả trùng tên ảnh gốc');
    if (await fileExists(dir, nm) && !cfg.overwrite) {
      if (!(askOverwrite && confirm('Đã có ' + nm + '. Ghi đè?'))) { out.push({name: nm, status: 'đã có, bỏ qua'}); continue; }
    }
    await writeFile(dir, nm, new Uint8Array(f.bytes)); out.push({name: nm, status: 'đã lưu', dir: dir.name});
  }
  return out;
}

/* ================= xuất (tương tác) ================= */
$('#bExport').onclick = function () { if (S.expSel) openExport(S.expSel); else { var b = bestFor(S.cur); if (b) openExport(getRes(b.img, b.key)); } };
var EX = null;
function expCfgFromUI() { return {suffix: $('#exSuf').value, algo: $('#exAlgo').checked, orig: $('#exOrig').checked, where: document.querySelector('[name=exWhere]:checked').value, overwrite: $('#exOver').checked}; }
function refreshExpEx() {
  if (!EX) return; var im = imgById(EX.img), cfg = expCfgFromUI(), ok = !!cleanSuffix(cfg.suffix);
  $('#exEx').innerHTML = ok ? '→ <b>' + esc(outName(im.name, codeOf(EX), 'derived', cfg)) + '</b>' + (cfg.orig ? '<br>→ <b>' + esc(outName(im.name, codeOf(EX), 'orig', cfg)) + '</b>' : '') : '<span class="badv">Hậu tố trống: không lưu được cạnh ảnh gốc.</span>';
  $('#exGo').disabled = !ok && cfg.where !== 'download';
}
function openExport(r) {
  if (!r) return; EX = r; var im = imgById(r.img);
  $('#exInfo').innerHTML = '<span>Ảnh gốc</span><span>' + esc(im.name) + '</span><span>Kết quả</span><span>' + esc(r.label) + ' ' + badge(r.metrics.status) + '</span>';
  $('#exSuf').value = EXP.suffix; $('#exAlgo').checked = EXP.algo; $('#exOrig').checked = EXP.orig; $('#exOver').checked = EXP.overwrite;
  document.querySelector('[name=exWhere][value=' + EXP.where + ']').checked = true;
  $('#exDirN').textContent = S.outDir ? S.outDir.name : '(chưa chọn)';
  refreshExpEx(); $('#mExport').style.display = 'flex';
}
['#exSuf', '#exAlgo', '#exOrig', '#exOver'].forEach(function (s) { $(s).oninput = $(s).onchange = refreshExpEx; });
document.querySelectorAll('[name=exWhere]').forEach(function (x) { x.onchange = refreshExpEx; });
$('#exCancel').onclick = function () { $('#mExport').style.display = 'none'; };
$('#exDir').onclick = async function () {
  if (!window.showDirectoryPicker) { alert('Cần Chrome hoặc Edge để chọn thư mục.'); return; }
  try { S.outDir = await window.showDirectoryPicker({mode: 'readwrite', id: 'ird-out'}); $('#exDirN').textContent = S.outDir.name; document.querySelector('[name=exWhere][value=other]').checked = true; refreshExpEx(); } catch (e) {}
};
$('#exGo').onclick = async function () {
  var cfg = expCfgFromUI(); cfg.suffix = cleanSuffix(cfg.suffix) || 'IRD';
  if (cfg.where === 'other' && !S.outDir) { $('#exDir').click(); return; }
  EXP = cfg; LS.set('exp', EXP);
  try { busy('Ghi file…', 0.5); var n = await exportResult(EX, imgById(EX.img), cfg, S.outDir, true);
    log('Xuất: ' + n.map(function (x) { return x.name + ' (' + x.status + (x.dir ? ' → ' + x.dir : '') + ')'; }).join(', ')); $('#mExport').style.display = 'none'; }
  catch (e) { if (e.name !== 'AbortError' && e.message !== 'Đã huỷ') alert('Lỗi xuất: ' + e.message); }
  unbusy();
};

/* ================= xử lý thư mục (tự động, tăng dần) ================= */
var FD = {root: null, files: [], state: null, cal: null, calEntries: null};
var STATE_FILE = 'IRD_trang_thai.json', LOG_FILE = 'IRD_nhat_ky.csv', CAL_DIR = 'Hieu chuan';
$('#bFolder').onclick = function () { openFolderModal(null); };
function openFolderModal(h) {
  $('#fdAlg').innerHTML = IRD.ALGOS.map(function (a) { return '<option value="' + a.id + '"' + (DEF.single === a.id ? ' selected' : '') + '>' + a.name + (DEF.single === a.id ? ' ★' : '') + '</option>'; }).join('');
  $('#fdFuse').innerHTML = [['replace', 'Thay thế'], ['average', 'Trung bình'], ['median', 'Trung vị']].map(function (f) { return '<option value="' + f[0] + '"' + (DEF.fuse === f[0] ? ' selected' : '') + '>' + f[1] + (DEF.fuse === f[0] ? ' ★' : '') + '</option>'; }).join('');
  var o = LS.get('fdOpt', {});
  $('#fdSuf').value = EXP.suffix; $('#fdOrig').checked = !!EXP.orig; $('#fdRec').checked = !!o.rec; $('#fdRetry').checked = false; $('#fdUpd').checked = !!o.upd; $('#fdOver').checked = false;
  $('#fdCalMode').value = o.calMode || 'auto'; document.querySelector('[name=fdWhere][value=' + (o.where || 'same') + ']').checked = true;
  $('#mFolder').style.display = 'flex'; fdEx();
  if (h) { FD.root = h; scanFolder(); }
}
$('#fdClose').onclick = function () { $('#mFolder').style.display = 'none'; };
function fdCfg() { return {suffix: cleanSuffix($('#fdSuf').value) || 'IRD', algo: false, orig: $('#fdOrig').checked, where: document.querySelector('[name=fdWhere]:checked').value, overwrite: $('#fdOver').checked}; }
function fdEx() { var c = fdCfg(); $('#fdEx').textContent = 'ví dụ: 20-V-431 4.tif → ' + outName('20-V-431 4.tif', '', 'derived', c) + (c.orig ? ' + ' + outName('20-V-431 4.tif', '', 'orig', c) : ''); }
['#fdSuf', '#fdOrig'].forEach(function (s) { $(s).oninput = $(s).onchange = function () { fdEx(); if (FD.root) classify(); }; });
document.querySelectorAll('[name=fdWhere]').forEach(function (x) { x.onchange = function () { if (FD.root) classify(); }; });
$('#fdRec').onchange = function () { if (FD.root) scanFolder(); };
$('#fdRetry').onchange = $('#fdUpd').onchange = function () { if (FD.root) classify(); };
$('#fdPick').onclick = async function () {
  if (!window.showDirectoryPicker) return alert('Cần Chrome hoặc Edge để chọn thư mục.');
  try { FD.root = await window.showDirectoryPicker({mode: 'readwrite', id: 'ird-folder'}); } catch (e) { return; }
  scanFolder();
};
async function listAll(dir, pre, rec, out) {
  for await (var e of dir.values()) {
    var p = pre + e.name;
    if (e.kind === 'file') out.push({name: e.name, path: p, fh: e, dir: dir});
    else if (e.kind === 'directory' && rec) await listAll(e, p + '/', rec, out);
  }
  return out;
}
async function scanFolder() {
  var root = FD.root; $('#fdName').textContent = root.name; busy('Đọc thư mục ' + root.name + '…', 0.1);
  try {
    // trạng thái các lần trước
    FD.state = {app: 'Image Remove Deadlines', files: {}};
    try { FD.state = JSON.parse(await (await (await root.getFileHandle(STATE_FILE)).getFile()).text()); FD.state.files = FD.state.files || {}; } catch (e) {}
    // thư mục hiệu chuẩn
    FD.calDir = null; FD.calEntries = null;
    for await (var e of root.values()) if (e.kind === 'directory' && isCalDirName(e.name)) { FD.calDir = e; break; }
    if (FD.calDir) FD.calEntries = (await listAll(FD.calDir, FD.calDir.name + '/', true, [])).map(function (x) { return {name: x.name, path: x.path, getFile: function () { return x.fh.getFile(); }, fh: x.fh}; });
    // ảnh
    var all = [], rec = $('#fdRec').checked;
    for await (var e2 of root.values()) {
      if (e2.kind === 'file') all.push({name: e2.name, path: e2.name, fh: e2, dir: root});
      else if (rec && !isCalDirName(e2.name) && !/^IRD_xuat$/i.test(e2.name)) await listAll(e2, e2.name + '/', true, all);
    }
    FD.all = all.filter(function (f) { return /\.tiff?$/i.test(f.name); });
    for (var i = 0; i < FD.all.length; i++) { var fl = await FD.all[i].fh.getFile(); FD.all[i].size = fl.size; FD.all[i].mtime = fl.lastModified; }
    await renderFdCal();
    await classify();
  } catch (err) { alert('Lỗi đọc thư mục: ' + err.message); }
  unbusy();
}
async function renderFdCal() {
  var el = $('#fdCal');
  if (!FD.calEntries) {
    el.innerHTML = 'Không có thư mục hiệu chuẩn trong <b>' + esc(FD.root.name) + '</b>: sẽ chạy <b>không dùng hiệu chuẩn</b> (chỉ dò line trên ảnh). ' +
      '<button class="sm" id="fdMkCal">Tạo thư mục "' + CAL_DIR + '"</button> rồi chép file hiệu chuẩn vào đó (xem hướng dẫn trong thư mục, hoặc <a href="#" id="fdHelpCal">Hướng dẫn → Hiệu chuẩn</a>).';
    $('#fdMkCal').onclick = makeCalDir; $('#fdHelpCal').onclick = function (e) { e.preventDefault(); openHelp('h-cal'); };
    return;
  }
  var xmls = FD.calEntries.filter(function (x) { return /\.xml$/i.test(x.name) && !/defects|lookout/i.test(x.name); }), tifs = FD.calEntries.filter(function (x) { return /\.tiff?$/i.test(x.name); });
  el.innerHTML = 'Thư mục hiệu chuẩn: <b>' + esc(FD.calDir.name) + '</b>: ' + xmls.length + ' file XML, ' + tifs.length + ' ảnh TIF. ' +
    (!tifs.length ? '<span class="badv">Chưa có ảnh hiệu chuẩn: sẽ chạy không hiệu chuẩn.</span>' : (xmls.length ? 'Sẽ dùng bộ hiệu chuẩn đang dùng trong XML.' : '<span class="midv">Không có XML: dùng ảnh tối/sáng, tự dò vùng cắt.</span>')) +
    ' Hiệu chuẩn chỉ dùng khi tốt hơn (chế độ Tự động).';
}
async function makeCalDir() {
  try {
    var d = await FD.root.getDirectoryHandle(CAL_DIR, {create: true});
    var txt = ['HƯỚNG DẪN: chép file hiệu chuẩn detector vào thư mục này', '',
      'Image Remove Deadlines tự tìm thư mục tên "Hieu chuan" (hoặc "Detectors", "Calibration") nằm trong thư mục ảnh.', '',
      'Cách 1 (nên dùng): chép nguyên thư mục detector của NOVO, ví dụ:',
      '  ...\\Detectors\\18024A\\  gồm 18024A.xml và thư mục bộ hiệu chuẩn đang dùng (ví dụ "Gamma {2026-11-20 22-05-55}" chứa pixmap7532.tif, pixmap48556.tif).',
      '  Tối thiểu: file <số seri>.xml + 2 ảnh pixmap của bộ đang dùng (CurrentBundle trong XML). Không cần Default, UCF, Lookout, Root, defects.xml.', '',
      'Cách 2 (không có XML): chỉ chép 2 ảnh pixmap….tif của bộ hiệu chuẩn (ảnh tối + ảnh sáng). App phân biệt ảnh tối/sáng theo mức xám và tự dò vùng cắt.', '',
      'Phải là bộ hiệu chuẩn đang dùng lúc chụp ảnh (xem LastCorrectionTime trong ảnh / ngày của bộ). Bộ cũ hoặc của detector khác sẽ làm kết quả kém đi; app so sánh có/không hiệu chuẩn và báo nếu không có lợi.',
      'Ảnh trong thư mục này không bị xử lý như ảnh chụp.'].join('\r\n');
    if (!(await fileExists(d, 'HUONG DAN - chep file hieu chuan vao day.txt'))) await writeFile(d, 'HUONG DAN - chep file hieu chuan vao day.txt', new TextEncoder().encode('﻿' + txt));
    log('Đã tạo thư mục ' + FD.root.name + '\\' + CAL_DIR + ' kèm file hướng dẫn. Chép file hiệu chuẩn vào rồi bấm Đọc lại.');
    scanFolder();
  } catch (e) { alert('Không tạo được thư mục: ' + e.message); }
}
$('#fdRescan').onclick = function () { if (FD.root) scanFolder(); };
function stemTokens(n) { return stemOf(n).toLowerCase().split(/[\s_.\-]+/).filter(Boolean); }
function stemOf(n) { var s = n.replace(/\.tiff?$/i, '').trim(), p; do { p = s; s = s.replace(/[\s_]+([A-Da-d]|\d+(\.\d+)?s?)$/, '').replace(/-\d$/, ''); } while (s !== p && s.length > 2); return s; }
/* Gom ảnh cùng vị trí theo tên: cùng thư mục và phần đầu tên (bỏ hậu tố A/B, số giây, -1) của ảnh này là phần đầu tên ảnh kia. App kiểm tra lại bằng nội dung ảnh khi ghép. */
function groupByName(files) {
  var par = files.map(function (_, i) { return i; }), tk = files.map(function (f) { return stemTokens(f.name); });
  function find(i) { while (par[i] !== i) i = par[i] = par[par[i]]; return i; }
  for (var i = 0; i < files.length; i++) for (var j = i + 1; j < files.length; j++) {
    if (files[i].dir !== files[j].dir) continue;
    var a = tk[i], b = tk[j], s = a.length <= b.length ? a : b, l = a.length <= b.length ? b : a, ok = s.length >= 1;
    for (var q = 0; q < s.length && ok; q++) if (s[q] !== l[q]) ok = false;
    if (ok && (s.join('').length >= 3)) par[find(i)] = find(j);
  }
  var g = {}; files.forEach(function (f, i) { var r = find(i); (g[r] = g[r] || []).push(f); });
  return Object.keys(g).map(function (k) { return g[k]; });
}
async function classify() {
  var cfg = fdCfg(), st = FD.state.files, retry = $('#fdRetry').checked, upd = $('#fdUpd').checked;
  var imgs = FD.all.filter(function (f) { return !isOutputName(f.name, cfg) && !/^pixmap/i.test(f.name) && !isDarkName(f.name); });
  var skippedNames = FD.all.length - imgs.length;
  for (var i = 0; i < imgs.length; i++) {
    var f = imgs[i], s = st[f.path], outDir = f.dir;
    if (cfg.where === 'sub') { try { outDir = await f.dir.getDirectoryHandle('IRD_xuat'); } catch (e) { outDir = null; } }
    var exp = outName(f.name, '', 'derived', cfg), has = outDir ? await fileExists(outDir, exp) : false;
    f.expName = exp;
    if (!s) f.cls = has ? 'done-ext' : 'new';
    else if (s.size !== f.size || s.mtime !== f.mtime) f.cls = 'changed';
    else if (s.status === 'loi') f.cls = retry ? 'retry' : 'failed';
    else f.cls = has ? 'done' : 'missing';
    f.prev = s;
  }
  FD.groups = groupByName(imgs);
  FD.groups.forEach(function (g) {
    var anyNew = g.some(function (f) { return /^(new|changed|retry|missing)$/.test(f.cls); });
    g.forEach(function (f) { f.todo = /^(new|changed|retry|missing)$/.test(f.cls) || (upd && anyNew && /^done/.test(f.cls)); });
  });
  var cnt = {}; imgs.forEach(function (f) { cnt[f.cls] = (cnt[f.cls] || 0) + 1; });
  var nT = imgs.filter(function (f) { return f.todo; }).length;
  $('#fdSum').innerHTML = '<b>' + imgs.length + '</b> ảnh, ' + FD.groups.length + ' nhóm theo tên. Cần làm: <b>' + nT + '</b>' +
    ' · mới ' + (cnt['new'] || 0) + ' · đã đổi ' + (cnt.changed || 0) + ' · thiếu file kết quả ' + (cnt.missing || 0) + ' · đã làm (bỏ qua) ' + ((cnt.done || 0) + (cnt['done-ext'] || 0)) + ' · lỗi lần trước ' + ((cnt.failed || 0) + (cnt.retry || 0)) +
    (skippedNames ? ' · bỏ qua ' + skippedNames + ' file kết quả/ảnh tối' : '');
  var L = {'new': 'mới', changed: 'đã đổi từ lần trước', missing: 'chưa có file ' + cleanSuffix(cfg.suffix), done: 'đã làm', 'done-ext': 'đã có file kết quả', failed: 'lỗi lần trước', retry: 'làm lại (lỗi lần trước)'};
  $('#fdTable tbody').innerHTML = FD.groups.map(function (g, gi) {
    return g.map(function (f, j) {
      return '<tr data-p="' + esc(f.path) + '"><td>' + (j === 0 ? gi + 1 : '') + '</td><td>' + esc(f.path) + '</td><td class="' + (f.todo ? '' : 'mut') + '">' + L[f.cls] + (f.cls === 'failed' && f.prev ? ': ' + esc(f.prev.reason || '') : '') + (f.todo && /^done/.test(f.cls) ? ' → cập nhật' : '') + '</td>' +
        '<td class="hp"></td><td class="cal"></td><td class="ev"></td><td class="st mut">' + (f.todo ? 'chờ' : 'bỏ qua') + '</td></tr>';
    }).join('');
  }).join('');
  $('#fdGo').disabled = !nT;
}
function fdCell(f, cls, html) { var tr = Array.from(document.querySelectorAll('#fdTable tbody tr')).find(function (t) { return t.dataset.p === f.path; }); if (tr) { var c = tr.querySelector('.' + cls); c.innerHTML = html; c.classList.remove('mut'); } }
function csvRow(a) { return a.map(function (x) { return '"' + String(x == null ? '' : x).replace(/"/g, '""') + '"'; }).join(','); }
var LOG_HEAD = ['Thời gian', 'File', 'Kết quả', 'Lý do / ghi chú', 'Cách', 'Ảnh phụ dùng', 'Hiệu chuẩn', 'So sánh HC', 'Số line', 'Line chết', 'Giữ chỉ thị %', 'Lệch còn lại max', 'Độ nhám', 'Điểm', 'Đánh giá', 'File xuất'];
async function appendLog(rows) {
  var old = ''; try { old = await (await (await FD.root.getFileHandle(LOG_FILE)).getFile()).text(); } catch (e) {}
  if (!old) old = '﻿' + csvRow(LOG_HEAD) + '\r\n';
  await writeFile(FD.root, LOG_FILE, new TextEncoder().encode(old + rows.map(csvRow).join('\r\n') + '\r\n'));
}
async function saveState() { FD.state.updated = new Date().toISOString(); FD.state.version = IRD.VERSION; await writeFile(FD.root, STATE_FILE, new TextEncoder().encode(JSON.stringify(FD.state, null, 1))); }
$('#fdGo').onclick = async function () {
  var cfg = fdCfg(), alg = $('#fdAlg').value, fmode = $('#fdFuse').value, calMode = $('#fdCalMode').value;
  LS.set('fdOpt', {rec: $('#fdRec').checked, upd: $('#fdUpd').checked, calMode: calMode, where: cfg.where}); EXP.suffix = cfg.suffix; EXP.orig = cfg.orig; LS.set('exp', EXP);
  $('#fdGo').disabled = true; var prevCal = S.cal, nOk = 0, nErr = 0, nAll = 0, t0 = Date.now();
  try {
    // hiệu chuẩn của thư mục (nếu có); không có thì chạy không hiệu chuẩn
    var calNote = 'không có thư mục hiệu chuẩn';
    await call({cmd: 'clearCalib'}); S.cal = null;
    if (FD.calEntries && calMode !== 'off') {
      try {
        var sig = FD.calEntries.map(function (x) { return x.path; }).join('|');
        var cached = LS.get('calFd', null);
        var sizes = []; for (var i = 0; i < FD.calEntries.length; i++) { var fl = await FD.calEntries[i].getFile(); sizes.push(fl.size + ':' + fl.lastModified); }
        sig += '#' + sizes.join(',');
        if (cached && cached.sig === sig) { await call({cmd: 'calib', cached: cached.cal}); S.cal = cached.cal; log('Dùng lại bản đồ hiệu chuẩn đã tính của thư mục ' + FD.calDir.name + '.'); }
        else { await loadCalibEntries(FD.calEntries, true, FD.calDir.name); if (S.cal) LS.set('calFd', {sig: sig, cal: S.cal}); }
        calNote = S.cal ? (S.cal.info && S.cal.info.mode === 'noxml' ? 'có (không XML)' : 'có: ' + S.cal.bundle) : 'lỗi';
      } catch (e) { calNote = 'lỗi đọc hiệu chuẩn: ' + e.message; log('Hiệu chuẩn: ' + e.message + '. Chạy không hiệu chuẩn.'); S.cal = null; await call({cmd: 'clearCalib'}); }
    } else if (calMode === 'off') calNote = 'tắt';
    var opt = {k: +$('#kSens').value, dilate: +$('#dil').value, policy: $('#policy').value, calMode: S.cal ? calMode : 'off', algo: alg};
    var groups = FD.groups.filter(function (g) { return g.some(function (f) { return f.todo; }); });
    for (var gi = 0; gi < groups.length; gi++) {
      var g = groups[gi], loaded = [];
      // nạp cả nhóm (ảnh đã làm cũng có thể làm ảnh phụ), tối đa 8 ảnh
      var members = g.filter(function (f) { return f.todo; }).concat(g.filter(function (f) { return !f.todo; })).slice(0, 8);
      for (var j = 0; j < members.length; j++) {
        var f = members[j];
        busy('Nhóm ' + (gi + 1) + '/' + groups.length + ': đọc ' + f.name, gi / groups.length);
        try {
          var file = await f.fh.getFile(), buf = await file.arrayBuffer(), T = IRD.readTiff(buf.slice(0)), id = S.nextId++;
          var r = await call({cmd: 'load', id: id, buf: buf, name: f.name}, [buf]);
          var im = {id: id, name: f.name, file: file, fh: f.fh, dir: f.dir, T: T, W: r.W, H: r.H, info: r.info, lines: [], f: f};
          await detect(im, opt); loaded.push(im);
          fdCell(f, 'cal', im.cmp ? ({better: 'có HC tốt hơn', same: 'như nhau', worse: 'không HC tốt hơn'}[im.cmp.verdict] + ' → ' + (im.calUsed === 'on' ? 'dùng' : 'không dùng')) + (im.warn.length ? ' <span class="badv" title="' + esc(im.warn.join(' ')) + '">⚠</span>' : '') : (S.cal ? 'không dùng' : 'không có'));
        } catch (e) {
          if (f.todo) { nErr++; nAll++; fdCell(f, 'st', '<span class="badv">Lỗi: ' + esc(e.message) + '</span>');
            FD.state.files[f.path] = {size: f.size, mtime: f.mtime, status: 'loi', reason: 'không đọc được: ' + e.message, time: new Date().toISOString()};
            await appendLog([[new Date().toLocaleString(), f.path, 'Lỗi', 'không đọc được ảnh: ' + e.message]]); await saveState(); }
        }
      }
      for (var k = 0; k < loaded.length; k++) {
        var X = loaded[k]; if (!X.f.todo) continue; nAll++;
        busy('Nhóm ' + (gi + 1) + '/' + groups.length + ': xử lý ' + X.name, (gi + (k + 1) / loaded.length) / groups.length);
        try {
          var res = await call({cmd: 'process', id: X.id, groupIds: loaded.map(function (q) { return q.id; }), alg: alg, fmode: fmode, evaluate: true});
          var used = res.helpers.filter(function (h) { return h.used; }), notUsed = res.helpers.filter(function (h) { return !h.used; });
          var rr = {img: X.id, key: res.kind === 'fuse' ? 'fuse-' + fmode : alg, kind: res.kind, mode: fmode, u16: new Uint16Array(res.u16), metrics: res.metrics, helperNames: used.map(function (h) { return h.name; })};
          var outs = await exportResult(rr, X, cfg, null, false);
          var m = res.metrics, stt = m.status || {};
          fdCell(X.f, 'hp', used.length ? used.map(function (h) { return esc(h.name) + ' (' + Math.round(h.cover * 100) + '%)'; }).join(', ') : '<span class="mut">không' + (notUsed.length ? ': ' + esc(notUsed.map(function (h) { return h.name + ' – ' + h.why; }).join('; ')) : '') + '</span>');
          fdCell(X.f, 'ev', badge(stt) + ' ' + fmt(m.score, 2));
          var saved = outs.filter(function (o) { return o.status === 'đã lưu'; }), existed = outs.filter(function (o) { return o.status !== 'đã lưu'; });
          fdCell(X.f, 'st', (saved.length ? '✓ ' : '') + esc(outs.map(function (o) { return o.name + (o.status !== 'đã lưu' ? ' (' + o.status + ')' : ''); }).join(', ')));
          FD.state.files[X.f.path] = {size: X.f.size, mtime: X.f.mtime, status: 'ok', outputs: outs.map(function (o) { return o.name; }), time: new Date().toISOString(),
            method: res.kind === 'fuse' ? 'ghep ' + fmode : alg, helpers: used.map(function (h) { return h.name; }), calib: X.calUsed === 'on' ? 'co' : 'khong', verdict: X.cmp ? X.cmp.verdict : null, score: m.score, level: stt.level, suffix: cfg.suffix};
          nOk++;
          await appendLog([[new Date().toLocaleString(), X.f.path, saved.length ? 'Đã xử lý' : 'Đã có file, không ghi', (stt.why || []).join('; ') + (notUsed.length ? (stt.why && stt.why.length ? '; ' : '') + 'không dùng: ' + notUsed.map(function (h) { return h.name + ' (' + h.why + ')'; }).join(', ') : '') + (X.warn.length ? '; ' + X.warn.join(' ') : ''),
            res.kind === 'fuse' ? 'Ghép ' + fmode : '1 ảnh: ' + alg, used.map(function (h) { return h.name + ' ' + Math.round(h.cover * 100) + '%'; }).join(', '), X.calUsed === 'on' ? 'có' : (S.cal ? 'không dùng' : calNote),
            X.cmp ? {better: 'có HC tốt hơn', same: 'như nhau', worse: 'không HC tốt hơn'}[X.cmp.verdict] + ' (sót ' + X.cmp.withLeft + '/' + X.cmp.noLeft + ')' : '',
            X.lines.length, X.lines.filter(function (l) { return l.kind === 'dead'; }).length, m.keepSpot != null ? Math.round(Math.min(m.keepSpot, m.keepCrack) * 100) : '', fmt(m.resMax), fmt(m.noiseRatio, 2), fmt(m.score, 2), stt.text || '', outs.map(function (o) { return o.name; }).join(' | ')]]);
        } catch (e) {
          nErr++; fdCell(X.f, 'st', '<span class="badv">Lỗi: ' + esc(e.message) + '</span>');
          FD.state.files[X.f.path] = {size: X.f.size, mtime: X.f.mtime, status: 'loi', reason: e.message, time: new Date().toISOString()};
          await appendLog([[new Date().toLocaleString(), X.f.path, 'Lỗi', e.message]]);
        }
        await saveState();
      }
      for (var z = 0; z < loaded.length; z++) await call({cmd: 'unload', id: loaded[z].id});
    }
  } catch (err) { alert('Lỗi: ' + err.message); }
  // trả lại hiệu chuẩn của chế độ tương tác
  S.cal = prevCal; if (prevCal) await call({cmd: 'calib', cached: prevCal}); else await call({cmd: 'clearCalib'});
  unbusy();
  var msg = 'Xử lý thư mục ' + FD.root.name + ': ' + nOk + ' ảnh xong, ' + nErr + ' lỗi, ' + Math.round((Date.now() - t0) / 1000) + ' s. Nhật ký: ' + LOG_FILE + ', trạng thái: ' + STATE_FILE + '.';
  log(msg); $('#fdSum').innerHTML += '<div class="note">' + esc(msg) + ' Lần sau mở lại thư mục này, app chỉ làm ảnh mới hoặc ảnh đã thay đổi.</div>';
};
