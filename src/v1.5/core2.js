/* Image Remove Deadlines - core (part 2): thuật toán sửa 1 ảnh, ghép nhiều ảnh, chấm điểm */
(function (R) {
  'use strict';
  var VLO = R.VLO, VHI = R.VHI, median = R.median, mad = R.mad;

  function transpose(src, W, H) { var d = new Float32Array(W * H); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) d[x * H + y] = src[y * W + x]; return d; }
  function transposeU8(src, W, H) { var d = new Uint8Array(W * H); for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) d[x * H + y] = src[y * W + x]; return d; }
  function valid(v) { return v > VLO && v < VHI; }
  function boxRow(src, off, n, r, dst) {
    var s = 0, i; for (i = -r; i <= r; i++) s += src[off + Math.min(n - 1, Math.max(0, i))];
    for (i = 0; i < n; i++) { dst[i] = s / (2 * r + 1); s += src[off + Math.min(n - 1, i + r + 1)] - src[off + Math.max(0, i - r)]; }
  }
  function samp(row, off, n, x) { // nội suy tuyến tính trên một hàng
    if (x <= 0) return row[off]; if (x >= n - 1) return row[off + n - 1];
    var i = x | 0, t = x - i; return row[off + i] * (1 - t) + row[off + i + 1] * t;
  }

  /* Áp hàm xử lý dải ngang cho cả line ngang và line dọc (line dọc: chuyển vị). fn(g, W, H, band, ctx) */
  function applyBands(f, W, H, lines, fn, ctx) {
    var g = Float32Array.from(f);
    var hs = lines.filter(function (l) { return l.on !== false && l.dir === 'h'; });
    var vs = lines.filter(function (l) { return l.on !== false && l.dir === 'v'; });
    hs.forEach(function (l) { fn(g, W, H, {a: l.a, b: Math.min(H - 1, l.b), line: l}, ctx); });
    if (vs.length) {
      var t = transpose(g, W, H);
      vs.forEach(function (l) { fn(t, H, W, {a: l.a, b: Math.min(W - 1, l.b), line: l}, ctx); });
      g = transpose(t, H, W);
    }
    return g;
  }
  function nb(H, band) { // hàng tham chiếu trên/dưới
    var U = band.a - 1, B = band.b + 1;
    if (U < 0) U = -1; if (B > H - 1) B = -1;
    return {U: U, B: B};
  }

  /* 1. Nội suy tuyến tính theo chiều ngắn */
  function bandLinear(g, W, H, band) {
    var n = nb(H, band), U = n.U, B = n.B, span = B - U;
    for (var y = band.a; y <= band.b; y++) {
      var t = U < 0 ? 1 : B < 0 ? 0 : (y - U) / span, o = y * W;
      for (var x = 0; x < W; x++) {
        var u = U >= 0 ? g[U * W + x] : g[B * W + x], w = B >= 0 ? g[B * W + x] : u;
        g[o + x] = (1 - t) * u + t * w;
      }
    }
  }
  /* 2. Nội suy bậc ba (Lagrange qua 4 hàng), kẹp trong khoảng giá trị 4 hàng */
  function bandCubic(g, W, H, band) {
    var a = band.a, b = band.b, U1 = a - 1, U2 = a - 2, B1 = b + 1, B2 = b + 2;
    if (U2 < 0 || B2 > H - 1) return bandLinear(g, W, H, band);
    var p = [-1, 0, b - a + 2, b - a + 3]; // vị trí tương đối với U1
    for (var y = a; y <= b; y++) {
      var s = y - U1, L = [0, 0, 0, 0];
      for (var i = 0; i < 4; i++) { var v = 1; for (var j = 0; j < 4; j++) if (j !== i) v *= (s - p[j]) / (p[i] - p[j]); L[i] = v; }
      var o = y * W;
      for (var x = 0; x < W; x++) {
        var q0 = g[U2 * W + x], q1 = g[U1 * W + x], q2 = g[B1 * W + x], q3 = g[B2 * W + x];
        var v2 = L[0] * q0 + L[1] * q1 + L[2] * q2 + L[3] * q3;
        var lo = Math.min(q0, q1, q2, q3), hi = Math.max(q0, q1, q2, q3);
        g[o + x] = v2 < lo ? lo : v2 > hi ? hi : v2;
      }
    }
  }
  /* 3. Nội suy theo hướng cạnh: chọn hướng nối hàng trên-dưới khớp nhất trong cửa sổ, ưu tiên vuông góc */
  function bandEdge(g, W, H, band) {
    var n = nb(H, band), U = n.U, B = n.B;
    if (U < 0 || B < 0) return bandLinear(g, W, H, band);
    var span = B - U, T = Math.min(Math.round(3 * span), 40), st = Math.max(1, Math.round(T / 16)), r = 4;
    var U2 = U - 1 >= 0 ? U - 1 : U, B2 = B + 1 <= H - 1 ? B + 1 : B;
    var best = new Float32Array(W), uo = U * W, bo = B * W, u2o = U2 * W, b2o = B2 * W;
    var lvl = new Float32Array(W); for (var x = 0; x < W; x++) lvl[x] = 0.5 * (g[uo + x] + g[bo + x]) + 50;
    for (x = 0; x < W; x++) {
      var bc = Infinity, bt = 0, c0 = 0;
      for (var t = -T; t <= T; t += st) {
        var c = 0, h2 = t / 2, e = t / span;
        for (var j = -r; j <= r; j++) {
          var xx = x + j;
          c += Math.abs(samp(g, uo, W, xx - h2) - samp(g, bo, W, xx + h2)) + 0.5 * Math.abs(samp(g, u2o, W, xx - h2 - e) - samp(g, b2o, W, xx + h2 + e));
        }
        c /= lvl[x]; if (t === 0) c0 = c;
        if (c < bc) { bc = c; bt = t; }
      }
      best[x] = c0 <= bc * 1.1 + 1e-9 ? 0 : bt;
    }
    var sm = R.runMed1(best, 7);
    for (var y = band.a; y <= band.b; y++) {
      var f = (y - U) / span, o = y * W;
      for (x = 0; x < W; x++) {
        var tt = sm[x];
        g[o + x] = (1 - f) * samp(g, uo, W, x - tt * f) + f * samp(g, bo, W, x + tt * (1 - f));
      }
    }
  }
  /* 4. Khuếch tán (Laplace / PDE) bằng lặp SOR, khởi đầu từ nội suy tuyến tính */
  function bandLaplace(g, W, H, band) {
    bandLinear(g, W, H, band);
    var n = nb(H, band); if (n.U < 0 || n.B < 0) return;
    var h = band.b - band.a + 1, it = Math.min(300, 6 * h * h + 30), w = 1.7;
    for (var k = 0; k < it; k++) {
      for (var y = band.a; y <= band.b; y++) {
        var o = y * W;
        for (var x = 1; x < W - 1; x++) {
          var nv = 0.25 * (g[o + x - 1] + g[o + x + 1] + g[o - W + x] + g[o + W + x]);
          g[o + x] += w * (nv - g[o + x]);
        }
        g[o] = g[o + 1]; g[o + W - 1] = g[o + W - 2];
      }
    }
  }
  /* 5. Hướng cạnh + vân nhiễu: thêm thành phần cao tần lấy từ hàng tốt đối xứng qua mép dải, chỉnh theo √mức */
  function bandTexture(g, W, H, band, ctx) {
    var n = nb(H, band); bandEdge(g, W, H, band);
    if (n.U < 0 || n.B < 0) return;
    var mask = ctx && ctx.maskT ? ctx.maskT : null, a = band.a, b = band.b, mid = 0.5 * (a + b);
    var row = new Float32Array(W), sm = new Float32Array(W), tmp = new Float32Array(W);
    for (var y = a; y <= b; y++) {
      var ys = y <= mid ? a - 2 - (y - a) : b + 2 + (b - y);
      if (ys < 1 || ys > H - 2) continue;
      if (mask && mask[ys * W + 1]) continue; // hàng nguồn cũng lỗi
      var o = ys * W;
      // cao tần 3x3 của hàng nguồn
      for (var x = 0; x < W; x++) row[x] = (g[o - W + x] + g[o + x] + g[o + W + x]) / 3;
      boxRow(row, 0, W, 1, sm);
      var oy = y * W;
      for (x = 0; x < W; x++) {
        var v = g[o + x], hf = v - sm[x], base = g[oy + x];
        if (!(valid(v) && valid(base))) continue;
        var sc = Math.sqrt(Math.max(base, 1) / Math.max(sm[x], 1));
        g[oy + x] = base + hf * Math.min(3, sc);
      }
    }
  }
  /* 6. Hiệu chỉnh độ nhạy cục bộ: raw ≈ α·ref + β theo cửa sổ dọc line; giữ dữ liệu thật. Mất tín hiệu -> hướng cạnh. */
  function bandGain(g, W, H, band, ctx) {
    var n = nb(H, band); if (n.U < 0 || n.B < 0) return bandEdge(g, W, H, band);
    var U = n.U, B = n.B, span = B - U, win = 96, step = 32, nw = Math.ceil(W / step) + 1;
    var raw = new Float32Array((band.b - band.a + 1) * W);
    for (var y = band.a; y <= band.b; y++) for (var x = 0; x < W; x++) raw[(y - band.a) * W + x] = g[y * W + x];
    // nền: hướng cạnh (dùng làm tham chiếu và dự phòng)
    bandEdge(g, W, H, band);
    var rhp = new Float32Array(W), fhp = new Float32Array(W), tmp = new Float32Array(W), rr = new Float32Array(W), ff = new Float32Array(W);
    var stats = ctx ? (ctx.gainStats = ctx.gainStats || []) : [];
    // nhiễu chuẩn hoá của hàng tốt: σ(cao tần)/√mức
    var nRef = (function () {
      var v = [], t1 = new Float32Array(W), t2 = new Float32Array(W);
      [U, B].forEach(function (yy) { for (var x2 = 0; x2 < W; x2++) t1[x2] = g[yy * W + x2]; boxRow(t1, 0, W, 6, t2);
        for (x2 = 8; x2 < W - 8; x2++) { var q = t1[x2]; if (valid(q)) v.push((q - t2[x2]) / Math.sqrt(q)); } });
      return v.length > 50 ? mad(Float32Array.from(v)) : 1;
    })();
    for (y = band.a; y <= band.b; y++) {
      var o = y * W, ro = (y - band.a) * W;
      for (x = 0; x < W; x++) { rr[x] = raw[ro + x]; ff[x] = g[o + x]; }
      boxRow(rr, 0, W, 6, tmp); for (x = 0; x < W; x++) rhp[x] = rr[x] - tmp[x];
      boxRow(ff, 0, W, 6, tmp); for (x = 0; x < W; x++) fhp[x] = ff[x] - tmp[x];
      var A = new Float32Array(nw).fill(NaN), Bt = new Float32Array(nw), Wt = new Float32Array(nw);
      for (var k = 0; k < nw; k++) {
        var cx = k * step, x0 = Math.max(0, cx - win / 2), x1 = Math.min(W, cx + win / 2);
        var sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0, m = 0, hxy = 0, hxx = 0, hyy = 0;
        for (x = x0; x < x1; x++) {
          var fv = ff[x], rv = rr[x]; if (!(valid(fv) && rv > 0 && rv < VHI)) continue;
          sx += fv; sy += rv; sxx += fv * fv; sxy += fv * rv; syy += rv * rv; m++;
          hxy += fhp[x] * rhp[x]; hxx += fhp[x] * fhp[x]; hyy += rhp[x] * rhp[x];
        }
        if (m < 30) continue;
        var vx = sxx / m - (sx / m) * (sx / m), cxy = sxy / m - (sx / m) * (sy / m), mx = sx / m, my = sy / m;
        var corr = (hxx > 0 && hyy > 0) ? hxy / Math.sqrt(hxx * hyy) : 0;
        var al, be;
        if (vx > Math.pow(0.08 * mx, 2)) { al = cxy / vx; be = my - al * mx; } else { al = my / Math.max(mx, 1); be = 0; }
        if (!(al > 0.05)) continue;
        // còn tín hiệu? (1) nhiễu cao tần sau khi chia α phải xấp xỉ nhiễu hàng tốt (theo √mức);
        // (2) nếu vùng có cấu trúc (cao tần tham chiếu >> nhiễu) thì phải tương quan với tham chiếu
        var nExp = 0, mm = 0;
        for (x = x0; x < x1; x++) { var fv2 = ff[x]; if (valid(fv2)) { nExp += fv2; mm++; } }
        nExp = mm ? (nRef * Math.sqrt(nExp / mm)) : 1;
        var rho = Math.sqrt(hyy / m) / al / Math.max(nExp, 1e-6);
        var wn = rho < 0.5 ? Math.max(0, (rho - 0.3) / 0.2) : rho > 2 ? Math.max(0, (3 - rho)) : 1;
        var struct = Math.sqrt(hxx / m) > 3 * nExp, wc = struct ? Math.max(0, Math.min(1, (corr - 0.3) / 0.3)) : 1;
        var wsig = wn * wc * Math.max(0, Math.min(1, (al - 0.25) / 0.2));
        A[k] = al; Bt[k] = be; Wt[k] = wsig;
      }
      // làm trơn hệ số theo dọc line (trung vị 5 cửa sổ)
      // cửa sổ thiếu dữ liệu: lấy hệ số của cửa sổ hợp lệ gần nhất (trọng số = 0), tránh kéo α về 0 ở mép vật thể
      var lastK = -1;
      for (k = 0; k < nw; k++) if (A[k] === A[k]) { if (lastK < 0) for (var q = 0; q < k; q++) { A[q] = A[k]; Bt[q] = Bt[k]; } else for (q = lastK + 1; q < k; q++) { var nearL = (q - lastK) <= (k - q); A[q] = nearL ? A[lastK] : A[k]; Bt[q] = nearL ? Bt[lastK] : Bt[k]; } lastK = k; }
      if (lastK < 0) { stats.push(0); continue; }
      for (q = lastK + 1; q < nw; q++) { A[q] = A[lastK]; Bt[q] = Bt[lastK]; }
      var As = R.runMed1(A, 5), Bs = R.runMed1(Bt, 5), Ws = R.runMed1(Wt, 5);
      for (k = 0; k < nw; k++) if (Wt[k] === 0) Ws[k] = 0;
      var wsum = 0, nval = 0;
      for (x = 0; x < W; x++) {
        if (valid(ff[x]) && rr[x] > 0 && rr[x] < VHI) nval++;
        var kk = x / step, k0 = Math.min(nw - 1, kk | 0), k1 = Math.min(nw - 1, k0 + 1), t = kk - k0;
        var al2 = As[k0] * (1 - t) + As[k1] * t, be2 = Bs[k0] * (1 - t) + Bs[k1] * t, w2 = Ws[k0] * (1 - t) + Ws[k1] * t;
        var rv2 = rr[x];
        if (w2 > 0 && al2 > 0.05 && rv2 > 0 && rv2 < VHI) { g[o + x] = w2 * ((rv2 - be2) / al2) + (1 - w2) * ff[x]; wsum += w2; }
      }
      if (nval > 50) stats.push(wsum / nval);
    }
  }
  /* 7. Khử sọc theo profile: trừ độ lệch cộng thêm biến đổi chậm dọc line (trung vị 151 điểm) */
  function bandDestripe(g, W, H, band) {
    var n = nb(H, band); if (n.U < 0 || n.B < 0) return;
    var U = n.U, B = n.B, span = B - U, d = new Float32Array(W), K = 75;
    for (var y = band.a; y <= band.b; y++) {
      var t = (y - U) / span, o = y * W, buf = [];
      for (var x = 0; x < W; x++) { var ref = (1 - t) * g[U * W + x] + t * g[B * W + x], v = g[o + x]; d[x] = (valid(ref) && valid(v)) ? v - ref : NaN; }
      // trung vị trượt bỏ NaN
      var dd = new Float32Array(W), win = new Float32Array(2 * K + 1);
      for (x = 0; x < W; x += 8) {
        var c = 0; for (var j = Math.max(0, x - K); j <= Math.min(W - 1, x + K); j++) if (d[j] === d[j]) win[c++] = d[j];
        dd[x] = c > 20 ? median(win, c) : 0;
      }
      for (x = 0; x < W; x++) { var k0 = (x >> 3) << 3, k1 = Math.min(W - 1, k0 + 8); k1 -= k1 % 8; var tt = k1 > k0 ? (x - k0) / (k1 - k0) : 0; var off = dd[k0] * (1 - tt) + dd[k1] * tt; if (g[o + x] > 0) g[o + x] -= off; }
    }
  }
  /* 8. Tự động (kết hợp) theo loại line */
  function bandAuto(g, W, H, band, ctx) {
    var k = band.line && band.line.kind;
    if (k === 'weak') return bandDestripe(g, W, H, band);
    if (k === 'gain') return bandGain(g, W, H, band, ctx);
    if (band.b - band.a + 1 >= 3) return bandTexture(g, W, H, band, ctx);
    return bandEdge(g, W, H, band);
  }


  /* Phân loại lại line theo phép thử "còn tín hiệu" của thuật toán hiệu chỉnh độ nhạy (chạy trên dải nhỏ quanh line) */
  function refineKinds(f, W, H, lines) {
    lines.forEach(function (l) {
      if (l.on === false) return;
      var tr = l.dir === 'v', L = tr ? W : H, M = tr ? H : W, a0 = Math.max(0, l.a - 4), b0 = Math.min(L - 1, l.b + 4), h = b0 - a0 + 1;
      if (l.a - 1 < 0 || l.b + 1 > L - 1) return;
      var sub = new Float32Array(h * M);
      for (var y = a0; y <= b0; y++) for (var x = 0; x < M; x++) sub[(y - a0) * M + x] = tr ? f[x * W + y] : f[y * W + x];
      var ctx = {}; bandGain(sub, M, h, {a: l.a - a0, b: Math.min(L - 1, l.b) - a0, line: l}, ctx);
      var st = ctx.gainStats || [], live = st.length ? st.reduce(function (p, q) { return p + q; }, 0) / st.length : 0;
      l.live = live;
      var dv = Math.abs(l.strength === l.strength && l.strength != null ? l.strength : 0);
      if (live >= 0.5) l.kind = dv < 0.03 ? 'weak' : 'gain'; else if (live < 0.2) l.kind = 'dead';
      else l.kind = dv < 0.03 ? 'weak' : 'gain';
    });
    return lines;
  }
  R.refineKinds = refineKinds;

  var ALGOS = [
    {id: 'auto', name: 'Tự động (kết hợp)', fn: bandAuto, desc: 'Theo loại line: lệch độ nhạy → hiệu chỉnh độ nhạy; mất tín hiệu → hướng cạnh + vân nhiễu; lệch nhẹ → khử sọc.'},
    {id: 'gain', name: 'Hiệu chỉnh độ nhạy', fn: bandGain, desc: 'Ước lượng hệ số và độ lệch của từng hàng lỗi so với hàng tốt bên cạnh rồi sửa ngược. Giữ chi tiết thật; chỗ mất tín hiệu dùng hướng cạnh.'},
    {id: 'linear', name: 'Nội suy tuyến tính', fn: bandLinear, desc: 'Nối thẳng hàng tốt trên và dưới theo chiều ngắn của vùng lỗi.'},
    {id: 'cubic', name: 'Nội suy bậc ba', fn: bandCubic, desc: 'Đa thức bậc ba qua 2 hàng mỗi bên, có kẹp để không vọt lố.'},
    {id: 'edge', name: 'Nội suy hướng cạnh', fn: bandEdge, desc: 'Tìm hướng nối hàng trên–dưới khớp nhất quanh từng điểm, nội suy theo hướng đó; mép nghiêng không bị bậc thang.'},
    {id: 'laplace', name: 'Khuếch tán (PDE)', fn: bandLaplace, desc: 'Giải phương trình Laplace trong vùng lỗi (lặp SOR). Rất trơn.'},
    {id: 'texture', name: 'Hướng cạnh + vân nhiễu', fn: bandTexture, desc: 'Như hướng cạnh, rồi thêm hạt nhiễu lấy từ hàng tốt đối xứng, chỉnh theo mức xám, để vùng sửa không bị trơn.'},
    {id: 'destripe', name: 'Khử sọc theo profile', fn: bandDestripe, desc: 'Trừ độ lệch biến đổi chậm dọc line. Chỉ hợp với line lệch nhẹ; không sửa được line chết.'}
  ];
  R.ALGOS = ALGOS;

  function runAlgo(id, f, W, H, lines, opt) {
    var A = ALGOS.find(function (a) { return a.id === id; }); if (!A) throw new Error('Không có thuật toán ' + id);
    var ctx = {opt: opt || {}};
    var mask = R.linesToMask(lines, W, H);
    ctx.maskT = mask; // dùng cho dải ngang; dải dọc thao tác trên ảnh chuyển vị
    var t0 = Date.now();
    var g = applyBands(f, W, H, lines, function (gg, w, h, band, c) {
      c.maskT = (w === W) ? mask : (c.maskTT || (c.maskTT = transposeU8(mask, W, H)));
      A.fn(gg, w, h, band, c);
    }, ctx);
    // ngoài vùng lỗi giữ nguyên tuyệt đối
    for (var i = 0; i < g.length; i++) if (!mask[i]) g[i] = f[i];
    return {g: g, ms: Date.now() - t0, gainStats: ctx.gainStats};
  }
  R.runAlgo = runAlgo;

  /* ---------------- chấm điểm ---------------- */
  function pixNoise(f, W, H, mask) { // nhiễu log theo hiệu ngang
    var v = []; for (var i = 0; i < 200000 && v.length < 40000; i++) {
      var k = (Math.random() * (W * H - 4)) | 0; if (mask && (mask[k] || mask[k + 3])) continue;
      var a = f[k], b = f[k + 3]; if (valid(a) && valid(b)) v.push(Math.log(a) - Math.log(b));
    }
    return v.length ? mad(Float32Array.from(v)) / Math.SQRT2 : 0.01;
  }
  function residual(g, W, H, lines, mask) {
    var out = [];
    lines.forEach(function (l) {
      if (l.on === false) return;
      var a = l.a0 != null ? l.a0 : l.a, b = l.b0 != null ? l.b0 : l.b;
      var st = R.lineStrength(g, W, H, l.dir, l.a, l.b, 0, null, true), nz = R.strengthNoise(g, W, H, l.dir, l.a, l.b, mask, true);
      if (st.n && nz === nz) out.push({id: l.id, dev: st.dev, sig: Math.abs(st.dev) / nz});
    });
    var sg = out.map(function (o) { return o.sig; });
    return {per: out, mean: sg.length ? sg.reduce(function (p, q) { return p + q; }, 0) / sg.length : NaN, max: sg.length ? Math.max.apply(null, sg) : NaN};
  }
  function noiseRatio(g, W, H, lines) { // độ nhám (sai phân bậc 2 dọc line, chuẩn hoá √mức) trong dải / ngoài dải
    var rs = [];
    lines.forEach(function (l) {
      if (l.on === false || l.dir !== 'h') return;
      function rough(y0, y1) {
        var v = []; for (var y = y0; y <= y1; y++) { if (y < 0 || y >= H) continue; var o = y * W; for (var x = 1; x < W - 1; x += 2) { var a = g[o + x - 1], b = g[o + x], c = g[o + x + 1]; if (valid(a) && valid(b) && valid(c)) v.push((a - 2 * b + c) / Math.sqrt(b)); } }
        return v.length > 200 ? mad(Float32Array.from(v)) : NaN;
      }
      var inn = rough(l.a, l.b), w = l.b - l.a + 1, out = median(Float32Array.from([rough(l.a - 3 - w, l.a - 3), rough(l.b + 3, l.b + 3 + w)].filter(function (x) { return x === x; })));
      if (inn === inn && out > 0) rs.push(inn / out);
    });
    return rs.length ? median(Float32Array.from(rs)) : NaN;
  }
  /* Tự thử: cấy line giả lên vùng ảnh tốt (cùng bề rộng các line thật), sửa, so với ảnh thật. Sai số theo đơn vị nhiễu điểm ảnh. */
  function selfTestBands(f, W, H, lines, mask, maxN) {
    var cands = [], L = H; maxN = maxN || 10;
    lines.filter(function (l) { return l.on !== false && l.dir === 'h'; }).forEach(function (l) {
      var w = l.b - l.a + 1;
      [w + 14, -(w + 14), 2 * w + 30, -(2 * w + 30)].forEach(function (o) {
        var a = l.a + o, b = l.b + o; if (a < 3 || b > L - 4) return;
        for (var y = a - 3; y <= b + 3; y++) if (mask[y * W] ) return;
        if (cands.some(function (c) { return a <= c.b + 4 && b >= c.a - 4; })) return;
        var nv = 0; for (var x = 0; x < W; x += 4) if (valid(f[a * W + x]) && valid(f[b * W + x])) nv++;
        if (nv < W / 4 * 0.15) return;
        cands.push({dir: 'h', a: a, b: b, w: w});
      });
    });
    return cands.slice(0, maxN);
  }

  /* Cấy chỉ thị giả: chấm tròn (thiếu kim loại, sáng hơn 10%) giữa dải thử và một vết nứt chéo cắt qua dải.
     P (tuỳ chọn): biến đổi sang ảnh phụ để cấy cùng vị trí vật lý. */
  function makeIndications(f, W, H, cands) {
    var spots = [], cracks = [];
    cands.forEach(function (c) {
      var w = c.b - c.a + 1, r = Math.max(1.2, Math.min(3.5, (w - 1) / 2)), yc = (c.a + c.b) / 2;
      for (var x = 120; x < W - 120; x += 260) {
        var ok = true; for (var j = -6; j <= 6 && ok; j++) for (var i = -6; i <= 6; i++) { var v = f[Math.round(yc + j) * W + x + i]; if (!valid(v)) { ok = false; break; } }
        if (ok) spots.push({x: x, y: yc, r: r});
      }
      for (var x2 = 250; x2 < W - 250; x2 += 520) {
        var ok2 = true; for (var j2 = c.a - 6; j2 <= c.b + 6 && ok2; j2++) for (var i2 = -10; i2 <= 22; i2++) { if (!valid(f[j2 * W + x2 + i2])) { ok2 = false; break; } }
        if (ok2) cracks.push({x0: x2, y0: c.a - 5, x1: x2 + 2 * (w + 10), y1: c.b + 5, a: c.a, b: c.b});
      }
    });
    return {spots: spots.slice(0, 60), cracks: cracks.slice(0, 20)};
  }
  var CONTRAST = 0.10;
  function inject(f, W, H, ind, P) {
    var g = Float32Array.from(f), cs = P ? Math.cos(P.th) : 1, sn = P ? Math.sin(P.th) : 0;
    function tf(x, y) { if (!P) return [x, y]; return [cs * (x - P.cx) - sn * (y - P.cy) + P.cx + P.dx, sn * (x - P.cx) + cs * (y - P.cy) + P.cy + P.dy]; }
    ind.spots.forEach(function (s) {
      var p = tf(s.x, s.y), R2 = s.r + 1.5;
      for (var y = Math.floor(p[1] - R2); y <= Math.ceil(p[1] + R2); y++) for (var x = Math.floor(p[0] - R2); x <= Math.ceil(p[0] + R2); x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        var d = Math.hypot(x - p[0], y - p[1]), wgt = d <= s.r ? 1 : d < s.r + 1 ? s.r + 1 - d : 0;
        if (wgt > 0 && g[y * W + x] > 0) g[y * W + x] *= 1 + CONTRAST * wgt;
      }
    });
    ind.cracks.forEach(function (c) {
      var p0 = tf(c.x0, c.y0), p1 = tf(c.x1, c.y1), L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      var x0 = Math.floor(Math.min(p0[0], p1[0]) - 3), x1 = Math.ceil(Math.max(p0[0], p1[0]) + 3), y0 = Math.floor(Math.min(p0[1], p1[1]) - 3), y1 = Math.ceil(Math.max(p0[1], p1[1]) + 3);
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        var t = ((x - p0[0]) * (p1[0] - p0[0]) + (y - p0[1]) * (p1[1] - p0[1])) / (L * L); if (t < 0 || t > 1) continue;
        var px = p0[0] + t * (p1[0] - p0[0]), py = p0[1] + t * (p1[1] - p0[1]), d = Math.hypot(x - px, y - py), wgt = d <= 0.8 ? 1 : d < 1.8 ? 1.8 - d : 0;
        if (wgt > 0 && g[y * W + x] > 0) g[y * W + x] *= 1 - CONTRAST * wgt;
      }
    });
    return g;
  }
  function lg(v) { return v > 0 ? Math.log(v) : NaN; }
  /* Tỉ lệ độ tương phản chỉ thị còn giữ được (kết quả so với ảnh thật có chỉ thị), trung bình các chỉ thị */
  function keepIndications(out, truth, W, H, ind) {
    function spotC(img, s) {
      var ci = 0, cn = 0, ri = 0, rn = 0;
      for (var y = Math.floor(s.y - s.r - 4); y <= Math.ceil(s.y + s.r + 4); y++) for (var x = Math.floor(s.x - s.r - 6); x <= Math.ceil(s.x + s.r + 6); x++) {
        var d = Math.hypot(x - s.x, y - s.y), v = lg(img[y * W + x]); if (v !== v) continue;
        if (d <= s.r * 0.8 + 0.3) { ci += v; cn++; } else if (Math.abs(y - s.y) <= s.r && d >= s.r + 2.5) { ri += v; rn++; }
      }
      return cn && rn ? ci / cn - ri / rn : NaN;
    }
    function crackC(img, c) {
      var on = 0, n1 = 0, off = 0, n2 = 0;
      for (var y = c.a; y <= c.b; y++) {
        var t = (y - c.y0) / (c.y1 - c.y0), x = c.x0 + t * (c.x1 - c.x0), xi = Math.round(x);
        var v = lg(img[y * W + xi]); if (v === v) { on += v; n1++; }
        [-5, 5].forEach(function (o) { var w = lg(img[y * W + xi + o]); if (w === w) { off += w; n2++; } });
      }
      return n1 && n2 ? on / n1 - off / n2 : NaN;
    }
    var ks = [], kc = [];
    ind.spots.forEach(function (s) { var a = spotC(out, s), b = spotC(truth, s); if (a === a && b === b && Math.abs(b) > 0.03) ks.push(a / b); });
    ind.cracks.forEach(function (c) { var a = crackC(out, c), b = crackC(truth, c); if (a === a && b === b && Math.abs(b) > 0.03) kc.push(a / b); });
    var m = function (a) { return a.length ? median(Float32Array.from(a)) : NaN; };
    return {spot: m(ks), crack: m(kc), nSpot: ks.length, nCrack: kc.length};
  }
  R.makeIndications = makeIndications; R.inject = inject; R.keepIndications = keepIndications;
  function selfTest(id, f, W, H, lines, mask, kind, cands, sigPix) {
    cands = cands || selfTestBands(f, W, H, lines, mask);
    if (!cands.length) return {err: NaN, n: 0};
    var ind = makeIndications(f, W, H, cands), fT = inject(f, W, H, ind);
    f = fT;
    var fc = Float32Array.from(f), syn = cands.map(function (c, i) { return {dir: 'h', a: c.a, b: c.b, a0: c.a, b0: c.b, id: 1000 + i, on: true, kind: kind}; });
    syn.forEach(function (c) {
      for (var y = c.a; y <= c.b; y++) for (var x = 0; x < W; x++) {
        var i = y * W + x, v = f[i]; if (!(v > 0)) continue;
        fc[i] = kind === 'dead' ? Math.min(v, 2000) * 0.2 + 600 : kind === 'gain' ? v * 0.75 + 80 : v * 1.02;
      }
    });
    if (kind !== 'given') R.classifyLines({W: W, H: H}, syn, fc);
    syn.forEach(function (c) { c.kind = c.kind || kind; });
    var r = runAlgo(id, fc, W, H, syn), se = 0, n = 0;
    syn.forEach(function (c) {
      for (var y = c.a; y <= c.b; y++) for (var x = 0; x < W; x++) { var i = y * W + x, t = f[i], o = r.g[i]; if (valid(t) && o > 0) { var e = Math.log(o) - Math.log(t); se += e * e; n++; } }
    });
    var kp = keepIndications(r.g, fT, W, H, ind);
    return {err: n ? Math.sqrt(se / n) / sigPix : NaN, n: syn.length, keep: kp, kinds: syn.map(function (s) { return s.kind; })};
  }
  function clamp01(v) { return v !== v || v == null ? 0 : v < 0 ? 0 : v > 1 ? 1 : v; }
  function evaluate(id, f, W, H, lines, opt) {
    opt = opt || {};
    var mask = R.linesToMask(lines, W, H), sigPix = opt.sigPix || pixNoise(f, W, H, mask);
    var r = runAlgo(id, f, W, H, lines);
    var res = residual(r.g, W, H, lines, mask), nr = noiseRatio(r.g, W, H, lines);
    var cands = selfTestBands(f, W, H, lines, mask, opt.maxTest || 10);
    var nDead = lines.filter(function (l) { return l.on !== false && l.kind === 'dead'; }).length, nAll = lines.filter(function (l) { return l.on !== false; }).length || 1;
    var tD = selfTest(id, f, W, H, lines, mask, 'dead', cands, sigPix), tG = selfTest(id, f, W, H, lines, mask, 'gain', cands, sigPix);
    var wd = nDead / nAll, st = (tD.err === tD.err ? tD.err : 0) * wd + (tG.err === tG.err ? tG.err : 0) * (1 - wd);
    var kS = mix(tD.keep && tD.keep.spot, tG.keep && tG.keep.spot, wd), kC = mix(tD.keep && tD.keep.crack, tG.keep && tG.keep.crack, wd);
    function mix(a, b, w) { a = a === a && a != null ? a : 0; b = b === b && b != null ? b : 0; return a * w + b * (1 - w); }
    var keepAvg = 0.5 * (clamp01(kS) + clamp01(kC));
    var score = st + 0.6 * Math.abs(Math.log2(nr === nr ? nr : 1)) + 0.15 * Math.max(0, Math.min(res.max === res.max ? res.max : 0, 60) - 3) + 1.5 * (1 - keepAvg);
    return {id: id, g: r.g, ms: r.ms, residual: res, noiseRatio: nr, testDead: tD.err, testGain: tG.err, keepSpot: kS, keepCrack: kC,
      keepDead: tD.keep, keepGain: tG.keep, nTest: cands.length, score: score, sigPix: sigPix};
  }
  R.pixNoise = pixNoise; R.residual = residual; R.noiseRatio = noiseRatio; R.selfTest = selfTest; R.selfTestBands = selfTestBands; R.evaluate = evaluate;

  /* ---------------- ghép nhiều ảnh ---------------- */
  function fft1(re, im, inv) {
    var n = re.length, i, j = 0, k;
    for (i = 1; i < n; i++) { var bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (var len = 2; len <= n; len <<= 1) {
      var ang = 2 * Math.PI / len * (inv ? 1 : -1), wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += len) {
        var cr = 1, ci = 0;
        for (k = 0; k < len / 2; k++) {
          var ar = re[i + k], ai = im[i + k], br = re[i + k + len / 2] * cr - im[i + k + len / 2] * ci, bi = re[i + k + len / 2] * ci + im[i + k + len / 2] * cr;
          re[i + k] = ar + br; im[i + k] = ai + bi; re[i + k + len / 2] = ar - br; im[i + k + len / 2] = ai - bi;
          var nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
        }
      }
    }
  }
  function fft2(re, im, N, inv) {
    var r = new Float64Array(N), c = new Float64Array(N), x, y;
    for (y = 0; y < N; y++) { for (x = 0; x < N; x++) { r[x] = re[y * N + x]; c[x] = im[y * N + x]; } fft1(r, c, inv); for (x = 0; x < N; x++) { re[y * N + x] = r[x]; im[y * N + x] = c[x]; } }
    for (x = 0; x < N; x++) { for (y = 0; y < N; y++) { r[y] = re[y * N + x]; c[y] = im[y * N + x]; } fft1(r, c, inv); for (y = 0; y < N; y++) { re[y * N + x] = r[y]; im[y * N + x] = c[y]; } }
  }
  /* Ảnh thu nhỏ (log, bỏ line lỗi) dùng để căn khớp */
  function down(f, W, H, mask, s) {
    var w = Math.floor(W / s), h = Math.floor(H / s), d = new Float32Array(w * h).fill(NaN);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var sm = 0, c = 0;
      for (var j = 0; j < s; j++) for (var i = 0; i < s; i++) { var k = (y * s + j) * W + x * s + i; if (mask && mask[k]) continue; var v = f[k]; if (v > VLO && v < VHI) { sm += Math.log(v); c++; } else if (v <= VLO) { c += 0; } }
      d[y * w + x] = c >= s * s / 3 ? sm / c : NaN;
    }
    return {d: d, w: w, h: h};
  }
  function fillMean(D) { var s = 0, c = 0; for (var i = 0; i < D.d.length; i++) if (D.d[i] === D.d[i]) { s += D.d[i]; c++; } var m = c ? s / c : 0, o = new Float32Array(D.d.length); for (i = 0; i < o.length; i++) o[i] = D.d[i] === D.d[i] ? D.d[i] - m + 1 : 0; return o; }
  function sampleBil(D, w, h, x, y) {
    if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return NaN;
    var x0 = x | 0, y0 = y | 0, x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1), tx = x - x0, ty = y - y0;
    var a = D[y0 * w + x0], b = D[y0 * w + x1], c = D[y1 * w + x0], d = D[y1 * w + x1];
    if (a !== a || b !== b || c !== c || d !== d) return NaN;
    return (a * (1 - tx) + b * tx) * (1 - ty) + (c * (1 - tx) + d * tx) * ty;
  }
  /* NCC giữa A và B biến đổi: pB = R(th)(pA - c) + c + (dx,dy) */
  function ncc(A, B, w, h, p, stepPx) {
    var cs = Math.cos(p.th), sn = Math.sin(p.th), cx = w / 2, cy = h / 2, sa = 0, sb = 0, saa = 0, sbb = 0, sab = 0, n = 0;
    for (var y = 0; y < h; y += stepPx) for (var x = 0; x < w; x += stepPx) {
      var a = A[y * w + x]; if (a !== a) continue;
      var xb = cs * (x - cx) - sn * (y - cy) + cx + p.dx, yb = sn * (x - cx) + cs * (y - cy) + cy + p.dy;
      var b = sampleBil(B, w, h, xb, yb); if (b !== b) continue;
      sa += a; sb += b; saa += a * a; sbb += b * b; sab += a * b; n++;
    }
    if (n < 200) return {v: -1, n: n};
    var va = saa / n - (sa / n) * (sa / n), vb = sbb / n - (sb / n) * (sb / n);
    return {v: (va > 0 && vb > 0) ? (sab / n - sa * sb / n / n) / Math.sqrt(va * vb) : -1, n: n};
  }
  /* Ảnh cho NCC: thông cao (log trừ trung bình cục bộ) để không phụ thuộc liều; nền cháy giữ NaN nhưng biên vật thể là đặc trưng mạnh */
  function hpForReg(D, dropEdge) {
    var w = D.w, h = D.h, o = new Float32Array(w * h), z = new Float32Array(w * h), t = new Float32Array(w * h);
    for (var i = 0; i < o.length; i++) z[i] = D.d[i] === D.d[i] ? D.d[i] : 0;
    // nền cháy = 0 sau log? dùng giá trị thấp cố định để biên vật thể vẫn có
    var r = 6, row = new Float32Array(Math.max(w, h)), out = new Float32Array(Math.max(w, h));
    for (var y = 0; y < h; y++) { for (var x = 0; x < w; x++) row[x] = z[y * w + x]; boxRow(row, 0, w, r, out); for (x = 0; x < w; x++) t[y * w + x] = out[x]; }
    for (x = 0; x < w; x++) { for (y = 0; y < h; y++) row[y] = t[y * w + x]; boxRow(row, 0, h, r, out); for (y = 0; y < h; y++) o[y * w + x] = z[y * w + x] - out[y]; }
    if (!dropEdge) return o;
    // bỏ điểm gần vùng cháy/không hợp lệ
    var vz = new Float32Array(w * h); for (i = 0; i < vz.length; i++) vz[i] = D.d[i] === D.d[i] ? 1 : 0;
    for (y = 0; y < h; y++) { for (x = 0; x < w; x++) row[x] = vz[y * w + x]; boxRow(row, 0, w, r + 1, out); for (x = 0; x < w; x++) t[y * w + x] = out[x]; }
    for (x = 0; x < w; x++) { for (y = 0; y < h; y++) row[y] = t[y * w + x]; boxRow(row, 0, h, r + 1, out); for (y = 0; y < h; y++) if (out[y] < 0.999) o[y * w + x] = NaN; }
    return o;
  }
  function register(fA, fB, W, H, mA, mB, log) {
    log = log || function () {};
    var s = 4, DA = down(fA, W, H, mA, s), DB = down(fB, W, H, mB, s), w = DA.w, h = DA.h;
    // quét góc: ở mức /8, với mỗi góc xoay B rồi tương quan pha; chọn góc có đỉnh cao nhất
    var s8 = 8, E1 = down(fA, W, H, mA, s8), E2 = down(fB, W, H, mB, s8), w8 = E1.w, h8 = E1.h, N8 = 1; while (N8 < Math.max(w8, h8)) N8 <<= 1;
    var e1 = fillMean(E1), e2 = fillMean(E2);
    function pc(Aimg, Bimg, ww, hh, N) {
      var ar = new Float64Array(N * N), ai = new Float64Array(N * N), br = new Float64Array(N * N), bi = new Float64Array(N * N);
      for (var y = 0; y < hh; y++) for (var x = 0; x < ww; x++) {
        var hw = (0.5 - 0.5 * Math.cos(2 * Math.PI * x / (ww - 1))) * (0.5 - 0.5 * Math.cos(2 * Math.PI * y / (hh - 1)));
        ar[y * N + x] = Aimg[y * ww + x] * hw; br[y * N + x] = Bimg[y * ww + x] * hw;
      }
      fft2(ar, ai, N, false); fft2(br, bi, N, false);
      for (var i = 0; i < N * N; i++) { var re = br[i] * ar[i] + bi[i] * ai[i], im = bi[i] * ar[i] - br[i] * ai[i], m = Math.hypot(re, im) + 1e-12; ar[i] = re / m; ai[i] = im / m; }
      fft2(ar, ai, N, true);
      var bv = -1, bx = 0, by = 0; for (i = 0; i < N * N; i++) if (ar[i] > bv) { bv = ar[i]; bx = i % N; by = (i / N) | 0; }
      if (bx > N / 2) bx -= N; if (by > N / 2) by -= N;
      return {dx: bx, dy: by, v: bv / (N * N)};
    }
    function rotImg(img, ww, hh, th) { // B'(p) = B(R(th)(p-c)+c): xoay để so trực tiếp với A
      var o = new Float32Array(ww * hh), cs = Math.cos(th), sn = Math.sin(th), cx = ww / 2, cy = hh / 2;
      for (var y = 0; y < hh; y++) for (var x = 0; x < ww; x++) { var v = sampleBil(img, ww, hh, cs * (x - cx) - sn * (y - cy) + cx, sn * (x - cx) + cs * (y - cy) + cy); o[y * ww + x] = v === v ? v : 0; }
      return o;
    }
    // v1.2: ảnh 2 có thể chụp với tấm xoay 90° / 180° / 270° -> quét quanh cả 4 góc gốc (bước 2°), rồi mịn bước 1°
    var bases = [0, 180, 90, 270], scan = [], seen = {};
    function tryAng(dgv) { var k = Math.round(dgv * 10); if (seen[k]) return; seen[k] = 1; var th = dgv * Math.PI / 180, r = pc(e1, rotImg(e2, w8, h8, th), w8, h8, N8); r.th = th; r.deg = dgv; scan.push(r); }
    bases.forEach(function (b0) { for (var dg = -10; dg <= 10; dg += 2) tryAng(b0 + dg); });
    scan.sort(function (u, v) { return v.v - u.v; });
    var dBest = scan[0].deg; for (var dd = -2; dd <= 2; dd++) tryAng(dBest + dd);
    scan.sort(function (u, v) { return v.v - u.v; });
    var other = scan.find(function (q) { return Math.abs(((q.deg - scan[0].deg + 540) % 360) - 180) > 20; });
    log('Quét góc (cả 0/90/180/270°): tốt nhất ' + (((scan[0].deg % 360) + 360) % 360).toFixed(0) + '° (đỉnh ' + scan[0].v.toFixed(3) + ')' + (other ? ', hướng khác tốt nhất ' + (((other.deg % 360) + 360) % 360).toFixed(0) + '° (' + other.v.toFixed(3) + ')' : ''));
    var th0 = scan[0].th;
    // tương quan pha ở mức /4 với góc đã chọn
    var a0 = fillMean(DA), b0r = rotImg(fillMean(DB), w, h, th0), N = 1; while (N < Math.max(w, h)) N <<= 1;
    var pcr = pc(a0, b0r, w, h, N), bx = pcr.dx, by = pcr.dy;
    // dịch tìm được trên ảnh B đã xoay quanh tâm: pB = R(th0)(pA + d - c) + c => dạng pB = R(p-c)+c+d'
    var cs0 = Math.cos(th0), sn0 = Math.sin(th0);
    var p = {dx: cs0 * bx - sn0 * by, dy: sn0 * bx + cs0 * by, th: th0};
    // tinh chỉnh (dx,dy,θ) bằng NCC trên ảnh thông cao, từ thô tới mịn
    var HA = hpForReg(DA), HB = hpForReg(DB);
    for (var i = 0; i < HA.length; i++) { if (DA.d[i] !== DA.d[i]) HA[i] = NaN; if (DB.d[i] !== DB.d[i]) HB[i] = NaN; }
    function search(A, B, ww, hh, p0, steps, st) {
      var best = {p: p0, v: ncc(A, B, ww, hh, p0, st).v};
      steps.forEach(function (S) {
        var improved = true, guard = 0;
        while (improved && guard++ < 40) {
          improved = false;
          [[S.d, 0, 0], [-S.d, 0, 0], [0, S.d, 0], [0, -S.d, 0], [0, 0, S.t], [0, 0, -S.t]].forEach(function (q) {
            var pp = {dx: best.p.dx + q[0], dy: best.p.dy + q[1], th: best.p.th + q[2]}, v = ncc(A, B, ww, hh, pp, st).v;
            if (v > best.v + 1e-6) { best = {p: pp, v: v}; improved = true; }
          });
        }
      });
      return best;
    }
    // thử vài góc ban đầu (phase correlation không đo được góc)
    var cand = [], b1;
    [-0.01, 0, 0.01].forEach(function (dth) { var q = search(HA, HB, w, h, {dx: p.dx, dy: p.dy, th: p.th + dth}, [{d: 2, t: 0.005}], 2); cand.push(q); });
    cand.sort(function (u, v) { return v.v - u.v; }); b1 = cand[0];
    b1 = search(HA, HB, w, h, b1.p, [{d: 1, t: 0.005}, {d: 0.5, t: 0.002}, {d: 0.25, t: 0.001}], 1);
    log('Căn khớp thô: dx ' + (b1.p.dx * s).toFixed(1) + ' dy ' + (b1.p.dy * s).toFixed(1) + ' θ ' + (b1.p.th * 180 / Math.PI).toFixed(2) + '° NCC ' + b1.v.toFixed(3));
    // mức /2
    var s2 = 2, DA2 = down(fA, W, H, mA, s2), DB2 = down(fB, W, H, mB, s2), HA2 = hpForReg(DA2), HB2 = hpForReg(DB2);
    for (i = 0; i < HA2.length; i++) { if (DA2.d[i] !== DA2.d[i]) HA2[i] = NaN; if (DB2.d[i] !== DB2.d[i]) HB2[i] = NaN; }
    var pc = {dx: b1.p.dx * s / s2, dy: b1.p.dy * s / s2, th: b1.p.th};
    var b2 = search(HA2, HB2, DA2.w, DA2.h, pc, [{d: 0.5, t: 0.001}, {d: 0.25, t: 0.0005}, {d: 0.1, t: 0.0002}], 2);
    // quy đổi về toạ độ ảnh gốc: tâm ảnh thu nhỏ ≈ tâm ảnh gốc / s2
    var cxF = DA2.w / 2 * s2, cyF = DA2.h / 2 * s2;
    // quy đổi về toạ độ đầy đủ quanh tâm ảnh gốc
    var cx2 = DA2.w / 2, cy2 = DA2.h / 2, c1x = W / 2, c1y = H / 2, cs0 = Math.cos(b2.p.th), sn0 = Math.sin(b2.p.th);
    var ux = s2 * cx2 - c1x, uy = s2 * cy2 - c1y;
    var pf = {th: b2.p.th, dx: s2 * b2.p.dx + ux - (cs0 * ux - sn0 * uy), dy: s2 * b2.p.dy + uy - (sn0 * ux + cs0 * uy)};
    // mức đầy đủ: khớp trên các điểm mép có gradient mạnh, chưa cháy (sai lệch log sau khi chỉnh mức xám hằng số)
    var pts = [];
    for (var yy = 4; yy < H - 4; yy += 2) for (var xx = 4; xx < W - 4; xx += 2) {
      var k0 = yy * W + xx; if (mA[k0]) continue; var v0 = fA[k0]; if (!(v0 > 2 * VLO && v0 < VHI)) continue;
      var gx = fA[k0 + 2] - fA[k0 - 2], gy = fA[k0 + 2 * W] - fA[k0 - 2 * W];
      if (!(fA[k0 + 2] > VLO && fA[k0 - 2] > VLO && fA[k0 + 2 * W] > VLO && fA[k0 - 2 * W] > VLO)) continue;
      if (Math.hypot(gx, gy) > 0.12 * v0) pts.push(xx, yy, Math.log(v0));
    }
    if (pts.length > 3 * 60000) { var keep = [], stp = Math.ceil(pts.length / 3 / 60000); for (var q = 0; q < pts.length; q += 3 * stp) keep.push(pts[q], pts[q + 1], pts[q + 2]); pts = keep; }
    var LB = new Float32Array(W * H); for (i = 0; i < LB.length; i++) { var vb = fB[i]; LB[i] = (vb > 2 * VLO && vb < VHI && !mB[i]) ? Math.log(vb) : NaN; }
    function edgeCost(p) {
      var cs = Math.cos(p.th), sn = Math.sin(p.th), d = [], n = 0;
      for (var j = 0; j < pts.length; j += 3) {
        var x = pts[j], y = pts[j + 1], xb = cs * (x - c1x) - sn * (y - c1y) + c1x + p.dx, yb = sn * (x - c1x) + cs * (y - c1y) + c1y + p.dy;
        var bv = sampleBil(LB, W, H, xb, yb); if (bv !== bv) continue; d.push(pts[j + 2] - bv);
      }
      if (d.length < 300) return Infinity;
      var fa = Float32Array.from(d), m = median(fa), se = 0; for (j = 0; j < fa.length; j++) { var e = fa[j] - m; e = e > 0.3 ? 0.3 : e < -0.3 ? -0.3 : e; se += e * e; }
      return se / fa.length;
    }
    var best3 = {p: pf, v: edgeCost(pf)}, nEdge = pts.length / 3;
    [{d: 1, t: 0.0004}, {d: 0.5, t: 0.0002}, {d: 0.25, t: 0.0001}, {d: 0.125, t: 0.00005}].forEach(function (S2) {
      var improved = true, guard = 0;
      while (improved && guard++ < 30) {
        improved = false;
        [[S2.d, 0, 0], [-S2.d, 0, 0], [0, S2.d, 0], [0, -S2.d, 0], [0, 0, S2.t], [0, 0, -S2.t]].forEach(function (q2) {
          var pp = {dx: best3.p.dx + q2[0], dy: best3.p.dy + q2[1], th: best3.p.th + q2[2]}, v = edgeCost(pp);
          if (v < best3.v - 1e-9) { best3 = {p: pp, v: v}; improved = true; }
        });
      }
    });
    var b3 = {p: best3.p, v: b2.v, edge: Math.sqrt(best3.v), nEdge: nEdge};
    var P = {dx: b3.p.dx, dy: b3.p.dy, th: b3.p.th, cx: c1x, cy: c1y, ncc: b3.v, nccCoarse: b1.v, edgeRms: b3.edge, nEdge: b3.nEdge};
    P.rot90 = ((Math.round(P.th / (Math.PI / 2)) * 90) % 360 + 360) % 360; P.thRes = P.th - Math.round(P.th / (Math.PI / 2)) * Math.PI / 2;
    // phần chồng lấp (theo điểm hợp lệ của A rơi vào B)
    var nIn = 0, nAll = 0, cs3 = Math.cos(P.th), sn3 = Math.sin(P.th);
    for (yy = 0; yy < H; yy += 8) for (xx = 0; xx < W; xx += 8) { if (!valid(fA[yy * W + xx])) continue; nAll++;
      var xb = cs3 * (xx - c1x) - sn3 * (yy - c1y) + c1x + P.dx, yb = sn3 * (xx - c1x) + cs3 * (yy - c1y) + c1y + P.dy; if (xb >= 2 && yb >= 2 && xb < W - 3 && yb < H - 3) nIn++; }
    P.overlap = nAll ? nIn / nAll : 0;
    log('Căn khớp mịn (' + b3.nEdge + ' điểm mép): dx ' + P.dx.toFixed(2) + ' dy ' + P.dy.toFixed(2) + ' θ ' + (P.th * 180 / Math.PI).toFixed(3) + '°, sai lệch mép ' + (P.edgeRms * 100).toFixed(1) + '%');
    return P;
  }
  R.register = register;

  function cubicW(t) { var a = -0.5, x = Math.abs(t); return x <= 1 ? (a + 2) * x * x * x - (a + 3) * x * x + 1 : x < 2 ? a * x * x * x - 5 * a * x * x + 8 * a * x - 4 * a : 0; }
  /* Biến đổi ảnh B về khung A (bicubic). Trả về giá trị và mặt nạ (1 = không dùng được). */
  function warp(fB, mB, W, H, P) {
    var out = new Float32Array(W * H), om = new Uint8Array(W * H), cs = Math.cos(P.th), sn = Math.sin(P.th), wx = [0, 0, 0, 0], wy = [0, 0, 0, 0];
    // toạ độ ảnh gốc: pB = R(th)(pA - c) + c + (dx,dy); c theo pixel tâm (mức /2 nhân 2) -> dịch nửa pixel
    var cx = P.cx, cy = P.cy;
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var k = y * W + x, xb = cs * (x - cx) - sn * (y - cy) + cx + P.dx, yb = sn * (x - cx) + cs * (y - cy) + cy + P.dy;
      var x0 = Math.floor(xb), y0 = Math.floor(yb);
      if (x0 < 1 || y0 < 1 || x0 > W - 3 || y0 > H - 3) { om[k] = 2; continue; }
      var tx = xb - x0, ty = yb - y0, s = 0, bad = 0;
      for (var j = 0; j < 4; j++) { wx[j] = cubicW(tx - (j - 1)); wy[j] = cubicW(ty - (j - 1)); }
      for (j = 0; j < 4; j++) { var o = (y0 - 1 + j) * W + x0 - 1; for (var i = 0; i < 4; i++) { if (mB[o + i] && Math.abs(i - 1 - tx) < 2 && Math.abs(j - 1 - ty) < 2) bad = 1; s += wy[j] * wx[i] * fB[o + i]; } }
      out[k] = s < 0 ? 0 : s; om[k] = bad;
    }
    return {f: out, m: om};
  }
  /* Khớp mức xám: log A - log B' = mặt bậc hai (bình phương nhỏ nhất, loại ngoại lai 2 lượt) */
  function matchGain(fA, mA, Bw, W, H) {
    var X = [], Y = [];
    for (var y = 2; y < H; y += 6) for (var x = 2; x < W; x += 6) {
      var k = y * W + x; if (mA[k] || Bw.m[k]) continue; var a = fA[k], b = Bw.f[k]; if (!(valid(a) && valid(b))) continue;
      var u = x / W - 0.5, v = y / H - 0.5; X.push([1, u, v, u * u, u * v, v * v]); Y.push(Math.log(a) - Math.log(b));
    }
    if (Y.length < 50) return {c: [0, 0, 0, 0, 0, 0], n: Y.length, rms: NaN};
    var c = [0, 0, 0, 0, 0, 0], keep = Y.map(function () { return true; }), rms = 0;
    for (var pass = 0; pass < 3; pass++) {
      var M = [], b6 = [0, 0, 0, 0, 0, 0]; for (var i = 0; i < 6; i++) M.push([0, 0, 0, 0, 0, 0]);
      for (var n = 0; n < Y.length; n++) { if (!keep[n]) continue; var r = X[n]; for (i = 0; i < 6; i++) { b6[i] += r[i] * Y[n]; for (var j = 0; j < 6; j++) M[i][j] += r[i] * r[j]; } }
      c = solve(M, b6);
      var res = Y.map(function (yy, q) { var r2 = X[q]; return yy - (c[0] * r2[0] + c[1] * r2[1] + c[2] * r2[2] + c[3] * r2[3] + c[4] * r2[4] + c[5] * r2[5]); });
      var sg = mad(Float32Array.from(res.filter(function (_, q) { return keep[q]; })));
      rms = sg; keep = res.map(function (e) { return Math.abs(e) < 3 * sg; });
    }
    return {c: c, n: Y.length, rms: rms};
  }
  function solve(M, b) {
    var n = b.length, A = M.map(function (r, i) { return r.concat([b[i]]); });
    for (var i = 0; i < n; i++) {
      var p = i; for (var k = i + 1; k < n; k++) if (Math.abs(A[k][i]) > Math.abs(A[p][i])) p = k;
      var t = A[i]; A[i] = A[p]; A[p] = t; if (Math.abs(A[i][i]) < 1e-12) continue;
      for (k = 0; k < n; k++) if (k !== i) { var f = A[k][i] / A[i][i]; for (var j = i; j <= n; j++) A[k][j] -= f * A[i][j]; }
    }
    return A.map(function (r, i) { return Math.abs(r[i]) > 1e-12 ? r[n] / r[i] : 0; });
  }
  function applyGain(Bw, c, W, H) {
    for (var y = 0; y < H; y++) { var v = y / H - 0.5; for (var x = 0; x < W; x++) { var u = x / W - 0.5, k = y * W + x; Bw.f[k] *= Math.exp(c[0] + c[1] * u + c[2] * v + c[3] * u * u + c[4] * u * v + c[5] * v * v); } }
  }

  /* Ghép: A là ảnh chính; others = [{f, m (mặt nạ line lỗi trong khung riêng), P}]. mode: replace | average | median.
     fallbackId: thuật toán 1 ảnh cho chỗ mọi ảnh đều lỗi. */
  function fuse(fA, W, H, linesA, others, mode, fallbackId, log) {
    log = log || function () {};
    var t0 = Date.now(), mA = R.linesToMask(linesA, W, H);
    var Ws = others.map(function (o, idx) {
      var bw = warp(o.f, o.m, W, H, o.P);
      // v1.2.1: quy thang mức xám đơn điệu trước (khác thời gian chụp -> quan hệ phi tuyến trên ảnh âm bản), sau đó mặt bậc hai
      var tm = R.toneMap ? R.toneMap(fA, mA, bw.f, bw.m, W * H) : null;
      if (tm) { for (var ti = 0; ti < bw.f.length; ti++) { var tv = bw.f[ti]; if (tv > 0) bw.f[ti] = Math.exp(tm.map(Math.log(tv))); } log('Ảnh phụ ' + (idx + 1) + ': quy thang mức xám (sai số ' + (tm.rms * 100).toFixed(2) + '%)'); }
      var mg = matchGain(fA, mA, bw, W, H);
      applyGain(bw, mg.c, W, H);
      log('Ảnh phụ ' + (idx + 1) + ': hệ số mức xám tại tâm ×' + Math.exp(mg.c[0]).toFixed(3) + ', sai lệch còn lại ' + (mg.rms * 100).toFixed(2) + '%');
      bw.gain = mg; return bw;
    });
    var opts = arguments[8] || {}, nExt = 0;
    /* Nới vùng lấp: hàng sát line trên ảnh chính còn lệch so với ảnh phụ (ảnh hưởng một phần của line) thì lấp luôn, tối đa 6 hàng mỗi bên */
    if (opts.extend !== false && Ws.length) {
      var bw0 = Ws[0], rbuf = new Float32Array(W);
      var rowDev = function (y) { if (y < 0 || y >= H) return NaN; var c = 0; for (var x = 0; x < W; x += 2) { var k = y * W + x; if (bw0.m[k]) continue; var a = fA[k], b = bw0.f[k]; if (valid(a) && valid(b)) rbuf[c++] = Math.log(a / b); } return c > 80 ? median(rbuf, c) : NaN; };
      var hl = linesA.filter(function (l) { return l.on !== false && l.dir === 'h'; });
      var near = function (y) { return hl.some(function (l) { return y >= l.a - 8 && y <= l.b + 8; }); };
      var smp = []; for (var yy = 4; yy < H - 4; yy += 5) if (!near(yy)) { var dv = rowDev(yy); if (dv === dv) smp.push(dv - rowDev(yy + 3)); }
      var sgr = smp.length > 20 ? mad(Float32Array.from(smp)) / Math.SQRT2 : 0.003, thrE = Math.max(4 * sgr, 0.005);
      linesA = linesA.map(function (l) {
        if (l.on === false || l.dir !== 'h') return l;
        var rf = []; for (var q = 7; q <= 12; q++) { var u = rowDev(l.a - q), w = rowDev(l.b + q); if (u === u) rf.push(u); if (w === w) rf.push(w); }
        if (rf.length < 3) return l;
        var ref = median(Float32Array.from(rf)), a = l.a, b = l.b, n = 0;
        while (n < 6 && a - 1 >= 0) { var d = rowDev(a - 1); if (!(Math.abs(d - ref) > thrE)) break; a--; n++; }
        n = 0; while (n < 6 && b + 1 < H) { var d2 = rowDev(b + 1); if (!(Math.abs(d2 - ref) > thrE)) break; b++; n++; }
        if (a !== l.a || b !== l.b) { nExt += (l.a - a) + (b - l.b); return Object.assign({}, l, {a: a, b: b}); }
        return l;
      });
      if (nExt) { mA = R.linesToMask(linesA, W, H); log('Nới vùng lấp thêm ' + nExt + ' hàng (hàng sát line trên ảnh chính lệch so với ảnh phụ > ' + (thrE * 100).toFixed(1) + '%)'); }
    }
    var fb = R.runAlgo(fallbackId || 'auto', fA, W, H, linesA).g;
    var out = Float32Array.from(fA), src = new Uint8Array(W * H); // 0 = A, 1 = ảnh phụ, 2 = nội suy, 3 = trung bình
    // hiệu chỉnh mép theo từng dải: δ(x) = A - B' ở hàng sát dải, làm trơn dọc line
    function bandOffset(bw, l) {
      var res = {top: null, bot: null};
      if (l.dir === 'v') {
        [['top', l.a - 3, l.a - 1], ['bot', l.b + 1, l.b + 3]].forEach(function (q) {
          if (q[1] < 0 || q[2] >= W) return;
          var d = new Float32Array(H), c = new Float32Array(H);
          for (var y = 0; y < H; y++) for (var x = q[1]; x <= q[2]; x++) { var k = y * W + x; if (mA[k] || bw.m[k]) continue; var a = fA[k], b = bw.f[k]; if (valid(a) && valid(b)) { d[y] += a - b; c[y]++; } }
          var sd = new Float32Array(H), sc = new Float32Array(H); boxRow(d, 0, H, 20, sd); boxRow(c, 0, H, 20, sc);
          var o = new Float32Array(H); for (var y2 = 0; y2 < H; y2++) o[y2] = sc[y2] > 0.05 ? sd[y2] / sc[y2] : 0;
          res[q[0]] = o;
        });
        res.v = true; return res;
      }
      if (l.dir !== 'h') return res;
      [['top', l.a - 3, l.a - 1], ['bot', l.b + 1, l.b + 3]].forEach(function (q) {
        if (q[1] < 0 || q[2] >= H) return;
        var d = new Float32Array(W), c = new Float32Array(W);
        for (var y = q[1]; y <= q[2]; y++) for (var x = 0; x < W; x++) { var k = y * W + x; if (mA[k] || bw.m[k]) continue; var a = fA[k], b = bw.f[k]; if (valid(a) && valid(b)) { d[x] += a - b; c[x]++; } }
        var sd = new Float32Array(W), sc = new Float32Array(W); boxRow(d, 0, W, 20, sd); boxRow(c, 0, W, 20, sc);
        var o = new Float32Array(W); for (var x2 = 0; x2 < W; x2++) o[x2] = sc[x2] > 0.05 ? sd[x2] / sc[x2] : 0;
        res[q[0]] = o;
      });
      return res;
    }
    var offs = Ws.map(function (bw) { return linesA.map(function (l) { return l.on === false ? null : bandOffset(bw, l); }); });
    /* Tinh chỉnh căn khớp cục bộ theo từng dải ngang: thử dịch ảnh phụ ±1,5 px theo chiều vuông góc line,
       chọn độ dịch làm các hàng hai bên dải khớp nhất (sau khi trừ độ lệch mức xám cục bộ); lấp dải bằng dữ liệu đã dịch */
    var BF = linesA.map(function () { return null; }), locLog = [];
    function bicub(f, x, y) {
      var x0 = Math.floor(x), y0 = Math.floor(y); if (x0 < 1 || y0 < 1 || x0 > W - 3 || y0 > H - 3) return NaN;
      var tx = x - x0, ty = y - y0, s2 = 0, wx0 = cubicW(tx + 1), wx1 = cubicW(tx), wx2 = cubicW(tx - 1), wx3 = cubicW(tx - 2);
      for (var j = 0; j < 4; j++) { var o = (y0 - 1 + j) * W + x0 - 1, wy = cubicW(ty - (j - 1)); s2 += wy * (wx0 * f[o] + wx1 * f[o + 1] + wx2 * f[o + 2] + wx3 * f[o + 3]); }
      return s2;
    }
    function rowB(j, y, ddy, step) {
      var o = others[j], P = o.P, cs = Math.cos(P.th), sn = Math.sin(P.th), c = Ws[j].gain.c, r = new Float32Array(W).fill(NaN), v = y / H - 0.5;
      for (var x = 0; x < W; x += step) {
        var xb = cs * (x - P.cx) - sn * (y - P.cy) + P.cx + P.dx, yb = sn * (x - P.cx) + cs * (y - P.cy) + P.cy + P.dy + ddy, val = bicub(o.f, xb, yb);
        if (val === val) { var u = x / W - 0.5; r[x] = Math.max(0, val) * Math.exp(c[0] + c[1] * u + c[2] * v + c[3] * u * u + c[4] * u * v + c[5] * v * v); }
      }
      return r;
    }
    if (opts.local === true) linesA.forEach(function (l, li) {
      if (l.on === false || l.dir !== 'h' || l.a < 7 || l.b > H - 8) return;
      BF[li] = Ws.map(function (bw, j) {
        var rows = []; for (var y = l.a - 6; y <= l.b + 6; y++) if ((y < l.a || y > l.b) && !mA[y * W]) rows.push(y);
        if (rows.length < 6) return null;
        var buf = new Float32Array(W * rows.length);
        var cost = function (ddy) {
          var n = 0; rows.forEach(function (y) { var rb = rowB(j, y, ddy, 3); for (var x = 0; x < W; x += 3) { var a = fA[y * W + x], b = rb[x]; if (valid(a) && valid(b) && !bw.m[y * W + x]) buf[n++] = Math.log(a / b); } });
          if (n < 200) return Infinity;
          // độ lệch cục bộ theo từng đoạn 128 px rồi lấy độ phân tán
          var m = median(buf, n), d = new Float32Array(n); for (var q = 0; q < n; q++) d[q] = Math.abs(buf[q] - m); return median(d, n);
        };
        var best = 0, bc = cost(0), c0 = bc;
        for (var dd = -1.5; dd <= 1.5001; dd += 0.25) { if (dd === 0) continue; var cc = cost(dd); if (cc < bc) { bc = cc; best = dd; } }
        if (!(bc < c0 * 0.98)) best = 0;
        // dữ liệu đã dịch cho các hàng a-3..b+3 + độ lệch mép
        var rr = {}; for (var y2 = l.a - 3; y2 <= l.b + 3; y2++) rr[y2] = rowB(j, y2, best, 1);
        function edge(y0, y1) {
          var d = new Float32Array(W), c = new Float32Array(W);
          for (var y = y0; y <= y1; y++) for (var x = 0; x < W; x++) { var k = y * W + x; if (mA[k] || bw.m[k]) continue; var a = fA[k], b = rr[y][x]; if (valid(a) && valid(b)) { d[x] += a - b; c[x]++; } }
          var sd = new Float32Array(W), sc = new Float32Array(W); boxRow(d, 0, W, 20, sd); boxRow(c, 0, W, 20, sc);
          var o = new Float32Array(W); for (var x2 = 0; x2 < W; x2++) o[x2] = sc[x2] > 0.05 ? sd[x2] / sc[x2] : 0; return o;
        }
        var top = edge(l.a - 3, l.a - 1), bot = edge(l.b + 1, l.b + 3), outRows = [];
        for (var y3 = l.a; y3 <= l.b; y3++) { var t = (y3 - (l.a - 1)) / (l.b - l.a + 2), r3 = rr[y3], o3 = new Float32Array(W); for (var x3 = 0; x3 < W; x3++) o3[x3] = r3[x3] === r3[x3] ? r3[x3] + (1 - t) * top[x3] + t * bot[x3] : NaN; outRows.push(o3); }
        if (best) locLog.push((l.a) + '–' + (l.b) + ': ' + (best > 0 ? '+' : '') + best.toFixed(2) + ' px');
        return {ddy: best, rows: outRows};
      });
    });
    if (locLog.length) log('Căn khớp cục bộ theo line (dịch thêm): ' + locLog.join(', '));
    var fillB = new Float32Array(Ws.length);
    var nBad = 0, nFromB = 0, nFb = 0, nAvg = 0;
    // giá trị ảnh phụ j tại điểm k (có hiệu chỉnh mép nếu thuộc dải ngang li)
    function valB(j, k, li, y) {
      var v = Ws[j].f[k];
      if (li >= 0) {
        var l = linesA[li], o = offs[j][li];
        if (o && (o.top || o.bot)) {
          var x = k % W, t = (y - (l.a - 1)) / (l.b - l.a + 2);
          if (o.top && o.bot) v += (1 - t) * o.top[x] + t * o.bot[x]; else v += o.top ? o.top[x] : o.bot[x];
        }
      }
      return v;
    }
    var rowLine = new Int32Array(H).fill(-1), colLine = new Int32Array(W).fill(-1);
    linesA.forEach(function (l, i) { if (l.on !== false && l.dir === 'h') for (var y = l.a; y <= Math.min(H - 1, l.b); y++) rowLine[y] = i; if (l.on !== false && l.dir === 'v') for (var x = l.a; x <= Math.min(W - 1, l.b); x++) colLine[x] = i; });
    function valBv(j, k, ci, y) { var v = Ws[j].f[k], l = linesA[ci], o = offs[j][ci]; if (o && (o.top || o.bot)) { var x = k % W, t = (x - (l.a - 1)) / (l.b - l.a + 2); if (o.top && o.bot) v += (1 - t) * o.top[y] + t * o.bot[y]; else v += o.top ? o.top[y] : o.bot[y]; } return v; }
    var vals = new Float32Array(Ws.length + 1);
    for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) {
      var k = y * W + x, li = rowLine[y];
      if (mA[k]) {
        nBad++;
        var c = 0;
        for (var j = 0; j < Ws.length; j++) {
          if (Ws[j].m[k]) continue;
          var bv = Ws[j].f[k];
          // ảnh phụ cháy/bão hoà ở đây trong khi ảnh chính quanh đó còn dữ liệu -> không dùng
          if (!valid(bv) && li >= 0) { var l0 = linesA[li], yu = l0.a - 1, yd = l0.b + 1, xx = k % W;
            var au = yu >= 0 ? fA[yu * W + xx] : 0, ad = yd < H ? fA[yd * W + xx] : 0; if (valid(au) || valid(ad)) continue; }
          var bf = li >= 0 && BF[li] && BF[li][j];
          if (bf) { var vv = bf.rows[y - linesA[li].a][k % W]; if (vv === vv) { vals[c++] = vv; continue; } }
          if (li < 0 && colLine[k % W] >= 0) { vals[c++] = valBv(j, k, colLine[k % W], y); continue; }
          vals[c++] = valB(j, k, li, y);
        }
        if (c) { out[k] = c === 1 ? vals[0] : (mode === 'median' ? median(vals, c) : avg(vals, c)); src[k] = 1; nFromB++; }
        else { out[k] = fb[k]; src[k] = 2; nFb++; }
      } else if (mode !== 'replace') {
        var c2 = 0; vals[c2++] = fA[k];
        if (valid(fA[k])) for (j = 0; j < Ws.length; j++) if (!Ws[j].m[k] && valid(Ws[j].f[k])) vals[c2++] = Ws[j].f[k];
        if (c2 > 1) { out[k] = mode === 'median' && c2 > 2 ? median(vals, c2) : avg(vals, c2); src[k] = 3; nAvg++; }
      }
    }
    function avg(v, c) { var s = 0; for (var i = 0; i < c; i++) s += v[i]; return s / c; }
    /* Bù hạt nhiễu: phần lấy từ ảnh phụ bị nội suy (căn khớp) làm mịn; thêm nhiễu ngẫu nhiên vừa đủ để độ nhám bằng hai bên */
    if (opts.noise !== false) {
      var seed = 12345, rnd = function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      var gauss = function () { var u = rnd() || 1e-9, v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
      var rough2 = function (img, y0, y1, only) { var v = []; for (var y = y0; y <= y1; y++) { if (y < 0 || y >= H) continue; var o = y * W; for (var x = 1; x < W - 1; x += 2) { if (only && src[o + x] !== 1) continue; var a = img[o + x - 1], b = img[o + x], c = img[o + x + 1]; if (valid(a) && valid(b) && valid(c)) v.push((a - 2 * b + c) / Math.sqrt(b)); } } return v.length > 200 ? mad(Float32Array.from(v)) : NaN; };
      linesA.forEach(function (l) {
        if (l.on === false || l.dir !== 'h') return;
        var w = l.b - l.a + 1, sin = rough2(out, l.a, l.b, true), so = median(Float32Array.from([rough2(out, l.a - 4 - w, l.a - 4), rough2(out, l.b + 4, l.b + 4 + w)].filter(function (x) { return x === x; })));
        if (!(sin > 0 && so > 0) || sin >= 0.95 * so) return;
        var add = Math.sqrt(so * so - sin * sin) / Math.sqrt(6);
        for (var y = l.a; y <= Math.min(H - 1, l.b); y++) for (var x = 0; x < W; x++) { var k = y * W + x; if (src[k] === 1 && valid(out[k])) out[k] += add * Math.sqrt(out[k]) * gauss(); }
      });
    }
    // làm sạch: điểm lỗi ra giá trị cháy (≈0) trong khi hai hàng tốt kề dải đều có dữ liệu -> nội suy thẳng
    linesA.forEach(function (l) {
      if (l.on === false || l.dir !== 'h' || l.a < 1 || l.b > H - 2) return;
      for (var y2 = l.a; y2 <= l.b; y2++) for (var x2 = 0; x2 < W; x2++) {
        var k2 = y2 * W + x2; if (out[k2] > VLO) continue;
        var u = fA[(l.a - 1) * W + x2], d = fA[(l.b + 1) * W + x2];
        if (valid(u) && valid(d)) { var t2 = (y2 - l.a + 1) / (l.b - l.a + 2); out[k2] = (1 - t2) * u + t2 * d; src[k2] = 2; }
      }
    });
    log('Ghép xong: ' + nBad + ' điểm lỗi trên ảnh chính, ' + (100 * nFromB / Math.max(1, nBad)).toFixed(1) + '% lấy dữ liệu thật từ ảnh phụ, ' + (100 * nFb / Math.max(1, nBad)).toFixed(1) + '% nội suy');
    return {g: out, src: src, ms: Date.now() - t0, nBad: nBad, nFromB: nFromB, nFb: nFb, nAvg: nAvg, warped: Ws, nExt: nExt, lines: linesA};
  }
  R.fuse = fuse; R.warp = warp; R.matchGain = matchGain;

  /* Tự thử ghép: cấy line chết giả lên ảnh chính ở chỗ ảnh phụ tốt, ghép, so với thật */
  function fuseSelfTest(fA, W, H, linesA, others, mode, sigPix) {
    var mA = R.linesToMask(linesA, W, H), cands = selfTestBands(fA, W, H, linesA, mA, 10);
    if (!cands.length) return {err: NaN};
    var ind = makeIndications(fA, W, H, cands), fT = inject(fA, W, H, ind);
    var others2 = others.map(function (o) { return {f: inject(o.f, W, H, ind, o.P), m: o.m, P: o.P}; });
    fA = fT; others = others2;
    var fc = Float32Array.from(fA), syn = linesA.slice();
    cands.forEach(function (c, i) {
      for (var y = c.a; y <= c.b; y++) for (var x = 0; x < W; x++) { var k = y * W + x; if (fA[k] > 0) fc[k] = 600; }
      syn.push({dir: 'h', a: c.a, b: c.b, a0: c.a, b0: c.b, on: true, kind: 'dead', id: 900 + i});
    });
    var r = fuse(fc, W, H, syn, others, mode, 'auto'), se = 0, n = 0;
    cands.forEach(function (c) { for (var y = c.a; y <= c.b; y++) for (var x = 0; x < W; x++) { var k = y * W + x, t = fA[k], o = r.g[k]; if (valid(t) && o > 0 && r.src[k] === 1) { var e = Math.log(o) - Math.log(t); se += e * e; n++; } } });
    var kp = keepIndications(r.g, fT, W, H, ind);
    return {err: n ? Math.sqrt(se / n) / sigPix : NaN, n: cands.length, keepSpot: kp.spot, keepCrack: kp.crack, nSpot: kp.nSpot, nCrack: kp.nCrack};
  }
  R.fuseSelfTest = fuseSelfTest;

  /* Chuyển về 16-bit theo quy ước gốc của file */
  function toU16(g, img) {
    var inv = img.info && img.info.negative === '0', o = new Uint16Array(g.length);
    for (var i = 0; i < g.length; i++) { var v = inv ? 65535 - g[i] : g[i]; o[i] = v < 0 ? 0 : v > 65535 ? 65535 : Math.round(v); }
    return o;
  }
  R.toU16 = toU16;
})(IRD);
