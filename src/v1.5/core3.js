/* Image Remove Deadlines - core (part 3, v1.1): hiệu chuẩn không cần XML, dò vùng cắt (ROI),
   đảo phép biến đổi, độ phủ ảnh phụ, chọn ảnh phụ, so sánh có / không hiệu chuẩn, ngưỡng đánh giá */
(function (R) {
  'use strict';
  var VLO = R.VLO, VHI = R.VHI, median = R.median;
  function valid(v) { return v > VLO && v < VHI; }
  R.VERSION = '1.1';

  /* Hiệu chuẩn khi không có XML: nhận 1-2 ảnh khung detector; ảnh có trung vị thấp là ảnh tối, cao là ảnh sáng */
  function calibFromPixmaps(tiffs) {
    var t = tiffs.map(function (T) { var s = []; for (var i = 0; i < T.px.length; i += 997) s.push(T.px[i]); return {T: T, med: median(Float32Array.from(s))}; });
    t.sort(function (a, b) { return a.med - b.med; });
    var D = t[0].T, L = t.length > 1 && t[t.length - 1].med > 2 * t[0].med ? t[t.length - 1].T : null;
    var cal = R.calibDefects(D, L); cal.noXml = true; cal.darkMedian = t[0].med; cal.lightMedian = L ? t[t.length - 1].med : null;
    return cal;
  }
  R.calibFromPixmaps = calibFromPixmaps;

  /* Khớp bản đồ hiệu chuẩn vào ảnh: thử 4 góc quay; khi không biết vùng cắt (roi = null) thì dò luôn độ lệch vùng cắt.
     imgLines nên là các line đã xác nhận trên ảnh. Điểm = số line ảnh trùng line hiệu chuẩn. */
  function fitCalib(cal, roi, imgLines, img) {
    var best = null, pref = img.info && img.info.rot;
    [90, 270, 0, 180].forEach(function (r) {
      var rot90 = r === 90 || r === 270, cw = rot90 ? img.H : img.W, ch = rot90 ? img.W : img.H;
      var rois = [];
      if (roi) rois.push({roi: roi, bonus: 2e-3});
      if (!roi || (cal.W - cw) >= 0) {
        if (!roi) for (var l = 0; l <= Math.max(0, cal.W - cw); l++) for (var t = 0; t <= Math.max(0, cal.H - ch); t++) rois.push({roi: {l: l, t: t, r: l + cw, b: t + ch}, bonus: -1e-6 * (Math.abs(l - (cal.W - cw) / 2) + Math.abs(t - (cal.H - ch) / 2))});
      }
      rois.forEach(function (q) {
        var m = R.mapCalib(cal, q.roi, r, img.W, img.H), hit = 0, tot = 0, iou = 0;
        imgLines.forEach(function (il) {
          tot++; var bi = 0;
          m.forEach(function (c) { if (c.dir !== il.dir || c.a > il.b + 1 || c.b < il.a - 1) return; var I = Math.min(c.b, il.b) - Math.max(c.a, il.a) + 1, U = Math.max(c.b, il.b) - Math.min(c.a, il.a) + 1; bi = Math.max(bi, Math.max(0, I) / U); });
          if (bi > 0 || m.some(function (c) { return c.dir === il.dir && c.a <= il.b + 1 && c.b >= il.a - 1; })) hit++; iou += bi;
        });
        var sc = (tot ? (hit + 0.5 * iou) / tot : 0) + (r === pref ? 1e-3 : 0) + q.bonus;
        if (!best || sc > best.score) best = {rot: r, score: sc, hit: hit, tot: tot, lines: m, roi: q.roi, roiGuessed: !roi};
      });
    });
    if (best) best.score = best.tot ? best.hit / best.tot : 0;
    return best;
  }
  R.fitCalib = fitCalib;

  /* Đảo phép biến đổi: P ánh xạ A -> B; trả về P' ánh xạ B -> A */
  function invertP(P) {
    var c = Math.cos(-P.th), s = Math.sin(-P.th);
    return Object.assign({}, P, {th: -P.th, dx: -(c * P.dx - s * P.dy), dy: -(s * P.dx + c * P.dy), inverted: true});
  }
  R.invertP = invertP;

  /* Độ phủ: tỉ lệ điểm lỗi (còn dữ liệu xung quanh) của ảnh X mà ảnh Y có dữ liệu tốt ở đúng chỗ đó */
  function coverage(fX, mX, fY, mY, P, W, H, already) {
    var cs = Math.cos(P.th), sn = Math.sin(P.th), n = 0, got = 0, newly = 0;
    for (var y = 0; y < H; y += 2) for (var x = 0; x < W; x += 3) {
      var k = y * W + x; if (!mX[k]) continue;
      // chỉ tính chỗ có vật thể: hàng kề ngoài dải còn dữ liệu (xấp xỉ bằng điểm cách 6 hàng)
      var up = y - 6 >= 0 ? fX[k - 6 * W] : 0, dn = y + 6 < H ? fX[k + 6 * W] : 0, lf = x - 6 >= 0 ? fX[k - 6] : 0, rt = x + 6 < W ? fX[k + 6] : 0;
      if (!(valid(up) || valid(dn) || valid(lf) || valid(rt))) continue;
      n++;
      var xb = cs * (x - P.cx) - sn * (y - P.cy) + P.cx + P.dx, yb = sn * (x - P.cx) + cs * (y - P.cy) + P.cy + P.dy;
      var xi = Math.round(xb), yi = Math.round(yb);
      if (xi < 2 || yi < 2 || xi > W - 3 || yi > H - 3) continue;
      var kb = yi * W + xi;
      if (mY[kb] || mY[kb - 1] || mY[kb + 1] || mY[kb - W] || mY[kb + W]) continue;
      if (!valid(fY[kb])) continue;
      got++; if (already && !already[k]) { newly++; already[k] = 1; } else if (!already) newly++;
    }
    return {n: n, got: got, frac: n ? got / n : 0, newFrac: n ? newly / n : 0};
  }
  R.coverage = coverage;

  function thRes(th) { return th - Math.round(th / (Math.PI / 2)) * Math.PI / 2; } // độ lệch so với góc 0/90/180/270° gần nhất
  R.thRes = thRes;
  function regOk(P) { return P && P.nccCoarse >= 0.3 && P.overlap >= 0.5 && Math.abs(thRes(P.th)) <= 10 * Math.PI / 180 && !(P.edgeRms > (P.nccCoarse >= 0.5 ? 0.25 : 0.15)); }
  R.regOk = regOk;

  /* Chọn ảnh phụ: cands = [{id, name, f, m, P, serial, W, H}]. Loại ảnh khác cỡ/khác detector/khớp kém;
     chọn tham lam theo độ phủ thêm được, tối đa maxN ảnh, bỏ ảnh phủ thêm < minGain. */
  function chooseHelpers(X, cands, opt) {
    opt = opt || {}; var maxN = opt.maxN || 3, minGain = opt.minGain == null ? 0.01 : opt.minGain;
    var rep = [], ok = [];
    cands.forEach(function (c) {
      var why = null;
      if (c.W !== X.W || c.H !== X.H) why = 'khác kích thước';
      else if (X.serial && c.serial && X.serial !== c.serial) why = 'khác detector (' + c.serial + ')';
      else if (!regOk(c.P)) why = 'không khớp hình (điểm khớp ' + (c.P ? c.P.nccCoarse.toFixed(2) : '?') + ', chồng lấp ' + (c.P ? Math.round(c.P.overlap * 100) : '?') + '%, sai lệch mép ' + (c.P && c.P.edgeRms != null ? (c.P.edgeRms * 100).toFixed(0) : '?') + '%' + (c.P ? ', xoay ' + (c.P.th * 180 / Math.PI).toFixed(1) + '°' : '') + ')';
      if (why) rep.push({id: c.id, name: c.name, used: false, why: why}); else ok.push(c);
    });
    var already = new Uint8Array(X.W * X.H), chosen = [];
    while (chosen.length < maxN && ok.length) {
      var best = null;
      ok.forEach(function (c) { var cv = coverage(X.f, X.m, c.f, c.m, c.P, X.W, X.H, null); c._cov = cv; if (!best || cv.got > best._cov.got) best = c; });
      // độ phủ thêm thực sự (trừ phần đã có)
      var add = coverage(X.f, X.m, best.f, best.m, best.P, X.W, X.H, already);
      ok = ok.filter(function (c) { return c !== best; });
      if (add.newFrac < minGain && chosen.length) { rep.push({id: best.id, name: best.name, used: false, why: 'không phủ thêm chỗ lỗi (' + (add.newFrac * 100).toFixed(1) + '%)'}); continue; }
      if (add.frac === 0 && !chosen.length) { rep.push({id: best.id, name: best.name, used: false, why: 'không phủ được chỗ lỗi nào (line trùng vị trí)'}); continue; }
      chosen.push(best); rep.push({id: best.id, name: best.name, used: true, cover: add.frac, newCover: add.newFrac});
    }
    ok.forEach(function (c) { rep.push({id: c.id, name: c.name, used: false, why: 'đã đủ ảnh phụ'}); });
    return {chosen: chosen, report: rep};
  }
  R.chooseHelpers = chooseHelpers;

  /* So sánh sửa line có / không dùng hiệu chuẩn.
     visible = mọi line thấy được trên ảnh gốc (≥ 4σ theo phép đo cục bộ) từ bất kỳ nguồn nào.
     Sau khi sửa (cùng thuật toán), đếm line còn sót (≥ 4σ) và line sửa thừa (không thấy trên ảnh gốc, trong vùng có vật thể). */
  function calibCompare(f, W, H, linesWith, linesWithout, calMapped, algo) {
    algo = algo || 'auto';
    var cand = [].concat(linesWith, linesWithout, calMapped.map(function (c) { return Object.assign({}, c, {a0: c.a, b0: c.b}); }));
    var vis = [];
    cand.forEach(function (l) {
      var a = l.a0 != null ? l.a0 : l.a, b = l.b0 != null ? l.b0 : l.b;
      if (vis.some(function (v) { return v.dir === l.dir && a <= v.b + 1 && b >= v.a - 1; })) return;
      var st = R.lineStrength(f, W, H, l.dir, a, b, 1), nz = R.strengthNoise(f, W, H, l.dir, a, b);
      if (st.n && nz === nz && Math.abs(st.dev) / nz >= 4) vis.push({dir: l.dir, a: a, b: b, sig: Math.abs(st.dev) / nz});
    });
    function check(lines) {
      var g = R.runAlgo(algo, f, W, H, lines).g, left = [];
      vis.forEach(function (v) {
        var st = R.lineStrength(g, W, H, v.dir, v.a - 2, v.b + 2, 1), nz = R.strengthNoise(g, W, H, v.dir, v.a - 2, v.b + 2);
        var s = st.n && nz === nz ? Math.abs(st.dev) / nz : 0;
        if (s >= 4) left.push({dir: v.dir, a: v.a, b: v.b, sig: s});
      });
      var extra = lines.filter(function (l) {
        if (l.on === false) return false;
        var a = l.a0 != null ? l.a0 : l.a, b = l.b0 != null ? l.b0 : l.b;
        if (vis.some(function (v) { return v.dir === l.dir && a <= v.b + 1 && b >= v.a - 1; })) return false;
        var st = R.lineStrength(f, W, H, l.dir, a, b, 1); return st.n > 0; // có vật thể mà không thấy line
      });
      return {left: left, extra: extra.length, nLines: lines.filter(function (l) { return l.on !== false; }).length};
    }
    var cw = check(linesWith), co = check(linesWithout);
    // độ tin của bản đồ hiệu chuẩn: tỉ lệ line hiệu chuẩn (trong vùng có vật thể) thấy được trên ảnh
    var calIn = 0, calSeen = 0;
    calMapped.forEach(function (c) {
      var st = R.lineStrength(f, W, H, c.dir, c.a, c.b, 1); if (!st.n) return; calIn++;
      if (vis.some(function (v) { return v.dir === c.dir && c.a <= v.b + 1 && c.b >= v.a - 1; })) calSeen++;
    });
    var verdict;
    if (cw.left.length < co.left.length) verdict = 'better';
    else if (cw.left.length > co.left.length) verdict = 'worse';
    else verdict = cw.extra > co.extra ? 'worse' : 'same';
    return {verdict: verdict, withCal: {left: cw.left.length, extra: cw.extra, nLines: cw.nLines, leftList: cw.left}, noCal: {left: co.left.length, extra: co.extra, nLines: co.nLines, leftList: co.left},
      visible: vis.length, calIn: calIn, calSeen: calSeen, calTrust: calIn ? calSeen / calIn : NaN};
  }
  R.calibCompare = calibCompare;

  /* Ngưỡng đánh giá kết quả (tiêu chí kỹ thuật nội bộ, không phải tiêu chuẩn ISO/ASTM).
     'dat': dùng được cả để đánh giá chỉ thị nằm trong line; 'than_trong': dùng được, nhưng kiểm tra lại line còn sót / chỉ thị trong line;
     'chi_xem': chỉ làm đẹp ảnh, không đánh giá chỉ thị nằm trong vùng line. */
  var TH = {keepOk: 0.8, keepMin: 0.5, resOk: 3, resMax: 6, nrLo: 0.8, nrHi: 1.25, nrLo2: 0.6, nrHi2: 1.6};
  R.THRESH = TH;
  function resultStatus(m) {
    if (!m || m.keepSpot == null) return {level: 'na', text: 'chưa chấm', why: []};
    var keep = Math.min(m.keepSpot === m.keepSpot ? m.keepSpot : 0, m.keepCrack === m.keepCrack ? m.keepCrack : 0), why = [];
    var res = m.resMax === m.resMax ? m.resMax : 0, nr = m.noiseRatio === m.noiseRatio ? m.noiseRatio : 1;
    if (keep < TH.keepOk) why.push('giữ chỉ thị ' + Math.round(keep * 100) + '% (< ' + TH.keepOk * 100 + '%)');
    if (res > TH.resOk) why.push('còn line lệch ' + res.toFixed(1) + 'σ (> ' + TH.resOk + ')');
    if (nr < TH.nrLo || nr > TH.nrHi) why.push('độ nhám ' + nr.toFixed(2) + ' (ngoài ' + TH.nrLo + '–' + TH.nrHi + ')');
    if (!why.length) return {level: 'dat', text: 'Đạt', why: why};
    if (keep >= TH.keepMin && res <= TH.resMax && nr >= TH.nrLo2 && nr <= TH.nrHi2) return {level: 'than_trong', text: 'Dùng thận trọng', why: why};
    return {level: 'chi_xem', text: 'Chỉ để xem', why: why};
  }
  R.resultStatus = resultStatus;
})(IRD);
