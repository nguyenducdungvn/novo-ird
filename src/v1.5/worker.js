/* Image Remove Deadlines - Worker v1.2: giữ ảnh và chạy xử lý nặng ngoài luồng giao diện */
var ST = {imgs: {}, cal: null, reg: {}, learn: {}};
function sceneOf(name) { return String(name).replace(/\.tiff?$/i, '').split(/[ _]/)[0].replace(/-\d$/, ''); }
function serialOf(I) { return (I.T.info && I.T.info.serial) || '?'; }
function learnOf(I) { var s = serialOf(I); if (!ST.learn[s]) ST.learn[s] = {serial: s, items: []}; return ST.learn[s]; }
function curSet(I, sig) { IRD._cur = {n: I.T.W * I.T.H, pipe: I.pipe || null, sigPix: sig}; }
function pipeSum(p, px) {
  if (!p || !p.ok) return {ok: false};
  return {ok: true, dir: p.dir, angle: p.angleDeg, walls: p.walls.map(function (w) { return {side: w.side, outer: w.outer, inner: w.inner, t: w.t, tModel: w.model ? w.model.t : null, rms: w.model ? w.model.rms : null}; }),
    fluid: p.fluid ? {y: p.fluid.y, frac: p.fluid.frac} : null};
}
function wallMetrics(id, I, lines, sig) {
  if (!I.pipe || !I.pipe.ok) return null;
  var z = IRD.structZone(I.pipe), rel = lines.some(function (l) { if (l.on === false || l.dir !== I.pipe.dir) return false; for (var y = l.a; y <= l.b; y++) if (z[y]) return true; return false; });
  try { var t = IRD.wallSelfTest(id, I.f, I.T.W, I.T.H, lines, I.pipe, {sigPix: sig}); return t && t.n ? {keepWall: t.keepWall, keepWallMean: t.keepWallMean, dThick: t.dThickMax, nWall: t.n, wallRel: rel} : null; } catch (e) { return null; }
}
function post(m, tr) { self.postMessage(m, tr || []); }
function prog(id, text, p) { post({type: 'progress', id: id, text: text, p: p}); }
function stripLines(lines) { return (lines || []).map(function (l) { var o = {}; for (var k in l) if (typeof l[k] !== 'object') o[k] = l[k]; return o; }); }
function metricsOf(e) {
  return {ms: e.ms, resMean: e.residual.mean, resMax: e.residual.max, noiseRatio: e.noiseRatio, testDead: e.testDead, testGain: e.testGain,
    keepSpot: e.keepSpot, keepCrack: e.keepCrack, score: e.score, nTest: e.nTest, sigPix: e.sigPix};
}
function nearIdentity(P) { return P && P.rot90 === 0 && Math.abs(P.dx) < 10 && Math.abs(P.dy) < 10 && Math.abs(IRD.thRes(P.th)) < 0.5 * Math.PI / 180; }
function hdrPartner(X, c) { return c.P && IRD.regOk(c.P) && nearIdentity(c.P) && IRD.isHdrPair(X.T, ST.imgs[c.id].T); }
function mixScore(m) { var kp = 0.5 * (Math.max(0, Math.min(1, m.keepSpot || 0)) + Math.max(0, Math.min(1, m.keepCrack || 0)));
  return (m.testDead || 0) + 0.6 * Math.abs(Math.log2(m.noiseRatio || 1)) + 0.15 * Math.max(0, Math.min(m.resMax || 0, 60) - 3) + 1.5 * (1 - kp); }
/* ghép lai: mỗi line chọn ghép hoặc sửa 1 ảnh; chỉ số gộp từ hai kết quả */
function hybridOf(X, gF, gS, mF, mS) {
  var W = X.T.W, H = X.T.H, mk = maskOf(X), hb = IRD.hybridLines(gF, gS, W, H, X.lines, mk), nF = hb.picks.filter(function (q) { return q.use === 'ghep'; }).length, fr = hb.picks.length ? nF / hb.picks.length : 0;
  var res = IRD.residual(hb.g, W, H, X.lines, mk), eS = mS.testGain != null ? 0.5 * ((mS.testDead || 0) + (mS.testGain || 0)) : (mS.testDead || 0);
  var met = {ms: (mF.ms || 0) + (mS.ms || 0), resMean: res.mean, resMax: res.max, noiseRatio: IRD.noiseRatio(hb.g, W, H, X.lines), testDead: fr * (mF.testDead || 0) + (1 - fr) * eS,
    keepSpot: Math.min(mF.keepSpot == null ? 1 : mF.keepSpot, mS.keepSpot == null ? 1 : mS.keepSpot), keepCrack: Math.min(mF.keepCrack == null ? 1 : mF.keepCrack, mS.keepCrack == null ? 1 : mS.keepCrack),
    fromB: mF.fromB, linesFused: nF, linesSingle: hb.picks.length - nF, picks: hb.picks};
  ['keepWall', 'keepWallMean', 'dThick', 'nWall', 'wallRel'].forEach(function (k) { if (mS[k] != null) met[k] = mS[k]; });
  met.score = mixScore(met); met.status = IRD.resultStatus(met); return {g: hb.g, met: met};
}
/* HDR: trộn ảnh chính với các ảnh khác (đã căn khớp) theo mức phơi sáng, rồi sửa line chỗ chưa được lấp */
function hdrOf(X, parts, alg, evalOn, logs) {
  var W = X.T.W, H = X.T.H, items = [{f: X.f, m: maskOf(X), exp: IRD.expOf(X.T), name: X.name}].concat(parts.map(function (c) { return {f: c.f, m: c.m, P: nearIdentity(c.P) ? null : c.P, exp: IRD.expOf(ST.imgs[c.id].T), name: c.name}; }));
  var M = IRD.hdrMerge(items, W, H, function (t) { logs.push(t); });
  var pSave = X.pipe, fSave = X.f; X.f = M.f; X.pipe = IRD.pipeFind(M.f, W, H, X.lines);
  var sig = IRD.pixNoise(M.f, W, H, maskOf(X)); curSet(X, sig);
  var r, met;
  try {
    if (evalOn) { var e = IRD.evaluate(alg, M.f, W, H, X.lines, {sigPix: sig, maxTest: 8}); r = e.g; met = addWall(metricsOf(e), wallMetrics(alg, X, X.lines, sig)); }
    else { r = IRD.runAlgo(alg, M.f, W, H, X.lines).g; met = {}; }
  } finally { X.f = fSave; }
  for (var i = 0; i < r.length; i++) if (M.filled[i]) r[i] = M.f[i];
  if (evalOn) { var rs = IRD.residual(r, W, H, X.lines, maskOf(X)); met.resMean = rs.mean; met.resMax = rs.max; met.score = mixScore(met); }
  met.status = IRD.resultStatus(met); met.hdr = M.info; X.hdrPipe = X.pipe; X.pipe = pSave;
  return {g: r, met: met};
}
function addWall(met, wm) { if (wm) { met.keepWall = wm.keepWall; met.keepWallMean = wm.keepWallMean; met.dThick = wm.dThick; met.nWall = wm.nWall; met.wallRel = wm.wallRel; } return met; }
function maskOf(I) { if (!I._m || I._mL !== I.lines) { I._m = IRD.linesToMask(I.lines, I.T.W, I.T.H); I._mL = I.lines; } return I._m; }
function getReg(aId, bId, logs) {
  var k = aId + '>' + bId, ki = bId + '>' + aId;
  if (ST.reg[k]) return ST.reg[k];
  if (ST.reg[ki]) return (ST.reg[k] = IRD.invertP(ST.reg[ki]));
  var A = ST.imgs[aId], B = ST.imgs[bId];
  if (A.T.W !== B.T.W || A.T.H !== B.T.H) return null;
  ST.reg[k] = IRD.register(A.f, B.f, A.T.W, A.T.H, maskOf(A), maskOf(B), function (t) { if (logs) logs.push(t); });
  return ST.reg[k];
}
function scoreFuse(A, others, mode, F, sig) {
  var W = A.T.W, H = A.T.H, mA = maskOf(A), res = IRD.residual(F.g, W, H, A.lines, mA), st = IRD.fuseSelfTest(A.f, W, H, A.lines, others, mode, sig);
  var met = {ms: F.ms, fromB: F.nFromB / Math.max(1, F.nBad), fallback: F.nFb / Math.max(1, F.nBad), nBad: F.nBad,
    resMean: res.mean, resMax: res.max, noiseRatio: IRD.noiseRatio(F.g, W, H, A.lines), testDead: st.err, keepSpot: st.keepSpot, keepCrack: st.keepCrack, nTest: st.n};
  var kp = 0.5 * (Math.max(0, Math.min(1, st.keepSpot || 0)) + Math.max(0, Math.min(1, st.keepCrack || 0)));
  met.score = (st.err || 0) + 0.6 * Math.abs(Math.log2(met.noiseRatio || 1)) + 0.15 * Math.max(0, Math.min(res.max || 0, 60) - 3) + 1.5 * (1 - kp);
  return met;
}
/* Dò line: có / không hiệu chuẩn; chế độ auto so sánh hai cách rồi chọn */
function detectImg(I, o) {
  var W = I.T.W, H = I.T.H, ctx = {f: I.f, W: W, H: H, kConfirm: o.kConfirm || 4}, dil = o.dilate == null ? 2 : o.dilate;
  var det = IRD.detectLines(I.T, {f: I.f, k: o.k || 6});
  var conf = IRD.mergeLines(det.lines, [], det.prof, 'none', 0, ctx);
  var without = IRD.mergeLines(det.lines, [], det.prof, 'none', dil, ctx); IRD.classifyLines(I.T, without, I.f);
  var out = {fit: null, cmp: null, used: 'off', warn: []};
  var cal = ST.cal, mode = o.calMode || 'auto';
  if (cal && mode !== 'off') {
    var fit = IRD.fitCalib(cal, cal.roi, conf, I.T);
    var withL = IRD.mergeLines(det.lines, fit.lines, det.prof, o.policy || 'confirm', dil, ctx); IRD.classifyLines(I.T, withL, I.f);
    out.fit = {rot: fit.rot, score: fit.score, hit: fit.hit, tot: fit.tot, roi: fit.roi, roiGuessed: fit.roiGuessed};
    if (I.T.info && I.T.info.serial && cal.serial && I.T.info.serial !== cal.serial) out.warn.push('Ảnh chụp bằng detector ' + I.T.info.serial + ' nhưng hiệu chuẩn là của ' + cal.serial + '.');
    if (I.T.info && I.T.info.calib && cal.date && cal.date.slice(0, 10) > I.T.info.calib.slice(0, 10)) out.warn.push('Bộ hiệu chuẩn (' + cal.date.slice(0, 10) + ') mới hơn lần hiệu chuẩn lúc chụp ảnh (' + I.T.info.calib.slice(0, 10) + '): vị trí line có thể đã khác.');
    var cmp = IRD.calibCompare(I.f, W, H, withL, without, fit.lines, o.algo || 'auto');
    out.cmp = {verdict: cmp.verdict, withLeft: cmp.withCal.left, noLeft: cmp.noCal.left, withExtra: cmp.withCal.extra, noExtra: cmp.noCal.extra, visible: cmp.visible, calTrust: cmp.calTrust, calSeen: cmp.calSeen, calIn: cmp.calIn,
      withLeftList: cmp.withCal.leftList.map(function (l) { return (l.dir === 'h' ? 'hàng ' : 'cột ') + l.a + '–' + l.b; }), noLeftList: cmp.noCal.leftList.map(function (l) { return (l.dir === 'h' ? 'hàng ' : 'cột ') + l.a + '–' + l.b; })};
    if (cmp.verdict !== 'better' && (cmp.calTrust < 0.5 || fit.score < 0.3)) out.warn.push('Hiệu chuẩn không giúp ích và khớp kém với ảnh (' + cmp.calSeen + '/' + cmp.calIn + ' line hiệu chuẩn thấy được trên ảnh). Kiểm tra lại thư mục hiệu chuẩn: đúng detector, đúng bộ hiệu chuẩn đang dùng lúc chụp.');
    var useCal = mode === 'on' || (mode === 'auto' && cmp.verdict !== 'worse');
    I.lines = useCal ? withL : without; out.used = useCal ? 'on' : 'off'; I.calLines = fit.lines;
  } else I.lines = without;
  // v1.2: dò ống, phân xử line / cấu trúc vật, học bản đồ line, gợi ý ảnh 2
  var learn = learnOf(I), scene = o.scene || sceneOf(I.name);
  var p0 = IRD.pipeFind(I.f, W, H, I.lines);
  if (o.guard !== false) out.guard = IRD.guardLines(I.f, W, H, I.lines, {learn: learn, scene: scene, pipe: p0});
  I.pipe = IRD.pipeFind(I.f, W, H, I.lines);
  if (o.learn !== false) IRD.learnAdd(learn, I.lines.filter(function (l) { return l.guard !== 'struct'; }), scene);
  out.pipe = pipeSum(I.pipe); out.learn = learn;
  out.shot = IRD.suggestShot2(I.lines, I.pipe, W, H, {pitch: o.pitch || 0.139});
  if (I.pipe && I.pipe.ok) out.onWall = I.lines.filter(function (l) { if (l.dir !== I.pipe.dir || l.on === false) return false; var z = IRD.structZone(I.pipe); for (var y = l.a; y <= l.b; y++) if (z[y]) return true; return false; }).map(function (l) { return l.id; });
  I.detOut = out;
  return out;
}
self.onmessage = function (ev) {
  var m = ev.data, rid = m.rid;
  try {
    if (m.cmd === 'load') {
      var T = IRD.readTiff(m.buf), f = IRD.workView(T);
      ST.imgs[m.id] = {T: T, f: f, name: m.name, lines: []};
      post({type: 'done', rid: rid, W: T.W, H: T.H, info: T.info});
    } else if (m.cmd === 'unload') {
      delete ST.imgs[m.id];
      Object.keys(ST.reg).forEach(function (k) { var p = k.split('>'); if (+p[0] === m.id || +p[1] === m.id) delete ST.reg[k]; });
      post({type: 'done', rid: rid});
    } else if (m.cmd === 'calib') {
      if (m.cached) { ST.cal = m.cached; post({type: 'done', rid: rid, cal: m.cached}); return; }
      prog(rid, 'Dò cột / hàng lỗi trên ảnh hiệu chuẩn…', 0.4);
      var cal;
      if (m.dark) { var D = IRD.readTiff(m.dark), L = m.light ? IRD.readTiff(m.light) : null; cal = IRD.calibDefects(D, L); }
      else cal = IRD.calibFromPixmaps(m.pix.map(function (b) { return IRD.readTiff(b); }));
      cal.roi = m.roi || null; cal.bundle = m.bundle || '(không có XML)'; cal.serial = m.serial || null; cal.date = m.date || null; cal.files = m.files || [];
      ST.cal = cal; ST.reg = {}; post({type: 'done', rid: rid, cal: cal});
    } else if (m.cmd === 'clearCalib') {
      ST.cal = null; post({type: 'done', rid: rid});
    } else if (m.cmd === 'detect') {
      var I = ST.imgs[m.id];
      prog(rid, 'Dò line lỗi trên ' + I.name + (ST.cal && m.opt.calMode !== 'off' ? ' (so sánh có / không hiệu chuẩn)' : '') + '…', 0.3);
      var r = detectImg(I, m.opt || {});
      Object.keys(ST.reg).forEach(function (k) { var p = k.split('>'); if (+p[0] === m.id || +p[1] === m.id) delete ST.reg[k]; });
      var calSkipped = (I.calLines || []).filter(function (c) { return r.used === 'on' && !I.lines.some(function (l) { return l.dir === c.dir && c.a <= l.b && c.b >= l.a; }); });
      post({type: 'done', rid: rid, lines: stripLines(I.lines), fit: r.fit, cmp: r.cmp, used: r.used, warn: r.warn, calSkipped: stripLines(calSkipped), pipe: r.pipe, learn: r.learn, shot: r.shot, onWall: r.onWall || []});
    } else if (m.cmd === 'setLearn') {
      ST.learn[m.serial] = m.learn && m.learn.items ? m.learn : {serial: m.serial, items: []}; post({type: 'done', rid: rid});
    } else if (m.cmd === 'setLines') {
      var I2 = ST.imgs[m.id]; I2.lines = m.lines; try { I2.pipe = IRD.pipeFind(I2.f, I2.T.W, I2.T.H, I2.lines); } catch (e) {}
      Object.keys(ST.reg).forEach(function (k) { var p = k.split('>'); if (+p[0] === m.id || +p[1] === m.id) delete ST.reg[k]; });
      post({type: 'done', rid: rid});
    } else if (m.cmd === 'run') {
      var I3 = ST.imgs[m.id], W = I3.T.W, H = I3.T.H;
      var sig = IRD.pixNoise(I3.f, W, H, maskOf(I3)); curSet(I3, sig);
      m.algos.forEach(function (id, i) {
        prog(rid, 'Chạy ' + IRD.ALGOS.find(function (a) { return a.id === id; }).name + (m.evaluate ? ' + chấm điểm' : '') + ' (' + (i + 1) + '/' + m.algos.length + ')…', i / m.algos.length);
        var r2, met;
        if (m.evaluate) { r2 = IRD.evaluate(id, I3.f, W, H, I3.lines, {sigPix: sig, maxTest: m.maxTest || 10}); met = addWall(metricsOf(r2), wallMetrics(id, I3, I3.lines, sig)); }
        else { r2 = IRD.runAlgo(id, I3.f, W, H, I3.lines); met = {ms: r2.ms}; }
        met.status = IRD.resultStatus(met);
        var u = IRD.toU16(r2.g, I3.T);
        post({type: 'result', rid: rid, id: m.id, key: id, kind: 'single', u16: u, metrics: met}, [u.buffer]);
      });
      post({type: 'done', rid: rid});
    } else if (m.cmd === 'fuse') {
      var A = ST.imgs[m.mainId], Wf = A.T.W, Hf = A.T.H, others = [], regs = [], logs = [];
      m.otherIds.forEach(function (oid, i) {
        var B = ST.imgs[oid];
        if (B.T.W !== Wf || B.T.H !== Hf) throw new Error('Ảnh ' + B.name + ' khác kích thước ảnh chính');
        prog(rid, 'Căn khớp ' + B.name + ' với ảnh chính…', 0.1 + 0.3 * i / m.otherIds.length);
        var P = getReg(m.mainId, oid, logs);
        others.push({f: B.f, m: maskOf(B), P: P}); regs.push({id: oid, name: B.name, P: P, ok: IRD.regOk(P)});
      });
      post({type: 'reg', rid: rid, regs: regs, logs: logs});
      var sig2 = IRD.pixNoise(A.f, Wf, Hf, maskOf(A)); curSet(A, sig2);
      var singleCache = null;
      m.modes.forEach(function (mode, i) {
        prog(rid, 'Ghép (' + mode + ') + chấm điểm…', 0.4 + 0.6 * i / m.modes.length);
        if (mode === 'hdr' || mode === 'hybrid') {
          var lgx = [], RR;
          if (mode === 'hdr') RR = hdrOf(A, m.otherIds.map(function (oid, k) { return {id: oid, name: ST.imgs[oid].name, f: ST.imgs[oid].f, m: maskOf(ST.imgs[oid]), P: others[k].P}; }), m.fallback || 'auto', m.evaluate, lgx);
          else {
            var Fh = IRD.fuse(A.f, Wf, Hf, A.lines, others, 'replace', m.fallback || 'auto', function (t) { lgx.push(t); });
            var mFh = m.evaluate ? scoreFuse(A, others, 'replace', Fh, sig2) : {}; mFh.ms = Fh.ms; mFh.fromB = Fh.nFromB / Math.max(1, Fh.nBad);
            if (!singleCache) { var eS = IRD.evaluate(m.fallback || 'auto', A.f, Wf, Hf, A.lines, {sigPix: sig2, maxTest: 8}); singleCache = {g: eS.g, met: addWall(metricsOf(eS), wallMetrics(m.fallback || 'auto', A, A.lines, sig2))}; }
            RR = hybridOf(A, Fh.g, singleCache.g, mFh, singleCache.met);
            lgx.push('Ghép lai: ' + RR.met.picks.map(function (q) { return '#' + q.id + ' ' + q.use + ' (' + (q.rf === Infinity ? '–' : q.rf.toFixed(1)) + '/' + (q.rs === Infinity ? '–' : q.rs.toFixed(1)) + 'σ)'; }).join(', '));
          }
          var uX = IRD.toU16(RR.g, A.T), srcX = new Uint8Array(Wf * Hf);
          post({type: 'result', rid: rid, id: m.mainId, key: 'fuse-' + mode, kind: 'fuse', mode: mode, u16: uX, src: srcX, metrics: RR.met, logs: lgx, others: m.otherIds}, [uX.buffer, srcX.buffer]);
          return;
        }
        var lg = [], F = IRD.fuse(A.f, Wf, Hf, A.lines, others, mode, m.fallback || 'auto', function (t) { lg.push(t); });
        var met = m.evaluate ? scoreFuse(A, others, mode, F, sig2) : {ms: F.ms, fromB: F.nFromB / Math.max(1, F.nBad), fallback: F.nFb / Math.max(1, F.nBad)};
        met.status = IRD.resultStatus(met);
        var u = IRD.toU16(F.g, A.T), srcMap = F.src;
        post({type: 'result', rid: rid, id: m.mainId, key: 'fuse-' + mode, kind: 'fuse', mode: mode, u16: u, src: srcMap, metrics: met, logs: lg, others: m.otherIds}, [u.buffer, srcMap.buffer]);
      });
      post({type: 'done', rid: rid});
    } else if (m.cmd === 'process') {
      /* Xử lý tự động một ảnh: tự chọn ảnh phụ trong nhóm, ghép hoặc sửa 1 ảnh, chấm điểm */
      var X = ST.imgs[m.id], Wp = X.T.W, Hp = X.T.H, lg2 = [], cands = [];
      (m.groupIds || []).forEach(function (gid, i) {
        if (gid === m.id || !ST.imgs[gid]) return;
        prog(rid, X.name + ': căn khớp với ' + ST.imgs[gid].name + '…', 0.1 + 0.4 * i / m.groupIds.length);
        var G = ST.imgs[gid], P2 = getReg(m.id, gid, lg2);
        cands.push({id: gid, name: G.name, f: G.f, m: maskOf(G), P: P2, W: G.T.W, H: G.T.H, serial: G.T.info && G.T.info.serial});
      });
      // v1.2.1: cùng vị trí, khác thời gian chụp -> HDR
      // v1.2.2: HDR làm thành file nhóm riêng (_HDR-IRD); file _IRD từng ảnh chỉ trộn HDR khi chọn "ưu tiên HDR"
      var hdrP = m.prefer === 'hdr' ? cands.filter(function (c) { return hdrPartner(X, c); }) : [];
      if (hdrP.length) {
        var sigH = IRD.pixNoise(X.f, Wp, Hp, maskOf(X)); curSet(X, sigH);
        prog(rid, X.name + ': trộn HDR với ' + hdrP.map(function (c) { return c.name; }).join(', ') + '…', 0.5);
        var parts = cands.filter(function (c) { return IRD.regOk(c.P); }).slice(0, 4), HR = hdrOf(X, parts, m.alg || 'auto', m.evaluate, lg2);
        var uH = IRD.toU16(HR.g, X.T);
        post({type: 'done', rid: rid, u16: uH.buffer, kind: 'hdr', metrics: HR.met, alt: null, logs: lg2,
          helpers: cands.map(function (c) { var u = parts.indexOf(c) >= 0; return {id: c.id, name: c.name, used: u, why: u ? '' : 'không khớp hình', cover: 0, hdr: hdrP.indexOf(c) >= 0}; }),
          regs: parts.map(function (c) { return {name: c.name, dx: c.P.dx, dy: c.P.dy, th: c.P.th, ncc: c.P.nccCoarse, edge: c.P.edgeRms}; })}, [uH.buffer]);
        return;
      }
      var ch = IRD.chooseHelpers({W: Wp, H: Hp, f: X.f, m: maskOf(X), serial: X.T.info && X.T.info.serial}, cands, {maxN: m.maxHelpers || 3});
      var res, met2, sig3 = IRD.pixNoise(X.f, Wp, Hp, maskOf(X)), kind, prefer = m.prefer || 'auto', alt = null; curSet(X, sig3);
      var fuseR = null, singleR = null;
      if (ch.chosen.length && prefer !== 'single') {
        prog(rid, X.name + ': ghép với ' + ch.chosen.map(function (c) { return c.name; }).join(', ') + '…', 0.5);
        var oth = ch.chosen.map(function (c) { return {f: c.f, m: c.m, P: c.P}; });
        var F2 = IRD.fuse(X.f, Wp, Hp, X.lines, oth, m.fmode || 'replace', m.alg || 'auto', function (t) { lg2.push(t); });
        var mf = m.evaluate ? scoreFuse(X, oth, m.fmode || 'replace', F2, sig3) : {fromB: F2.nFromB / Math.max(1, F2.nBad)};
        mf.status = IRD.resultStatus(mf); fuseR = {g: F2.g, met: mf};
      }
      if (!fuseR || (prefer === 'auto' && m.evaluate)) {
        prog(rid, X.name + ': sửa 1 ảnh…', 0.75);
        var ms;
        if (m.evaluate) { var e2 = IRD.evaluate(m.alg || 'auto', X.f, Wp, Hp, X.lines, {sigPix: sig3, maxTest: 8}); ms = addWall(metricsOf(e2), wallMetrics(m.alg || 'auto', X, X.lines, sig3)); singleR = {g: e2.g, met: ms}; }
        else singleR = {g: IRD.runAlgo(m.alg || 'auto', X.f, Wp, Hp, X.lines).g, met: {}};
        singleR.met.status = IRD.resultStatus(singleR.met);
      }
      // chọn: theo mức đánh giá trước, rồi theo điểm
      var LV = {dat: 0, than_trong: 1, chi_xem: 2, na: 3};
      function better(a, b) { var la = LV[a.met.status.level], lb = LV[b.met.status.level]; return la !== lb ? la < lb : (a.met.score || 99) <= (b.met.score || 99); }
      var hybR = fuseR && singleR && m.evaluate ? hybridOf(X, fuseR.g, singleR.g, fuseR.met, singleR.met) : null;
      var pick = fuseR && singleR ? (better(fuseR, singleR) ? 'fuse' : 'single') : fuseR ? 'fuse' : 'single';
      // ghép lai dùng dữ liệu thật ở các line ảnh phụ phủ được: chọn khi mức đánh giá không kém hơn (điểm tổng hợp chỉ để so cùng mức)
      if (hybR && (better(hybR, pick === 'fuse' ? fuseR : singleR) || LV[hybR.met.status.level] <= LV[(pick === 'fuse' ? fuseR : singleR).met.status.level])) pick = 'hybrid';
      if (fuseR && singleR) alt = {fuseScore: fuseR.met.score, fuseLevel: fuseR.met.status.text, singleScore: singleR.met.score, singleLevel: singleR.met.status.text,
        hybridScore: hybR ? hybR.met.score : null, hybridLevel: hybR ? hybR.met.status.text : null, hybridLines: hybR ? hybR.met.linesFused + '/' + (hybR.met.linesFused + hybR.met.linesSingle) : null, pick: pick};
      if (pick === 'hybrid') { res = hybR.g; met2 = hybR.met; kind = 'fuse'; }
      else if (pick === 'fuse') { res = fuseR.g; met2 = fuseR.met; kind = 'fuse'; } else { res = singleR.g; met2 = singleR.met; kind = 'single'; }
      var u3 = IRD.toU16(res, X.T);
      post({type: 'done', rid: rid, u16: u3.buffer, kind: kind, mode: pick === 'hybrid' ? 'hybrid' : null, metrics: met2, alt: alt, helpers: ch.report.map(function (h) { return {id: h.id, name: h.name, used: h.used, why: h.why || '', cover: h.cover}; }), logs: lg2,
        regs: ch.chosen.map(function (c) { return {name: c.name, dx: c.P.dx, dy: c.P.dy, th: c.P.th, ncc: c.P.nccCoarse, edge: c.P.edgeRms}; })}, [u3.buffer]);
    } else if (m.cmd === 'groupProducts') {
      var prs = groupProducts(m, rid); post({type: 'done', rid: rid, products: prs}, prs.map(function (q) { return q.u16; }));
    } else if (m.cmd === 'report') {
      post({type: 'done', rid: rid, rep: reportData(ST.imgs[m.id], new Uint16Array(m.u16), m.opt || {})});
    } else if (m.cmd === 'export') {
      var I4 = ST.imgs[m.id], u4 = new Uint16Array(m.u16), outF = [];
      if (m.variants.indexOf('derived') >= 0) outF.push({v: 'derived', bytes: IRD.writeNovoTiff(I4.T, u4, IRD.derivedXml(I4.T.xml, m.desc))});
      if (m.variants.indexOf('orig') >= 0) outF.push({v: 'orig', bytes: IRD.writeRawCopy(I4.T, u4)});
      post({type: 'done', rid: rid, files: outF}, outF.map(function (x) { return x.bytes.buffer; }));
    }
  } catch (err) {
    post({type: 'error', rid: rid, msg: String(err && err.message || err), stack: String(err && err.stack || '')});
  }
};

/* Dữ liệu cho báo cáo 1 trang: ảnh thu nhỏ (gốc / kết quả), profile ngang qua ống, chiều dày thành dọc trục, gợi ý ảnh 2 */
function reportData(I, u16, o) {
  var W = I.T.W, H = I.T.H, maxW = o.maxW || 900, ds = Math.max(1, Math.ceil(W / maxW)), w = Math.floor(W / ds), h = Math.floor(H / ds);
  var inv = I.T.info && I.T.info.negative === '0', g = new Float32Array(W * H);
  for (var i = 0; i < W * H; i++) g[i] = inv ? 65535 - u16[i] : u16[i];
  function thumb(src) { var t = new Float32Array(w * h); for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) { var s = 0, c = 0; for (var dy = 0; dy < ds; dy += Math.max(1, ds >> 1)) for (var dx = 0; dx < ds; dx += Math.max(1, ds >> 1)) { var v = src[(y * ds + dy) * W + x * ds + dx]; if (v > 0) { s += Math.log(v); c++; } } t[y * w + x] = c ? s / c : 0; } return t; }
  var tA = thumb(I.f), tB = thumb(g), vals = []; for (i = 0; i < tA.length; i += 7) if (tA[i] > Math.log(IRD.VLO)) vals.push(tA[i]); vals.sort(function (a, b) { return a - b; });
  var lo = vals.length ? vals[Math.floor(vals.length * 0.01)] : 0, hi = vals.length ? vals[Math.floor(vals.length * 0.995)] : 1;
  function q8(t) { var b = new Uint8Array(t.length); for (var k = 0; k < t.length; k++) b[k] = Math.max(0, Math.min(255, Math.round((t[k] - lo) / (hi - lo + 1e-9) * 255))); return b; }
  var rep = {w: w, h: h, ds: ds, A: q8(tA), B: q8(tB), lines: stripLines(I.lines), pipe: pipeSum(I.pipe)};
  var p = I.pipe;
  if (p && p.ok) {
    var Ww = p.Ww, x0 = Math.round(Ww * 0.3), x1 = Math.round(Ww * 0.7);
    var pa = IRD.crossProfile(I.f, W, H, p, x0, x1), pb = IRD.crossProfile(g, W, H, p, x0, x1);
    var ys = [], lo2 = Infinity, hi2 = -Infinity; p.walls.forEach(function (wl) { lo2 = Math.min(lo2, wl.outer, wl.inner); hi2 = Math.max(hi2, wl.outer, wl.inner); });
    var y0 = Math.max(0, Math.round(lo2 - 60)), y1 = Math.min(p.Hh - 1, Math.round(hi2 + 60));
    rep.prof = {y0: y0, a: Array.from(pa.slice(y0, y1 + 1)), b: Array.from(pb.slice(y0, y1 + 1)), x0: x0, x1: x1};
    rep.thick = {orig: IRD.wallThickness(I.f, W, H, p), res: IRD.wallThickness(g, W, H, p)};
  }
  rep.shot = IRD.suggestShot2(I.lines, p, W, H, {pitch: o.pitch || 0.139});
  return rep;
}

/* v1.2.2: file nhóm. HDR: các ảnh cùng vị trí (lệch < 10 px, không xoay) có thời gian chụp khác nhau -> 1 ảnh HDR (khung ảnh phơi lâu nhất).
   MER: các ảnh chụp dịch / xoay tấm -> 1 ảnh ghép mở rộng (khung bao mọi ảnh), từ các ảnh đã sửa line. */
function groupProducts(m, rid) {
  var ids = m.ids.filter(function (id) { return ST.imgs[id]; }), out = [], logs = [], n = ids.length; if (n < 2) return out;
  // căn khớp cả hai chiều, giữ chiều khớp mép tốt hơn (căn khớp một chiều đôi khi dừng ở cực trị địa phương lệch vài px)
  function both(a, b) {
    var A = ST.imgs[a], B = ST.imgs[b]; if (A.T.W !== B.T.W || A.T.H !== B.T.H) return null;
    var Pab = IRD.register(A.f, B.f, A.T.W, A.T.H, maskOf(A), maskOf(B), function () {}), Pba = IRD.register(B.f, A.f, A.T.W, A.T.H, maskOf(B), maskOf(A), function () {});
    var cand = [Pab, IRD.invertP(Pba)].filter(function (P) { return IRD.regOk(P); });
    if (!cand.length) return Pab;
    var mA = maskOf(A), mB = maskOf(B), best = null;
    cand.forEach(function (P) { var sc = IRD.alignScore(A.f, mA, B.f, mB, A.T.W, A.T.H, P); if (!best || sc > best.sc) best = {P: P, sc: sc}; });
    var Q = IRD.invertP(Pba), dd = Math.hypot(Pab.dx - Q.dx, Pab.dy - Q.dy);
    if (dd > 2 || best.P.composed) logs.push('Căn khớp ' + A.name + ' / ' + B.name + ': hai chiều lệch nhau ' + dd.toFixed(1) + ' px, chọn ' + (best.P.composed ? 'kết quả suy qua ảnh thứ ba' : 'chiều có tương quan mép tốt hơn') + ' (' + best.sc.toFixed(3) + ')');
    var use = best.P; ST.reg[a + '>' + b] = use; ST.reg[b + '>' + a] = IRD.invertP(use); return use;
  }
  function ok(a, b) { var P = both(a, b); return P && IRD.regOk(P) ? P : null; }
  var link = {}; ids.forEach(function (a) { link[a] = {}; });
  ids.forEach(function (a, i) { ids.slice(i + 1).forEach(function (b) { prog(rid, 'Nhóm: căn khớp ' + ST.imgs[a].name + ' / ' + ST.imgs[b].name + '…', 0.1); var P = ok(a, b); if (P) { link[a][b] = P; link[b][a] = getReg(b, a); } }); });
  // kiểm tra chéo qua ảnh thứ ba: nếu A->C->B khớp tốt hơn A->B trực tiếp thì dùng
  ids.forEach(function (a) { Object.keys(link[a]).map(Number).forEach(function (b) {
    if (b < a) return; var A = ST.imgs[a], B = ST.imgs[b], mA = maskOf(A), mB = maskOf(B), cur = link[a][b], sc0 = IRD.alignScore(A.f, mA, B.f, mB, A.T.W, A.T.H, cur), best = null;
    Object.keys(link[a]).map(Number).forEach(function (c) { if (c === b || !link[c][b]) return; var P = Object.assign(IRD.composeP(link[a][c], link[c][b]), {nccCoarse: cur.nccCoarse, overlap: cur.overlap, edgeRms: cur.edgeRms});
      P.rot90 = ((Math.round(P.th / (Math.PI / 2)) * 90) % 360 + 360) % 360; var sc = IRD.alignScore(A.f, mA, B.f, mB, A.T.W, A.T.H, P); if (sc > sc0 + 0.01 && (!best || sc > best.sc)) best = {P: P, sc: sc, via: c}; });
    if (best) { logs.push('Căn khớp ' + A.name + ' / ' + B.name + ': dùng kết quả suy qua ' + ST.imgs[best.via].name + ' (tương quan mép ' + sc0.toFixed(3) + ' → ' + best.sc.toFixed(3) + '; trực tiếp lệch ' + cur.dx.toFixed(1) + '/' + cur.dy.toFixed(1) + ' px, suy ra ' + best.P.dx.toFixed(1) + '/' + best.P.dy.toFixed(1) + ' px)');
      link[a][b] = best.P; link[b][a] = IRD.invertP(best.P); ST.reg[a + '>' + b] = link[a][b]; ST.reg[b + '>' + a] = link[b][a]; }
  }); });
  // HDR: cụm cùng vị trí
  if (m.hdr !== false) {
    var seen = {}, k = 0;
    ids.forEach(function (a) {
      if (seen[a]) return; var cl = [a], q = [a]; seen[a] = 1;
      while (q.length) { var u = q.shift(); Object.keys(link[u]).forEach(function (vs) { var v = +vs; if (!seen[v] && nearIdentity(link[u][v])) { seen[v] = 1; cl.push(v); q.push(v); } }); }
      var exps = cl.map(function (id) { return IRD.expOf(ST.imgs[id].T); }).filter(function (e) { return e > 0; });
      if (cl.length < 2 || !exps.length || (Math.max.apply(null, exps) - Math.min.apply(null, exps)) / Math.max.apply(null, exps) < 0.1) return;
      cl.sort(function (p, q2) { return (IRD.expOf(ST.imgs[q2].T) || 0) - (IRD.expOf(ST.imgs[p].T) || 0); });
      var X = ST.imgs[cl[0]], lg = [];
      prog(rid, 'Nhóm: trộn HDR ' + cl.map(function (id) { return ST.imgs[id].name; }).join(' + ') + '…', 0.4);
      var parts = cl.slice(1).map(function (id) { var I = ST.imgs[id]; return {id: id, name: I.name, f: I.f, m: maskOf(I), P: getReg(cl[0], id)}; });
      var HR = hdrOf(X, parts, m.alg || 'auto', m.evaluate !== false, lg), u = IRD.toU16(HR.g, X.T);
      lg = logs.concat(lg); out.push({kind: 'hdr', idx: ++k, id: cl[0], members: cl.map(function (id) { return ST.imgs[id].name; }), exps: cl.map(function (id) { return IRD.expOf(ST.imgs[id].T); }), u16: u.buffer, metrics: HR.met, logs: lg, W: X.T.W, H: X.T.H});
    });
  }
  // MER: ảnh chính = ảnh có nhiều liên kết nhất; chỉ ghép khi có ảnh dịch / xoay rõ (không chỉ cùng vị trí)
  if (m.mer !== false) {
    var main = ids.slice().sort(function (a, b) { return Object.keys(link[b]).length - Object.keys(link[a]).length; })[0];
    var mem = Object.keys(link[main]).map(Number), shifted = mem.filter(function (id) { var P = link[main][id]; return P.rot90 !== 0 || Math.hypot(P.dx, P.dy) >= 100; });
    if (shifted.length) {
      var A = ST.imgs[main], W = A.T.W, H = A.T.H, lg2 = [];
      var gOf = function (id) { var I = ST.imgs[id], b = m.u16s && m.u16s[id] ? new Uint16Array(m.u16s[id]) : null, inv = I.T.info && I.T.info.negative === '0';
        if (!b) return I.f; var g = new Float32Array(b.length); for (var i = 0; i < b.length; i++) g[i] = inv ? 65535 - b[i] : b[i]; return g; };
      var items = [{g: gOf(main), m: maskOf(A), name: A.name}].concat(mem.map(function (id) { return {g: gOf(id), m: maskOf(ST.imgs[id]), P: link[main][id], name: ST.imgs[id].name}; }));
      prog(rid, 'Nhóm: ghép mở rộng ' + [A.name].concat(mem.map(function (id) { return ST.imgs[id].name; })).join(' + ') + '…', 0.7);
      var M = IRD.mosaic(items, W, H, function (t) { lg2.push(t); }), T2 = IRD.tiffWithDims(A.T, M.info.W, M.info.H), nid = 100000 + main;
      var I2 = {T: T2, f: M.f, name: A.name, lines: [], mosaic: true}; I2.pipe = IRD.pipeFind(M.f, M.info.W, M.info.H, []); ST.imgs[nid] = I2;
      var u2 = IRD.toU16(M.f, T2);
      out.push({kind: 'mer', id: nid, mainId: main, members: [A.name].concat(mem.map(function (id) { return ST.imgs[id].name; })), regs: mem.map(function (id) { var P = link[main][id]; return {name: ST.imgs[id].name, dx: P.dx, dy: P.dy, rot: P.rot90, th: P.th}; }),
        u16: u2.buffer, W: M.info.W, H: M.info.H, info: M.info, logs: lg2, pipe: pipeSum(I2.pipe)});
    }
  }
  return out;
}
