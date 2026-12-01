/* Chạy thử Image Remove Deadlines bằng Node (không cần trình duyệt), dùng chung lõi xử lý với ứng dụng.
   node ird_thu_nghiem.js <thư mục ra> <thư mục Detectors\SERIAL> <ảnh chính.tif> [ảnh phụ.tif ...]
   Ghi: ảnh _IRD (2 bản) của thuật toán Tự động, Hiệu chỉnh độ nhạy và Ghép-thay thế; bảng điểm CSV; bản đồ line CSV. */
const fs = require('fs'), path = require('path');
const IRD = require('./core1.js'); global.IRD = IRD; require('./core2.js'); require('./core3.js'); require('./core4.js'); require('./seed_18024A.js');
const [out, detDir, mainF, ...otherF] = process.argv.slice(2);
if (!otherF && !mainF) { console.log('Cách dùng: node ird_thu_nghiem.js <ra> <Detectors\\SERIAL> <chinh.tif> [phu.tif ...]'); process.exit(1); }
fs.mkdirSync(out, {recursive: true});
const log = (...a) => { console.log(...a); fs.appendFileSync(path.join(out, 'nhat_ky.txt'), a.join(' ') + '\n'); };
fs.writeFileSync(path.join(out, 'nhat_ky.txt'), 'Image Remove Deadlines v' + IRD.VERSION + ' - chạy thử ' + new Date().toString() + '\n');
// hiệu chuẩn
let cal = null;
if (detDir && fs.existsSync(detDir)) {
  const xf = fs.readdirSync(detDir).find(n => /\.xml$/i.test(n) && /CorrectionBundles/.test(fs.readFileSync(path.join(detDir, n), 'utf8')));
  const dx = IRD.parseDetectorXml(fs.readFileSync(path.join(detDir, xf), 'utf8'));
  const b = dx.bundles.find(q => q.name === dx.current);
  const p1 = b.pixmaps.find(p => p.i === 1), p2 = b.pixmaps.find(p => p.i === 2);
  cal = IRD.calibDefects(IRD.readTiff(fs.readFileSync(path.join(detDir, b.name, p1.file))), p2 ? IRD.readTiff(fs.readFileSync(path.join(detDir, b.name, p2.file))) : null);
  cal.roi = dx.roi; cal.bundle = b.name;
  log('Hiệu chuẩn:', b.name, '-', cal.lines.map(l => l.ddir + ' ' + l.a + (l.b > l.a ? '-' + l.b : '') + ' (' + l.from + (l.gainDev ? ', gain ' + (l.gainDev * 100).toFixed(0) + '%' : '') + ')').join('; '));
}
function prep(file) {
  const T = IRD.readTiff(fs.readFileSync(file)), f = IRD.workView(T), det = IRD.detectLines(T, {f});
  const fit = cal ? IRD.fitCalib(cal, cal.roi, det.lines, T) : null;
  const lines = IRD.mergeLines(det.lines, fit ? fit.lines : [], det.prof, 'confirm', 2, {f, W: T.W, H: T.H});
  IRD.classifyLines(T, lines, f);
  return {file, name: path.basename(file), T, f, lines, fit};
}
const A = prep(mainF), others = otherF.map(prep), W = A.T.W, H = A.T.H;
const csvL = ['Anh,#,Huong,Tu,Den,Rong px,Nguon,Loai,Lech %,Con tin hieu %,Cot/hang detector'];
[A, ...others].forEach(X => {
  log(X.name + ': ' + X.lines.length + ' line' + (X.fit ? ', khớp hiệu chuẩn góc ' + X.fit.rot + '°' : ''));
  X.lines.forEach(l => csvL.push([X.name, l.id, l.dir === 'h' ? 'ngang' : 'doc', l.a, l.b, l.b - l.a + 1, l.src, l.kind, l.strength === l.strength && l.strength != null ? (l.strength * 100).toFixed(1) : '', l.live != null ? (l.live * 100).toFixed(0) : '', l.det || ''].join(',')));
});
fs.writeFileSync(path.join(out, 'ban_do_line.csv'), '﻿' + csvL.join('\r\n'));
const csv = ['Ket qua,Thoi gian s,Giu cham %,Giu nut %,Sai so chet,Sai so nhay,Do nham,Lech con lai TB,Lech con lai max,Diem,Du lieu that %'];
const mA = IRD.linesToMask(A.lines, W, H), sig = IRD.pixNoise(A.f, W, H, mA), keepOut = {auto: 1, gain: 1};
function save(g, code, desc) {
  const u = IRD.toU16(g, A.T), stem = A.name.replace(/\.tiff?$/i, '') + '_IRD-' + code;
  fs.writeFileSync(path.join(out, stem + '.tif'), IRD.writeNovoTiff(A.T, u, IRD.derivedXml(A.T.xml, desc)));
  fs.writeFileSync(path.join(out, stem + '_thegoc.tif'), IRD.writeRawCopy(A.T, u));
  fs.writeFileSync(path.join(out, '_' + code + '.u16'), Buffer.from(u.buffer));
}
const desc = id => 'Image Remove Deadlines v' + IRD.VERSION + '; ' + id + '; ' + A.lines.length + ' line: ' + A.lines.map(l => (l.dir === 'h' ? 'H' : 'V') + l.a + '-' + l.b).join(' ') + '; anh goc ' + A.name;
for (const al of IRD.ALGOS) {
  const e = IRD.evaluate(al.id, A.f, W, H, A.lines, {sigPix: sig});
  csv.push([al.name, (e.ms / 1000).toFixed(2), (e.keepSpot * 100).toFixed(0), (e.keepCrack * 100).toFixed(0), e.testDead.toFixed(2), e.testGain.toFixed(2), e.noiseRatio.toFixed(2), e.residual.mean.toFixed(1), e.residual.max.toFixed(1), e.score.toFixed(2), ''].join(','));
  log(al.name.padEnd(26), 'giữ chỉ thị', (e.keepSpot * 100).toFixed(0) + '/' + (e.keepCrack * 100).toFixed(0) + '%', 'điểm', e.score.toFixed(2));
  if (keepOut[al.id]) save(e.g, al.id, desc('thuat toan ' + al.id)); else fs.writeFileSync(path.join(out, '_' + al.id + '.u16'), Buffer.from(IRD.toU16(e.g, A.T).buffer));
}
if (others.length) {
  const os = others.map(B => { const mB = IRD.linesToMask(B.lines, W, H); return {f: B.f, m: mB, P: IRD.register(A.f, B.f, W, H, mA, mB, t => log('  ' + t)), name: B.name}; });
  os.forEach(o => log('Căn khớp ' + o.name + ': dx ' + o.P.dx.toFixed(2) + ' dy ' + o.P.dy.toFixed(2) + ' px, xoay ' + (o.P.th * 180 / Math.PI).toFixed(3) + '°, chồng lấp ' + (o.P.overlap * 100).toFixed(0) + '%'));
  for (const mode of ['replace', 'average']) {
    const F = IRD.fuse(A.f, W, H, A.lines, os, mode, 'auto', t => log('  ' + t));
    const r = IRD.residual(F.g, W, H, A.lines, mA), st = IRD.fuseSelfTest(A.f, W, H, A.lines, os, mode, sig), nr = IRD.noiseRatio(F.g, W, H, A.lines);
    const kp = 0.5 * (Math.min(1, Math.max(0, st.keepSpot)) + Math.min(1, Math.max(0, st.keepCrack)));
    const score = st.err + 0.6 * Math.abs(Math.log2(nr)) + 0.15 * Math.max(0, Math.min(r.max, 60) - 3) + 1.5 * (1 - kp);
    csv.push(['Ghep ' + mode, (F.ms / 1000).toFixed(2), (st.keepSpot * 100).toFixed(0), (st.keepCrack * 100).toFixed(0), st.err.toFixed(2), '', nr.toFixed(2), r.mean.toFixed(1), r.max.toFixed(1), score.toFixed(2), (100 * F.nFromB / F.nBad).toFixed(1)].join(','));
    log('Ghép ' + mode, 'giữ chỉ thị', (st.keepSpot * 100).toFixed(0) + '/' + (st.keepCrack * 100).toFixed(0) + '%', 'điểm', score.toFixed(2));
    if (mode === 'replace') { save(F.g, 'ghep-replace', desc('ghep replace voi ' + os.map(o => o.name).join(', '))); fs.writeFileSync(path.join(out, '_srcmap.u8'), Buffer.from(F.src.buffer)); }
  }
}
fs.writeFileSync(path.join(out, 'bang_diem.csv'), '﻿' + csv.join('\r\n'));
log('Xong.');
