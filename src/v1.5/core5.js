/* Image Remove Deadlines - core (part 5, v1.2.1): ghép HDR nhiều mức phơi sáng, ghép lai theo từng line.
   - hdrMerge: các ảnh cùng vật (đã căn khớp, kể cả xoay 90/180/270°) chụp với thời gian khác nhau -> quy về thang mức xám
     của ảnh chính bằng ánh xạ đơn điệu (trung vị theo ngăn, ngoại suy tuyến tính), trộn có trọng số (điểm ảnh gần cháy /
     gần bão hoà nặng nhẹ dần, ảnh phơi lâu hơn có trọng số lớn hơn), chỗ lỗi của ảnh chính được lấp bằng ảnh khác.
     Khi vùng cháy của ảnh chính được lấp, thang log được nén tuyến tính để mọi điểm nằm trong dải hợp lệ 16-bit.
   - hybridLines: có cả kết quả ghép và kết quả sửa 1 ảnh -> với từng line chọn kết quả có độ lệch còn lại nhỏ hơn
     (ưu tiên dữ liệu thật của ảnh phụ khi cả hai đều dùng được). */
(function (R) {
  'use strict';
  var VLO = R.VLO, VHI = R.VHI, LLO = Math.log(VLO), LHI = Math.log(VHI);
  R.VERSION = '1.3'; // v1.4: ghi đè trong core6.js
  function valid(v) { return v > VLO && v < VHI; }
  function med(a) { var b = Float64Array.from(a).sort(), n = b.length; return n ? (n & 1 ? b[n >> 1] : 0.5 * (b[n / 2 - 1] + b[n / 2])) : NaN; }
  function expOf(T) { var e = T && T.info ? parseFloat(T.info.exposure) : NaN; return e > 0 ? e : NaN; }
  R.expOf = expOf;

  /* ánh xạ log fB -> log fA (đơn điệu tăng), học trên các điểm hợp lệ ở cả hai ảnh */
  function toneMap(fA, mA, fB, mB, n) {
    var nb = 160, bins = []; for (var k = 0; k < nb; k++) bins.push([]);
    var step = Math.max(1, Math.floor(n / 400000));
    for (var i = 0; i < n; i += step) { var a = fA[i], b = fB[i]; if (!(valid(a) && valid(b)) || mA[i] || mB[i]) continue;
      var lb = Math.log(b), kb = Math.floor((lb - LLO) / (LHI - LLO) * nb); if (kb < 0 || kb >= nb) continue; if (bins[kb].length < 4000) bins[kb].push(Math.log(a)); }
    var xs = [], ys = [], ws = [];
    for (k = 0; k < nb; k++) if (bins[k].length >= 30) { xs.push(LLO + (k + 0.5) * (LHI - LLO) / nb); ys.push(med(bins[k])); ws.push(bins[k].length); }
    if (xs.length < 3) return null;
    // hồi quy đơn điệu (PAVA)
    var bl = xs.map(function (x, i) { return {v: ys[i], w: ws[i], n: 1}; }), st = [];
    bl.forEach(function (b) { st.push(b); while (st.length > 1 && st[st.length - 2].v > st[st.length - 1].v) { var q = st.pop(), p = st.pop(); st.push({v: (p.v * p.w + q.v * q.w) / (p.w + q.w), w: p.w + q.w, n: p.n + q.n}); } });
    var yv = []; st.forEach(function (b) { for (var j = 0; j < b.n; j++) yv.push(b.v); });
    function slope(i0, i1) { var mx = 0, my = 0, c = 0, sxx = 0, sxy = 0, i; for (i = i0; i <= i1; i++) { mx += xs[i]; my += yv[i]; c++; } mx /= c; my /= c; for (i = i0; i <= i1; i++) { sxx += (xs[i] - mx) * (xs[i] - mx); sxy += (xs[i] - mx) * (yv[i] - my); } var s = sxx > 0 ? sxy / sxx : 1; return Math.max(0.3, Math.min(3, s)); }
    var m = xs.length, e = Math.max(2, Math.round(m * 0.12)), sLo = slope(0, Math.min(m - 1, e)), sHi = slope(Math.max(0, m - 1 - e), m - 1);
    var map = function (lb) {
      if (lb <= xs[0]) return yv[0] + (lb - xs[0]) * sLo; if (lb >= xs[m - 1]) return yv[m - 1] + (lb - xs[m - 1]) * sHi;
      var lo = 0, hi = m - 1; while (hi - lo > 1) { var md = (lo + hi) >> 1; if (xs[md] <= lb) lo = md; else hi = md; }
      var t = (lb - xs[lo]) / (xs[hi] - xs[lo]); return yv[lo] * (1 - t) + yv[hi] * t; };
    var dev = []; for (k = 0; k < nb; k++) { var xc = LLO + (k + 0.5) * (LHI - LLO) / nb, mk = map(xc); for (var j = 0; j < bins[k].length; j += 7) dev.push(Math.abs(bins[k][j] - mk)); }
    return {map: map, rms: dev.length ? 1.4826 * med(dev) : NaN, range: [xs[0], xs[m - 1]], n: m};
  }
  R.toneMap = toneMap;
  function hat(l) { return Math.max(0, Math.min(1, (l - LLO) / 0.5)) * Math.max(0, Math.min(1, (LHI - l) / 0.15)); }

  /* items[0] = ảnh chính {f, m, exp}; items[k] = {f, m, P (căn khớp ảnh chính -> ảnh k, null = cùng khung), exp, name}.
     Trả về {f (thang ảnh chính, đã nén nếu cần), filled (1 = điểm lỗi của ảnh chính lấy từ ảnh khác), info} */
  function hdrMerge(items, W, H, log) {
    log = log || function () {}; var n = W * H, A = items[0], imgs = [{f: A.f, m: A.m, exp: A.exp}];
    items.slice(1).forEach(function (it) { var w = it.P ? R.warp(it.f, it.m, W, H, it.P) : {f: it.f, m: it.m}; imgs.push({f: w.f, m: w.m, exp: it.exp, name: it.name, same: !it.P}); });
    var expMax = Math.max.apply(null, imgs.map(function (q) { return q.exp > 0 ? q.exp : 1; }));
    var maps = imgs.map(function (q, k) { if (!k) return null; var tm = toneMap(A.f, A.m, q.f, q.m, n);
      log('HDR: ' + (q.name || ('ảnh ' + (k + 1))) + (q.exp ? ' (' + (q.exp / 1000) + ' s)' : '') + (tm ? ': quy về thang ảnh chính, sai số ánh xạ ' + (tm.rms * 100).toFixed(2) + '%' : ': không đủ điểm chung để quy thang, bỏ qua')); return tm; });
    var L = new Float32Array(n), filled = new Uint8Array(n), nBurnFill = 0, nBurn = 0, nDefFill = 0;
    for (var i = 0; i < n; i++) {
      var acc = 0, ws = 0, wo = 0;
      for (var k = 0; k < imgs.length; k++) {
        var q = imgs[k]; if (k && !maps[k]) continue; if (q.m[i] || (q.same && A.m[i])) continue; var v = q.f[i]; if (!(v > 0)) continue; // cùng khung: line lỗi trùng chỗ
        var l = Math.log(v), w = hat(l) * ((q.exp > 0 ? q.exp : expMax) / expMax); if (!(w > 0)) continue;
        acc += w * (k ? maps[k].map(l) : l); ws += w; if (k) wo += w;
      }
      var a = A.f[i], aOk = valid(a) && !A.m[i];
      if (!aOk && !A.m[i]) nBurn++;
      if (ws > 1e-6) { L[i] = acc / ws; if (!aOk && wo > 0) { if (A.m[i]) { filled[i] = 1; nDefFill++; } else nBurnFill++; } }
      else {
        // mọi ảnh đều lỗi / cháy ở điểm này: lấy giá trị hợp lệ bất kỳ (kể cả trên line, đã quy thang) để bước sửa line chỉnh tiếp
        var acc2 = 0, ws2 = 0;
        for (k = 0; k < imgs.length; k++) { q = imgs[k]; if (k && !maps[k]) continue; v = q.f[i]; if (!(v > 0) || q.m[i] === 2) continue; l = Math.log(v); w = hat(l); if (!(w > 0)) continue; acc2 += w * (k ? maps[k].map(l) : l); ws2 += w; }
        L[i] = ws2 > 1e-6 ? acc2 / ws2 : (a > 0 ? Math.log(a) : LLO - 1);
      }
    }
    // nén dải log để vùng vừa được lấp (trước đây cháy / bão hoà) nằm trong dải hợp lệ
    var smp = []; for (i = 0; i < n; i += 37) smp.push(L[i]); smp.sort(function (x, y) { return x - y; });
    var lo = smp[Math.floor(smp.length * 0.001)], hi = smp[Math.floor(smp.length * 0.999)], tLo = Math.log(1.3 * VLO), tHi = Math.log(0.97 * VHI), a0 = 0, b0 = 1;
    if (nBurnFill > n * 0.001 && (lo < tLo || hi > tHi)) { b0 = Math.max(0.6, Math.min(1, (tHi - tLo) / Math.max(1e-6, hi - lo))); a0 = (lo < tLo ? tLo - b0 * lo : (hi > tHi ? tHi - b0 * hi : 0)); } // nén tối đa ×0,6; phần cực trị còn lại bị cắt
    var out = new Float32Array(n); for (i = 0; i < n; i++) out[i] = Math.exp(a0 + b0 * L[i]);
    var info = {n: imgs.length, burn: nBurn / n, burnFilled: nBurnFill / n, defectFilled: nDefFill, scale: {a: a0, b: b0}, mapRms: maps.filter(Boolean).map(function (m) { return m.rms; })};
    log('HDR: lấp ' + (100 * info.burnFilled).toFixed(1) + '% diện tích bị cháy / bão hoà ở ảnh chính, ' + nDefFill + ' điểm lỗi line lấy từ ảnh khác' + (b0 < 1 ? '; nén thang log ×' + b0.toFixed(3) + ' để vừa dải 16-bit' : ''));
    return {f: out, filled: filled, info: info};
  }
  R.hdrMerge = hdrMerge;

  /* Chọn theo từng line giữa kết quả ghép (gF) và sửa 1 ảnh (gS). Trả {g, picks:[{id, use:'ghep'|'1anh', rf, rs}]} */
  function hybridLines(gF, gS, W, H, lines, mask) {
    var g = Float32Array.from(gS), picks = [];
    lines.forEach(function (l) {
      if (l.on === false) return;
      var rf = R.residual(gF, W, H, [l], mask).per[0], rs = R.residual(gS, W, H, [l], mask).per[0];
      var sf = rf ? rf.sig : Infinity, ss = rs ? rs.sig : Infinity, use = (sf <= 3 || sf <= ss * 1.1) ? 'ghep' : '1anh';
      picks.push({id: l.id, use: use, rf: sf, rs: ss});
      if (use !== 'ghep') return;
      if (l.dir === 'h') { for (var y = Math.max(0, l.a); y <= Math.min(H - 1, l.b); y++) for (var x = 0; x < W; x++) g[y * W + x] = gF[y * W + x]; }
      else for (var y2 = 0; y2 < H; y2++) for (var x2 = Math.max(0, l.a); x2 <= Math.min(W - 1, l.b); x2++) g[y2 * W + x2] = gF[y2 * W + x2];
    });
    return {g: g, picks: picks};
  }
  R.hybridLines = hybridLines;

  /* Ảnh trong nhóm có phải bộ "nhiều mức phơi sáng"? (thời gian chụp khác nhau ≥ 10%) */
  function isHdrPair(TA, TB) { var a = expOf(TA), b = expOf(TB); return a > 0 && b > 0 && Math.abs(a - b) / Math.max(a, b) >= 0.1; }
  R.isHdrPair = isHdrPair;
})(IRD);
if (typeof module !== 'undefined') module.exports = IRD;

/* v1.2.2: ảnh ghép mở rộng (MER) và TIFF khác kích thước */
(function (R) {
  'use strict';
  var VLO = R.VLO, VHI = R.VHI, LLO = Math.log(VLO), LHI = Math.log(VHI);
  function hat(l) { return Math.max(0, Math.min(1, (l - LLO) / 0.5)) * Math.max(0, Math.min(1, (LHI - l) / 0.15)); }
  /* items[0] = ảnh chính {g, m, name}; items[k] = {g, m, P (chính -> k), name}. g: ảnh đã sửa (quy ước âm bản), m: mặt nạ line gốc.
     Khung chung bao mọi ảnh (toạ độ ảnh chính dời gốc). Mỗi điểm: trộn các ảnh phủ tới, đã quy thang về ảnh chính, trọng số giảm
     dần ở mép khung (64 px), gần cháy / bão hoà, và rất nhỏ ở chỗ line (dữ liệu sửa) để dữ liệu thật của ảnh khác thắng. */
  function mosaic(items, W, H, log) {
    log = log || function () {}; var A = items[0], x0 = 0, y0 = 0, x1 = W - 1, y1 = H - 1;
    items.slice(1).forEach(function (it) { var Q = R.invertP(it.P), c = Math.cos(Q.th), s = Math.sin(Q.th);
      [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]].forEach(function (p) { var X = c * (p[0] - Q.cx) - s * (p[1] - Q.cy) + Q.cx + Q.dx, Y = s * (p[0] - Q.cx) + c * (p[1] - Q.cy) + Q.cy + Q.dy;
        x0 = Math.min(x0, X); y0 = Math.min(y0, Y); x1 = Math.max(x1, X); y1 = Math.max(y1, Y); }); });
    x0 = Math.floor(x0); y0 = Math.floor(y0); x1 = Math.ceil(x1); y1 = Math.ceil(y1);
    var Wc = x1 - x0 + 1, Hc = y1 - y0 + 1;
    if (Wc * Hc > 4 * W * H || Wc > 65000 || Hc > 65000) throw new Error('Khung ghép quá lớn (' + Wc + '×' + Hc + ')');
    var maps = items.map(function (it, k) { if (!k) return null; var w = R.warp(it.g, it.m, W, H, it.P), tm = R.toneMap(A.g, A.m, w.f, w.m, W * H);
      log('Ghép mở rộng: ' + it.name + (tm ? ' quy thang (sai số ' + (tm.rms * 100).toFixed(2) + '%)' : ' không đủ vùng chung để quy thang, dùng mức xám gốc')); return tm; });
    var tr = items.map(function (it) { return it.P ? {c: Math.cos(it.P.th), s: Math.sin(it.P.th), cx: it.P.cx, cy: it.P.cy, dx: it.P.dx, dy: it.P.dy} : null; });
    var out = new Float32Array(Wc * Hc), nAny = 0, nNew = 0, nMulti = 0;
    for (var y = 0; y < Hc; y++) for (var x = 0; x < Wc; x++) {
      var px = x + x0, py = y + y0, acc = 0, ws = 0, any = 0, anyV = 0, nc = 0;
      for (var k = 0; k < items.length; k++) {
        var it = items[k], xb, yb; if (!k) { xb = px; yb = py; } else { var t = tr[k]; xb = t.c * (px - t.cx) - t.s * (py - t.cy) + t.cx + t.dx; yb = t.s * (px - t.cx) + t.c * (py - t.cy) + t.cy + t.dy; }
        if (xb < 0 || yb < 0 || xb > W - 1 || yb > H - 1) continue;
        var xi = Math.floor(xb), yi = Math.floor(yb), fx = xb - xi, fy = yb - yi, xj = Math.min(W - 1, xi + 1), yj = Math.min(H - 1, yi + 1), g = it.g;
        var v = !k ? g[yi * W + xi] : g[yi * W + xi] * (1 - fx) * (1 - fy) + g[yi * W + xj] * fx * (1 - fy) + g[yj * W + xi] * (1 - fx) * fy + g[yj * W + xj] * fx * fy;
        if (!(v > 0)) continue; nc++;
        var l = Math.log(v), lm = k ? (maps[k] ? maps[k].map(l) : l) : l; any = 1; anyV = lm;
        var fe = Math.min(1, Math.min(xb, W - 1 - xb, yb, H - 1 - yb) / 64 + 0.02), mk = it.m[Math.round(yb) * W + Math.round(xb)];
        var w = hat(l) * fe * (mk ? 0.02 : 1); if (!(w > 0)) continue; acc += w * lm; ws += w;
      }
      var i = y * Wc + x;
      if (ws > 1e-9) out[i] = Math.exp(acc / ws); else if (any) out[i] = Math.exp(anyV); else out[i] = 0;
      if (any) { nAny++; if (px < 0 || py < 0 || px >= W || py >= H) nNew++; if (nc > 1) nMulti++; }
    }
    var info = {n: items.length, W: Wc, H: Hc, ox: -x0, oy: -y0, gain: nNew / (W * H), overlap: nMulti / Math.max(1, nAny)};
    log('Ghép mở rộng: khung ' + Wc + '×' + Hc + ' (ảnh chính ' + W + '×' + H + ' ở vị trí ' + (-x0) + ', ' + (-y0) + '), thêm ' + Math.round(info.gain * 100) + '% diện tích so với ảnh chính, ' + Math.round(info.overlap * 100) + '% khung có từ 2 ảnh trở lên');
    return {f: out, info: info};
  }
  R.mosaic = mosaic;
  /* bản sao thông tin TIFF với kích thước mới (để ghi ảnh ghép mở rộng theo bố cục NOVO) */
  function tiffWithDims(T, Wc, Hc) {
    var tags = T.tags.map(function (t) { if (t.tag !== 256 && t.tag !== 257) return t; var v = t.tag === 256 ? Wc : Hc, b = new Uint8Array(t.type === 3 ? 2 : 4), dv = new DataView(b.buffer);
      if (t.type === 3) dv.setUint16(0, v, true); else dv.setUint32(0, v, true); return {tag: t.tag, type: t.type, count: 1, bytes: b}; });
    return Object.assign({}, T, {W: Wc, H: Hc, tags: tags, px: null, raw: null, stripOffsets: null, stripCounts: null});
  }
  R.tiffWithDims = tiffWithDims;
})(IRD);
if (typeof module !== 'undefined') module.exports = IRD;

/* Điểm khớp chung để so các phép căn khớp ứng viên: tương quan gradient log (không phụ thuộc thang mức xám) tại các điểm mép rõ của ảnh A */
(function (R) {
  'use strict';
  var VLO = R.VLO, VHI = R.VHI;
  function alignScore(fA, mA, fB, mB, W, H, P) {
    var c = Math.cos(P.th), s = Math.sin(P.th), sab = 0, saa = 0, sbb = 0, n = 0;
    function lb(x, y) { var xb = c * (x - P.cx) - s * (y - P.cy) + P.cx + P.dx, yb = s * (x - P.cx) + c * (y - P.cy) + P.cy + P.dy;
      if (xb < 1 || yb < 1 || xb > W - 2 || yb > H - 2) return NaN; var xi = Math.floor(xb), yi = Math.floor(yb), fx = xb - xi, fy = yb - yi, k = yi * W + xi;
      if (mB[k]) return NaN; var v = fB[k] * (1 - fx) * (1 - fy) + fB[k + 1] * fx * (1 - fy) + fB[k + W] * (1 - fx) * fy + fB[k + W + 1] * fx * fy; return v > VLO && v < VHI ? Math.log(v) : NaN; }
    for (var y = 3; y < H - 3; y += 3) for (var x = 3; x < W - 3; x += 3) {
      var k = y * W + x; if (mA[k] || mA[k - 2] || mA[k + 2] || mA[k - 2 * W] || mA[k + 2 * W]) continue;
      var a1 = fA[k + 2], a2 = fA[k - 2], a3 = fA[k + 2 * W], a4 = fA[k - 2 * W]; if (!(a1 > VLO && a2 > VLO && a3 > VLO && a4 > VLO && a1 < VHI && a2 < VHI && a3 < VHI && a4 < VHI)) continue;
      var gx = Math.log(a1) - Math.log(a2), gy = Math.log(a3) - Math.log(a4); if (gx * gx + gy * gy < 0.0025) continue;
      var b1 = lb(x + 2, y), b2 = lb(x - 2, y), b3 = lb(x, y + 2), b4 = lb(x, y - 2); if (!(b1 === b1 && b2 === b2 && b3 === b3 && b4 === b4)) continue;
      var hx = b1 - b2, hy = b3 - b4; sab += gx * hx + gy * hy; saa += gx * gx + gy * gy; sbb += hx * hx + hy * hy; n++;
    }
    return n > 200 ? sab / Math.sqrt(saa * sbb) : -1;
  }
  R.alignScore = alignScore;
  /* ghép hai phép biến đổi: P1 (A->B), P2 (B->C) => A->C (cùng tâm) */
  function composeP(P1, P2) {
    var c2 = Math.cos(P2.th), s2 = Math.sin(P2.th);
    return Object.assign({}, P1, {th: P1.th + P2.th, dx: c2 * P1.dx - s2 * P1.dy + P2.dx, dy: s2 * P1.dx + c2 * P1.dy + P2.dy, composed: true});
  }
  R.composeP = composeP;
})(IRD);
if (typeof module !== 'undefined') module.exports = IRD;
