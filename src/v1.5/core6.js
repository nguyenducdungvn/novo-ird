/* Image Remove Deadlines - core (part 6, v1.4): Đo và xem sơ bộ.
   - measureAt: đo một chỗ thành ống trên profile pháp tuyến (mép ngoài = dốc mạnh nhất về phía nền,
     đỉnh tiếp tuyến trong = cực đại "độ đen"; cùng tiêu chí với pipeFeatures của v1.2).
   - measureClick: người dùng bấm một điểm trên thành; tự tìm hướng thành (tensor cấu trúc), tự tìm mép ngoài
     và đỉnh trong ở hai bên, tinh chỉnh pháp tuyến theo hai điểm đo phụ.
   - measureSegment / measurePath: đo theo đoạn vẽ cắt ngang thành, hoặc liên tục theo đường vẽ dọc thành.
   - trackWall / findPipes: dò mọi thành ống trên ảnh, bám thành theo từng bước (đi được theo thành cong / cút),
     ghép hai thành đối diện thành một ống, ước lượng góc cong.
   - anomalyMap: trừ "ống đều" theo trục (profile trung vị + xu hướng chậm dọc trục), chuẩn hoá theo nhiễu,
     tách các vùng nổi bật (giảm vật liệu: nghi ăn mòn, hố, bọt; tăng vật liệu: cặn, vật lạ).
   Quy ước: D = log(giá trị quy ước âm bản), vật liệu dày -> D cao. Toạ độ ảnh: x cột, y hàng, tâm điểm ảnh k ở k. */
(function (R) {
  'use strict';
  R.VERSION = '1.5';
  var VLO = R.VLO || 300, VHI = R.VHI || 65000;

  /* ---------- tiện ích ---------- */
  function medN(a, n) { var b = Array.prototype.slice.call(a, 0, n).sort(function (p, q) { return p - q; }); if (!n) return NaN; return n & 1 ? b[n >> 1] : 0.5 * (b[n / 2 - 1] + b[n / 2]); }
  function med(a) { var b = []; for (var i = 0; i < a.length; i++) if (a[i] === a[i] && a[i] != null) b.push(a[i]); return medN(b, b.length); }
  function madv(a, m) { if (m === undefined) m = med(a); var b = []; for (var i = 0; i < a.length; i++) if (a[i] === a[i] && a[i] != null) b.push(Math.abs(a[i] - m)); return 1.4826 * medN(b, b.length); }
  function interpNaN(P) { var n = P.length, o = Float64Array.from(P), last = -1, i, j;
    for (i = 0; i < n; i++) { if (o[i] === o[i]) { if (last < 0) for (j = 0; j < i; j++) o[j] = o[i]; else for (j = last + 1; j < i; j++) o[j] = o[last] + (o[i] - o[last]) * (j - last) / (i - last); last = i; } }
    if (last < 0) return o; for (j = last + 1; j < n; j++) o[j] = o[last]; return o; }
  function gauss1(P, sg) { var n = P.length, r = Math.max(1, Math.ceil(3 * sg)), k = [], ks = 0, i, j; for (j = -r; j <= r; j++) { k.push(Math.exp(-0.5 * j * j / (sg * sg))); }
    var o = new Float64Array(n); for (i = 0; i < n; i++) { var s = 0, w = 0; for (j = -r; j <= r; j++) { var q = i + j; if (q < 0 || q >= n) continue; s += k[j + r] * P[q]; w += k[j + r]; } o[i] = s / w; } return o; }
  function unit(x, y) { var l = Math.hypot(x, y) || 1; return [x / l, y / l]; }

  /* bản đồ độ đen D (log), NaN khi cháy / bão hoà */
  /* vùng cháy (không vật liệu, v ≤ VLO) = nền thấp cố định BURN (giống pipeFind v1.2), để vẫn thấy mép ngoài ống trên nền cháy;
     vùng bão hoà (v ≥ VHI) = NaN */
  var BURN = Math.log(VLO) - 0.5; R.BURN = BURN;
  function darkMap(px, W, H, negative) {
    var n = W * H, D = new Float32Array(n), inv = negative === '0', i, v, nb = 0;
    for (i = 0; i < n; i++) { v = inv ? 65535 - px[i] : px[i]; if (v <= VLO) { D[i] = BURN; nb++; } else D[i] = v < VHI ? Math.log(v) : NaN; }
    return {W: W, H: H, D: D, burnFrac: nb / n};
  }
  function at(G, x, y) {
    if (!(x >= 0 && y >= 0 && x <= G.W - 1 && y <= G.H - 1)) return NaN;
    var x0 = Math.floor(x), y0 = Math.floor(y), x1 = x0 + 1 < G.W ? x0 + 1 : x0, y1 = y0 + 1 < G.H ? y0 + 1 : y0, fx = x - x0, fy = y - y0, D = G.D, W = G.W;
    return (D[y0 * W + x0] * (1 - fx) + D[y0 * W + x1] * fx) * (1 - fy) + (D[y1 * W + x0] * (1 - fx) + D[y1 * W + x1] * fx) * fy;
  }
  /* profile dọc pháp tuyến n qua (cx,cy): s = -L..L, mỗi s lấy trung vị trên dải ±B px theo hướng thành */
  function profileAt(G, cx, cy, nx, ny, L, B) {
    var tx = -ny, ty = nx, n = 2 * L + 1, P = new Float64Array(n), buf = new Float64Array(2 * B + 1), i, u, c, v, s;
    for (i = 0; i < n; i++) { s = i - L; c = 0;
      for (u = -B; u <= B; u++) { v = at(G, cx + s * nx + u * tx, cy + s * ny + u * ty); if (v === v) buf[c++] = v; }
      P[i] = c >= Math.max(3, B) ? medN(buf, c) : NaN; }
    return P;
  }
  /* hướng pháp tuyến của cấu trúc mạnh nhất quanh (x,y) - tensor cấu trúc trên gradient độ đen */
  function normalAt(G, x, y, r) {
    var sxx = 0, sxy = 0, syy = 0, i, j;
    for (j = -r; j <= r; j += 2) for (i = -r; i <= r; i += 2) {
      var w = Math.exp(-0.5 * (i * i + j * j) / (r * r / 4)), gx = (at(G, x + i + 2, y + j) - at(G, x + i - 2, y + j)) / 4, gy = (at(G, x + i, y + j + 2) - at(G, x + i, y + j - 2)) / 4;
      if (!(gx === gx && gy === gy)) continue; sxx += w * gx * gx; sxy += w * gx * gy; syy += w * gy * gy; }
    var th = 0.5 * Math.atan2(2 * sxy, sxx - syy), l1 = 0.5 * (sxx + syy) + Math.sqrt(0.25 * (sxx - syy) * (sxx - syy) + sxy * sxy), l2 = sxx + syy - l1;
    return {nx: Math.cos(th), ny: Math.sin(th), coh: l1 + l2 > 0 ? (l1 - l2) / (l1 + l2) : 0, energy: l1};
  }

  /* ---------- phân tích một profile: tìm các cặp (mép ngoài, đỉnh tiếp tuyến trong) ----------
     opt: tMin, tMax, minRise, minProm, need ('click' | 'track' | 'seed' | 'segment'), sClick, sExpPk, tExp, sLo, sHi */
  var MP = {tMin: 4, tMax: 160, minRise: 0.1, minProm: 0.03, minSlope: 0.004};
  R.MEAS_PARAM = MP;
  function analyzeProfile(P, L, opt) {
    opt = opt || {}; var n = P.length, Pi = interpNaN(P), Ps = gauss1(Pi, opt.sm || 1.2), d = new Float64Array(n), i, k, out = [];
    var nv = 0; for (i = 0; i < n; i++) if (P[i] === P[i]) nv++; if (nv < n * 0.6) return out;
    for (i = 1; i < n - 1; i++) d[i] = (Ps[i + 1] - Ps[i - 1]) / 2;
    var tMax = Math.min(opt.tMax || MP.tMax, n), tMin = opt.tMin || MP.tMin;
    for (var pk = 2; pk < n - 2; pk++) {
      if (!(Ps[pk] >= Ps[pk - 1] && Ps[pk] >= Ps[pk + 1])) continue;
      if (opt.sLo != null && pk - L < opt.sLo) continue; if (opt.sHi != null && pk - L > opt.sHi) continue;
      if (!(P[pk] === P[pk])) continue;
      for (var dirOut = -1; dirOut <= 1; dirOut += 2) { if (opt.dirOut && dirOut !== opt.dirOut) continue;
        var best = -1, be = -1, runMin = Ps[pk], ok = true;
        for (k = 1; k <= tMax; k++) { var e = pk + dirOut * k; if (e < 1 || e > n - 2) break;
          if (Ps[e] > Ps[pk] + 0.01 && be < 0) { ok = false; break; }         // đỉnh phải cao nhất trên đoạn thành
          if (Ps[e] < runMin) runMin = Ps[e]; if (Ps[e] > runMin + 0.04) break; // gặp vật khác phía ngoài
          var desc = -dirOut * d[e]; if (desc > best) { best = desc; be = e; } }
        if (!ok || be < 0) continue;
        var t = Math.abs(be - pk); if (t < tMin || best < MP.minSlope) continue;
        var yOut = be + dirOut * Math.min(20, Math.max(6, Math.round(t / 2))); if (yOut < 0 || yOut >= n) continue;
        var yIn = pk - dirOut * Math.min(40, Math.max(10, Math.round(t))); if (yIn < 0 || yIn >= n) continue;
        var rise = Ps[pk] - Ps[yOut], prom = Ps[pk] - Ps[yIn];
        if (rise < (opt.minRise || MP.minRise) || prom < (opt.minProm || MP.minProm)) continue;
        // lòng ống không được vượt đỉnh ngay sau đỉnh (đỉnh tiếp tuyến là cực đại)
        var inMax = -1e9; for (k = 2; k <= Math.min(10, t); k++) { var q = pk - dirOut * k; if (q >= 0 && q < n) inMax = Math.max(inMax, Ps[q]); }
        if (inMax > Ps[pk] + 0.005) continue;
        var lumen = Ps[yIn], outside = Ps[yOut];
        // tinh chỉnh dưới điểm ảnh
        var pkf = pk, a = Ps[pk - 1], b = Ps[pk], c = Ps[pk + 1], den = a - 2 * b + c; if (den < 0) pkf = pk + Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den));
        var ef = be; if (be > 1 && be < n - 2) { a = Math.abs(d[be - 1]); b = Math.abs(d[be]); c = Math.abs(d[be + 1]); den = a - 2 * b + c; if (den < 0) ef = be + Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den)); }
        var tf = Math.abs(ef - pkf), sc = prom * rise * (lumen > outside ? 1 : 0.2) * Math.min(1, best / 0.01);
        var sP = pkf - L, sE = ef - L, lo = Math.min(sP, sE), hi = Math.max(sP, sE);
        if (opt.need === 'click' || opt.need === 'segment') { var dc = opt.sClick == null ? 0 : opt.sClick, dist = dc < lo ? lo - dc : dc > hi ? dc - hi : 0; sc *= 1 / (1 + dist / (opt.need === 'segment' ? 6 : 15)); }
        if (opt.sExpPk != null) { sc *= Math.exp(-0.5 * Math.pow((sP - opt.sExpPk) / (opt.tolPk || 8), 2)); }
        if (opt.tExp != null) { var tt = opt.tolT || Math.max(6, 0.35 * opt.tExp); sc *= Math.exp(-0.5 * Math.pow((tf - opt.tExp) / tt, 2)); }
        out.push({sP: sP, sE: sE, t: tf, dirOut: dirOut, prom: prom, rise: rise, lumen: lumen, outside: outside, peak: Ps[pk], slope: best, sc: sc});
      }
    }
    out.sort(function (p, q) { return q.sc - p.sc; });
    return out;
  }
  R.analyzeProfile = analyzeProfile;

  /* ---------- khớp mô hình thành ống (bù độ nhoè) ----------
     u = dirOut·(s − sE): u = 0 ở mép ngoài, u > 0 phía nền. Bán kính ngoài Rr, trong r = Rr − t, ρ = Rr + u + e.
     D(u) = c0 + c1·u + k·[2√(Rr²−ρ²) − 2√(r²−ρ²)] + kw·2√(r²−ρ²), làm mờ Gauss σ. Đỉnh tiếp tuyến bị nhoè kéo ra phía
     thành nên đo đỉnh–mép cho t nhỏ hơn thật ~2–3 px ở độ nhoè 1–2 px; mô hình bù phần này. */
  function nelder(fn, x0, step, it) {
    var n = x0.length, P = [x0.slice()], F, i, j;
    for (i = 0; i < n; i++) { var p = x0.slice(); p[i] += step[i]; P.push(p); }
    F = P.map(fn);
    for (var k = 0; k < it; k++) {
      var ord = F.map(function (v, i2) { return i2; }).sort(function (a, b) { return F[a] - F[b]; }); P = ord.map(function (i2) { return P[i2]; }); F = ord.map(function (i2) { return F[i2]; });
      var c = new Array(n).fill(0); for (i = 0; i < n; i++) for (j = 0; j < n; j++) c[j] += P[i][j] / n;
      var xr = c.map(function (v, j2) { return v + (v - P[n][j2]); }), fr = fn(xr);
      if (fr < F[0]) { var xe = c.map(function (v, j2) { return v + 2 * (v - P[n][j2]); }), fe = fn(xe); if (fe < fr) { P[n] = xe; F[n] = fe; } else { P[n] = xr; F[n] = fr; } }
      else if (fr < F[n - 1]) { P[n] = xr; F[n] = fr; }
      else { var xc = c.map(function (v, j2) { return v + 0.5 * (P[n][j2] - v); }), fc = fn(xc);
        if (fc < F[n]) { P[n] = xc; F[n] = fc; } else { for (i = 1; i <= n; i++) { P[i] = P[i].map(function (v, j2) { return P[0][j2] + 0.5 * (v - P[0][j2]); }); F[i] = fn(P[i]); } } }
      if (Math.abs(F[n] - F[0]) < 1e-12 * (1 + Math.abs(F[0])) && k > 50) break;
    }
    var b = 0; for (i = 1; i <= n; i++) if (F[i] < F[b]) b = i; return {x: P[b], f: F[b]};
  }
  function wallCurve(us, p, out) {
    var e = p[0], t = p[1], k = p[2], c0 = p[3], c1 = p[4], sg = Math.max(0.2, Math.abs(p[5])), kw = p[6], k2 = p[7], Rr = Math.exp(p[8]), r = Rr - t, st = 0.5;
    var rk = Math.max(1, Math.ceil(3 * sg / st)), nu = us.length, lo = us[0] - rk * st, hi = us[nu - 1] + rk * st, n = Math.ceil((hi - lo) / st) + 2, A = new Float64Array(n), i, j;
    var R2 = Rr * Rr, r2 = r * r;
    for (i = 0; i < n; i++) { var rho = Rr + lo + i * st + e, rr = rho * rho, co = rho < Rr ? 2 * Math.sqrt(R2 - rr) : 0, ci = rho < r && rho > -r ? 2 * Math.sqrt(r2 - rr) : 0, ch = co - ci; A[i] = k * ch + k2 * ch * ch + kw * ci; }
    var ker = new Float64Array(2 * rk + 1), ks = 0; for (j = -rk; j <= rk; j++) { ker[j + rk] = Math.exp(-0.5 * (j * st / sg) * (j * st / sg)); ks += ker[j + rk]; }
    for (j = 0; j <= 2 * rk; j++) ker[j] /= ks;
    for (i = 0; i < nu; i++) { var ci2 = Math.round((us[i] - lo) / st) - rk, s = 0; for (j = 0; j <= 2 * rk; j++) s += ker[j] * A[ci2 + j]; out[i] = c0 + c1 * us[i] + s; }
    return out;
  }
  function fitWall(P, L, c, opt) {
    opt = opt || {}; var t0 = c.t, us = [], ds = [], i;
    var uHi = Math.min(25, Math.max(10, t0)), uLo = -(t0 + Math.max(15, 0.8 * t0));
    for (i = 0; i < P.length; i++) { var u = c.dirOut * (i - L - c.sE); if (u < uLo || u > uHi || !(P[i] === P[i])) continue; us.push(u); ds.push(P[i]); }
    if (us.length < 20) return null;
    var ord = us.map(function (v, k) { return k; }).sort(function (a, b) { return us[a] - us[b]; }); us = ord.map(function (k) { return us[k]; }); ds = ord.map(function (k) { return ds[k]; });
    var R0 = opt.R || Math.max(5 * t0, 150), out = ds.filter(function (v, k) { return us[k] > 6; }), c0 = out.length ? med(out) : ds[ds.length - 1];
    var r0 = R0 - (t0 + 2), k0 = c.rise / Math.max(1, 2 * Math.sqrt(Math.max(1, R0 * R0 - r0 * r0)));
    var buf = new Float64Array(us.length);
    var fn = function (p) { var Rr = Math.exp(p[8]); if (p[1] < 2 || p[1] > Rr - 2 || Rr < p[1] + 4 || Rr > 60 * t0 + 200 || p[5] < 0.3 || p[5] > 6 || p[2] <= 0) return 1e9; var m = wallCurve(us, p, buf), s2 = 0; for (var j = 0; j < us.length; j++) { var d = m[j] - ds[j]; s2 += d * d; } return s2; };
    var best = null;
    [[0, Math.log(R0)], [2.5, Math.log(R0)], [2, Math.log(R0 * 2.5)]].forEach(function (z) { var r = nelder(fn, [0, t0 + z[0], k0, c0, 0, 1.5, 0, 0, z[1]], [1.5, 2, k0 * 0.3, 0.02, 0.0005, 0.5, k0 * 0.2, k0 * k0 * 0.5, 0.4], opt.it || 700); if (!best || r.f < best.f) best = r; });
    var rms = Math.sqrt(best.f / us.length), noise = madv(ds.slice(1).map(function (v, k) { return v - ds[k]; }), 0) / Math.SQRT2;
    return {t: best.x[1], e: best.x[0], sigma: Math.abs(best.x[5]), R: Math.exp(best.x[8]), rms: rms, noise: noise, ok: rms < Math.max(2.5 * noise, 0.015) && Math.abs(best.x[1] - t0) < Math.max(6, 0.4 * t0)};
  }
  R.fitWall = fitWall;

  /* đo tại (cx,cy) theo trục n; trả về toạ độ mép ngoài / đỉnh trong, pháp tuyến hướng ra nền */
  function measureAt(G, cx, cy, nx, ny, opt) {
    opt = opt || {}; var L = opt.L || 200, B = opt.B == null ? 8 : opt.B, P = profileAt(G, cx, cy, nx, ny, L, B), cs = analyzeProfile(P, L, opt);
    if (!cs.length || cs[0].sc <= (opt.minSc || 0)) return {ok: false, P: P, L: L};
    var c = cs[0], o = {ok: true, t: c.t, prom: c.prom, rise: c.rise, lumen: c.lumen, outside: c.outside, sc: c.sc, slope: c.slope,
      ex: cx + c.sE * nx, ey: cy + c.sE * ny, px: cx + c.sP * nx, py: cy + c.sP * ny, nox: c.dirOut * nx, noy: c.dirOut * ny, sP: c.sP, sE: c.sE, P: P, L: L, alt: cs.length > 1 ? cs[1].sc / c.sc : 0};
    o.cx = (o.ex + o.px) / 2; o.cy = (o.ey + o.py) / 2; o.tRaw = c.t;
    var iE = Math.round(c.sE + L); for (var kb = 0; kb <= 8; kb++) { var ib = iE + c.dirOut * kb; if (ib >= 0 && ib < P.length && P[ib] < BURN + 0.05) { o.burn = true; break; } }
    if (opt.fit && !o.burn) { var fw = fitWall(P, L, c, {R: opt.R}); if (fw) { o.fit = fw; if (fw.ok) { o.t = fw.t; var sPm = c.sE - c.dirOut * (fw.t - fw.e) + 0, sEm = c.sE - c.dirOut * fw.e; o.pmx = cx + sPm * nx; o.pmy = cy + sPm * ny; o.emx = cx + sEm * nx; o.emy = cy + sEm * ny; } } }
    return o;
  }
  R.measureAt = measureAt;

  /* tinh chỉnh pháp tuyến: đo thêm hai điểm cách ±dd theo hướng thành, lấy hướng nối hai mép ngoài */
  function refineNormal(G, m, opt) {
    var dd = opt.dd || 20, tx = -m.noy, ty = m.nox, ms = [], i;
    for (i = -1; i <= 1; i += 2) { var q = measureAt(G, m.cx + i * dd * tx, m.cy + i * dd * ty, m.nox, m.noy, {L: Math.round(m.t + 60), B: opt.B, need: 'track', sExpPk: -m.t / 2, tExp: m.t, tolPk: 6});
      if (!q.ok || q.nox * m.nox + q.noy * m.noy < 0) return null; ms.push(q); }
    var u = unit(ms[1].ex - ms[0].ex, ms[1].ey - ms[0].ey), nx = u[1], ny = -u[0];
    if (nx * m.nox + ny * m.noy < 0) { nx = -nx; ny = -ny; }
    return [nx, ny];
  }

  /* bấm một điểm trên thành ống */
  function measureClick(G, x, y, opt) {
    opt = opt || {}; var st = normalAt(G, x, y, opt.r || 28), nx = st.nx, ny = st.ny, B = opt.B == null ? 8 : opt.B;
    var m = measureAt(G, x, y, nx, ny, {L: opt.L || 200, B: B, need: 'click', sClick: 0});
    if (!m.ok) { // thử hướng vuông góc (khi bấm ngay đỉnh, gradient có thể yếu)
      var m2 = measureAt(G, x, y, -ny, nx, {L: opt.L || 200, B: B, need: 'click', sClick: 0}); if (m2.ok) m = m2; }
    if (!m.ok) return {ok: false, why: 'Không tìm thấy cặp mép ngoài / đỉnh tiếp tuyến trong quanh điểm bấm. Bấm sát mép thành ống hơn, hoặc phóng to.'};
    var ang0 = Math.atan2(m.noy, m.nox), it;
    for (it = 0; it < 2; it++) {
      var n2 = refineNormal(G, m, {B: B}); if (!n2) break;
      var s0 = (x - m.cx) * n2[0] + (y - m.cy) * n2[1];
      var mm = measureAt(G, x, y, n2[0], n2[1], {L: opt.L || 200, B: B, need: 'click', sClick: 0, tExp: m.t, tolT: Math.max(8, 0.5 * m.t)});
      if (!mm.ok || mm.nox * m.nox + mm.noy * m.noy < 0.5) break; m = mm; void s0;
    }
    if (opt.fit !== false) { var mf = measureAt(G, m.cx, m.cy, m.nox, m.noy, {L: Math.round(m.t + 80), B: B, need: 'track', sExpPk: -m.t / 2, tExp: m.t, tolPk: 5, fit: true, R: opt.R}); if (mf.ok && mf.nox * m.nox + mf.noy * m.noy > 0.8) m = mf; }
    // thành tìm được phải sát điểm bấm (khoảng cách từ điểm bấm tới đoạn mép ngoài – đỉnh trong)
    var vx = m.px - m.ex, vy = m.py - m.ey, L2 = vx * vx + vy * vy || 1, tt = Math.max(0, Math.min(1, ((x - m.ex) * vx + (y - m.ey) * vy) / L2)), dCl = Math.hypot(x - (m.ex + tt * vx), y - (m.ey + tt * vy));
    if (dCl > Math.max(40, m.t)) return {ok: false, why: 'Không thấy thành ống sát điểm bấm (thành gần nhất cách ' + Math.round(dCl) + ' px). Bấm ngay trên thành, giữa mép ngoài và lòng ống.'};
    m.kind = 'click'; m.x0 = x; m.y0 = y; m.coh = st.coh; m.dClick = dCl;
    m.turn = Math.abs(((Math.atan2(m.noy, m.nox) - ang0 + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * 180 / Math.PI;
    return m;
  }
  R.measureClick = measureClick;

  /* đoạn vẽ cắt ngang thành: đo dọc đoạn, rồi quy về pháp tuyến thật của thành */
  function measureSegment(G, x1, y1, x2, y2, opt) {
    opt = opt || {}; var len = Math.hypot(x2 - x1, y2 - y1); if (len < 6) return {ok: false, why: 'Đoạn quá ngắn'};
    var u = unit(x2 - x1, y2 - y1), cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, half = len / 2, B = opt.B == null ? 8 : opt.B;
    var m = measureAt(G, cx, cy, u[0], u[1], {L: Math.round(half + 40), B: B, need: 'segment', sClick: 0, sLo: -half - 2, sHi: half + 2});
    if (!m.ok) return {ok: false, why: 'Đoạn vẽ không cắt qua mép ngoài và đỉnh trong của một thành ống. Vẽ từ nền (ngoài ống) qua hết thành vào lòng ống.'};
    var tAlong = m.t, n2 = refineNormal(G, m, {B: B}), res = m;
    if (n2) { var mm = measureAt(G, m.cx, m.cy, n2[0], n2[1], {L: Math.round(m.t + 60), B: B, need: 'track', sExpPk: -m.t * Math.abs(n2[0] * u[0] + n2[1] * u[1]) / 2, tExp: m.t * Math.abs(n2[0] * u[0] + n2[1] * u[1]), tolT: Math.max(6, 0.4 * m.t)});
      if (mm.ok && mm.nox * m.nox + mm.noy * m.noy > 0.5) res = mm; }
    if (opt.fit !== false) { var mf = measureAt(G, res.cx, res.cy, res.nox, res.noy, {L: Math.round(res.t + 80), B: B, need: 'track', sExpPk: -res.t / 2, tExp: res.t, tolPk: 5, fit: true, R: opt.R}); if (mf.ok && mf.nox * res.nox + mf.noy * res.noy > 0.8) res = mf; }
    res.kind = 'segment'; res.tAlong = tAlong; res.seg = [x1, y1, x2, y2];
    res.angle = Math.acos(Math.min(1, Math.abs(res.nox * u[0] + res.noy * u[1]))) * 180 / Math.PI;
    return res;
  }
  R.measureSegment = measureSegment;

  /* đánh dấu mỏng thành trên một chuỗi điểm */
  function thinFlags(pts, step) {
    var ts = pts.filter(function (q) { return q.ok && !q.skip; }).map(function (q) { return q.t; });
    var mdn = ts.length ? med(ts) : null, mad = ts.length > 3 ? madv(ts, mdn) : 0, lim = mdn != null ? Math.max(2, 0.1 * mdn, 3 * mad) : null, runs = [], cur = null;
    pts.forEach(function (q, i) { var th = q.ok && !q.skip && mdn != null && q.t < mdn - lim; q.thin = th;
      if (th) { if (!cur) cur = {i0: i, i1: i, tMin: q.t}; else { cur.i1 = i; cur.tMin = Math.min(cur.tMin, q.t); } } else if (cur) { runs.push(cur); cur = null; } });
    if (cur) runs.push(cur);
    return {tMed: mdn, tMad: mad, lim: lim, thin: runs, nValid: ts.length, tMin: ts.length ? Math.min.apply(null, ts) : null, tMax: ts.length ? Math.max.apply(null, ts) : null};
  }
  R.thinFlags = thinFlags;
  /* bù độ nhoè cho chuỗi điểm: khớp mô hình ở ≤ n điểm đại diện, lấy độ bù trung vị, cộng cho mọi điểm */
  function blurBias(G, pts, opt) {
    opt = opt || {}; var good = pts.filter(function (q) { return q.ok && !q.skip && !q.burn; }), n = Math.min(opt.n || 5, good.length), d = [], i;
    for (i = 0; i < n; i++) { var q = good[Math.round((i + 0.5) * good.length / n - 0.5)];
      var m = measureAt(G, q.cx, q.cy, q.nox, q.noy, {L: Math.round(q.t + 80), B: opt.B == null ? 8 : opt.B, need: 'track', sExpPk: -q.t / 2, tExp: q.t, tolPk: 5, fit: true, R: opt.R, it: 450});
      if (m.ok && m.fit && m.fit.ok) d.push(m.fit.t - m.tRaw); }
    var b = d.length >= Math.min(3, n) && d.length ? med(d) : null;
    if (b != null && Math.abs(b) < 8) pts.forEach(function (q) { if (q.ok) { q.tRaw = q.tRaw == null ? q.t : q.tRaw; q.t = q.tRaw + b; } });
    return {bias: b, nFit: d.length, nTry: n, spread: d.length > 2 ? madv(d) : null};
  }
  R.blurBias = blurBias;

  /* đường vẽ dọc thành (tay): lấy mẫu mỗi `step` px theo chiều dài đường, đo vuông góc với đường, rồi tinh chỉnh pháp tuyến theo mép ngoài */
  function resample(path, step) {
    var out = [], acc = 0, i; if (path.length < 2) return path.slice();
    out.push(path[0]); var need = step;
    for (i = 1; i < path.length; i++) { var a = path[i - 1], b = path[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      while (acc + d >= need) { var t = (need - acc) / d; out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]); need += step; }
      acc += d; }
    return out;
  }
  function measurePath(G, path, opt) {
    opt = opt || {}; var step = opt.step || 24, B = opt.B == null ? Math.min(8, Math.floor(step / 3)) : opt.B, S = resample(path, step), pts = [], i;
    if (S.length < 2) return {ok: false, why: 'Đường vẽ quá ngắn'};
    var tl = [];
    for (i = 0; i < S.length; i++) { var a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], u = unit(b[0] - a[0], b[1] - a[1]); tl.push(u); }
    // pass 1: pháp tuyến = vuông góc đường vẽ, bên nào là ngoài do profile quyết định
    var ref = null;
    for (i = 0; i < S.length; i++) { var n = [-tl[i][1], tl[i][0]], o = {L: opt.L || 90, B: B, need: 'click', sClick: 0};
      if (ref) { o.tExp = ref.t; o.tolT = Math.max(8, 0.6 * ref.t); o.dirOut = ref.nox * n[0] + ref.noy * n[1] >= 0 ? 1 : -1; } // giữ cùng phía ngoài với điểm trước
      var m = measureAt(G, S[i][0], S[i][1], n[0], n[1], o);
      if (m.ok && ref && m.nox * ref.nox + m.noy * ref.noy < 0) m = {ok: false};
      if (m.ok && !ref) ref = m; pts.push(m.ok ? m : {ok: false, x: S[i][0], y: S[i][1]}); }
    // pass 2: pháp tuyến theo đường mép ngoài đã đo (làm trơn), đo lại
    var E = pts.map(function (q) { return q.ok ? [q.ex, q.ey] : null; });
    for (i = 0; i < pts.length; i++) { if (!pts[i].ok) continue; var j0 = i - 1, j1 = i + 1; while (j0 >= 0 && !E[j0]) j0--; while (j1 < pts.length && !E[j1]) j1++;
      if (j0 < 0 && j1 >= pts.length) continue; var A = E[j0 >= 0 ? j0 : i], Bp = E[j1 < pts.length ? j1 : i]; var u2 = unit(Bp[0] - A[0], Bp[1] - A[1]), nx = u2[1], ny = -u2[0];
      if (nx * pts[i].nox + ny * pts[i].noy < 0) { nx = -nx; ny = -ny; }
      var mm = measureAt(G, pts[i].cx, pts[i].cy, nx, ny, {L: Math.round(pts[i].t + 60), B: B, need: 'track', sExpPk: -pts[i].t / 2, tExp: pts[i].t, tolT: Math.max(6, 0.5 * pts[i].t)});
      if (mm.ok && mm.nox * pts[i].nox + mm.noy * pts[i].noy > 0.7) pts[i] = mm; }
    pts.forEach(function (q) { delete q.P; });
    bgCheck(pts);
    var bb = opt.fit === false ? null : blurBias(G, pts, {B: B});
    var st = thinFlags(pts, step);
    return Object.assign({ok: st.nValid > 0, kind: 'path', pts: pts, step: step, path: path, blur: bb}, st);
  }
  R.measurePath = measurePath;
  /* bỏ điểm có nền phía ngoài khác hẳn phần còn lại (chồng nhánh, mặt bích): tránh báo mỏng nhầm */
  function bgCheck(pts) { var bg = pts.filter(function (q) { return q.ok; }).map(function (q) { return q.outside; }), m = med(bg);
    pts.forEach(function (q) { if (q.ok && Math.abs(q.outside - m) > 0.12) q.skip = 'nền ngoài khác (chồng vật khác?)'; }); }

  /* ---------- bám thành ống (đi được theo thành cong) ---------- */
  function trackWall(G, m0, opt) {
    opt = opt || {}; var step = opt.step || 24, B = opt.B == null ? 8 : opt.B, maxSteps = opt.maxSteps || 600, vis = opt.vis, id = opt.id || 1, margin = 6;
    function run(sign) {
      var pts = [], m = m0, n = [m0.nox, m0.noy], miss = 0, c = [m0.cx, m0.cy], tRef = m0.t, lastE = [m0.ex, m0.ey], recent = [m0.t], jump = 0, stopWhy = '';
      for (var k = 0; k < maxSteps; k++) {
        var tg = [-n[1] * sign, n[0] * sign], cx = c[0] + step * tg[0], cy = c[1] + step * tg[1];
        if (cx < margin || cy < margin || cx > G.W - 1 - margin || cy > G.H - 1 - margin) break;
        var q = measureAt(G, cx, cy, n[0], n[1], {L: Math.round(tRef + 70), B: B, need: 'track', sExpPk: -tRef / 2, tExp: tRef, tolPk: 8, tolT: Math.max(6, 0.45 * tRef), tMax: Math.min(MP.tMax, Math.round(2 * tRef + 20))});
        var good = q.ok && q.nox * n[0] + q.noy * n[1] > 0.8 && Math.abs(q.sE - tRef / 2) < Math.max(8, 0.4 * tRef) && q.t > 0.3 * tRef && q.t < 1.7 * tRef;
        if (good && vis) { var cell = vis.cell(q.ex, q.ey); if (cell && cell !== id) break; }
        if (!good) { if (++miss > 2) break; pts.push({ok: false, x: cx, y: cy}); c = [cx, cy]; continue; }
        miss = 0; delete q.P;
        // hướng mới theo hai mép ngoài liên tiếp (làm trơn)
        var u = unit(q.ex - lastE[0], q.ey - lastE[1]), nn = [u[1] * sign, -u[0] * sign];
        if (nn[0] * n[0] + nn[1] * n[1] < 0) nn = [-nn[0], -nn[1]];
        // góc gấp (chữ T, mặt bích, đầu ống): dừng. Cút thật đổi hướng vài độ mỗi bước
        if (nn[0] * n[0] + nn[1] * n[1] < Math.cos(25 * Math.PI / 180)) { stopWhy = 'góc gấp'; break; }
        recent.push(q.t); var tMaxSeen = Math.max.apply(null, recent.slice(0, -1));
        if (recent.length >= 4) { var rm = medN(recent.slice(0, -1), recent.length - 1); if (q.t - rm > Math.max(8, 0.4 * rm) && q.t > 1.35 * tMaxSeen) { if (++jump >= 2) { stopWhy = 'chiều dày nhảy'; break; } } else jump = 0; }
        var nm = unit(0.6 * n[0] + 0.4 * nn[0], 0.6 * n[1] + 0.4 * nn[1]); n = nm; lastE = [q.ex, q.ey];
        c = [q.cx, q.cy]; tRef = 0.7 * tRef + 0.3 * q.t; pts.push(q);
        if (pts.length > 20 && Math.hypot(q.cx - m0.cx, q.cy - m0.cy) < step) break; // khép vòng
      }
      if (stopWhy === 'chiều dày nhảy') { pts.pop(); }
      if (typeof process !== 'undefined' && process.env && process.env.IRD_DEBUG) console.log('  dừng bám', sign, stopWhy || ('miss ' + miss), pts.length, Math.round(c[0]), Math.round(c[1]), 'tRef', tRef.toFixed(1));
      while (pts.length && !pts[pts.length - 1].ok) pts.pop();
      void m; return pts;
    }
    var fw = run(1), bw = run(-1).reverse(), m = Object.assign({}, m0); delete m.P;
    return bw.concat([m], fw);
  }
  R.trackWall = trackWall;

  /* lưới đánh dấu vùng đã có thành (tránh dò trùng) */
  function visGrid(W, H, cs) {
    var gw = Math.ceil(W / cs), gh = Math.ceil(H / cs), g = new Int32Array(gw * gh);
    return {cs: cs, g: g, cell: function (x, y) { var i = Math.floor(x / cs), j = Math.floor(y / cs); if (i < 0 || j < 0 || i >= gw || j >= gh) return 0; return g[j * gw + i]; },
      mark: function (x, y, r, id) { var i0 = Math.floor((x - r) / cs), i1 = Math.floor((x + r) / cs), j0 = Math.floor((y - r) / cs), j1 = Math.floor((y + r) / cs);
        for (var j = Math.max(0, j0); j <= Math.min(gh - 1, j1); j++) for (var i = Math.max(0, i0); i <= Math.min(gw - 1, i1); i++) if (!g[j * gw + i]) g[j * gw + i] = id; }};
  }

  /* hạt giống: mép mạnh trên ảnh thu nhỏ (gradient độ đen, triệt tiêu không cực đại) */
  function seeds(G, q) {
    var W = Math.floor(G.W / q), H = Math.floor(G.H / q), S = new Float32Array(W * H), i, j, a, b;
    for (j = 0; j < H; j++) for (i = 0; i < W; i++) { var s = 0, c = 0; for (b = 0; b < q; b += Math.max(1, q >> 1)) for (a = 0; a < q; a += Math.max(1, q >> 1)) { var v = G.D[(j * q + b) * G.W + i * q + a]; if (v === v) { s += v; c++; } } S[j * W + i] = c ? s / c : NaN; }
    // làm trơn 3x3
    var T = new Float32Array(W * H); for (j = 1; j < H - 1; j++) for (i = 1; i < W - 1; i++) { var s2 = 0, c2 = 0; for (b = -1; b <= 1; b++) for (a = -1; a <= 1; a++) { var v2 = S[(j + b) * W + i + a]; if (v2 === v2) { s2 += v2; c2++; } } T[j * W + i] = c2 > 5 ? s2 / c2 : NaN; }
    var gx = new Float32Array(W * H), gy = new Float32Array(W * H), gm = new Float32Array(W * H), all = [];
    for (j = 2; j < H - 2; j++) for (i = 2; i < W - 2; i++) { var k = j * W + i, x = (T[k + 1] - T[k - 1]) / 2, y = (T[k + W] - T[k - W]) / 2; if (!(x === x && y === y)) continue; gx[k] = x; gy[k] = y; gm[k] = Math.hypot(x, y); }
    for (j = 3; j < H - 3; j++) for (i = 3; i < W - 3; i++) { var k2 = j * W + i, m = gm[k2]; if (!(m > 0)) continue;
      var ux = Math.round(gx[k2] / m), uy = Math.round(gy[k2] / m); if (m < gm[k2 + uy * W + ux] || m < gm[k2 - uy * W - ux]) continue; all.push(k2); }
    if (!all.length) return [];
    var mags = all.map(function (k3) { return gm[k3]; }).sort(function (p, r) { return p - r; }), thr = Math.max(mags[Math.floor(0.85 * (mags.length - 1))], 0.02 * q);
    var out = all.filter(function (k3) { return gm[k3] >= thr; }).sort(function (p, r) { return gm[r] - gm[p]; }).slice(0, 4000);
    return out.map(function (k3) { var i3 = k3 % W, j3 = (k3 / W) | 0, m3 = gm[k3]; return {x: i3 * q + q / 2, y: j3 * q + q / 2, nx: -gx[k3] / m3, ny: -gy[k3] / m3, g: m3}; }); // n hướng ra phía độ đen thấp (nền)
  }

  /* ---------- dò nhiều ống, ống cong ---------- */
  async function findPipes(G, opt, prog) {
    opt = opt || {}; var t0 = Date.now(), q = Math.max(2, Math.round(Math.max(G.W, G.H) / 700)), sd = seeds(G, q), vis = visGrid(G.W, G.H, 8), tracks = [], tries = 0, step = opt.step || 24;
    var maxTracks = opt.maxTracks || 16, budget = opt.budgetMs || 30000, tick = Date.now();
    var pause = async function (txt, f) { if (prog && Date.now() - tick > 120) { tick = Date.now(); await prog(txt, f); } };
    for (var s = 0; s < sd.length && tracks.length < maxTracks && Date.now() - t0 < budget; s++) {
      await pause('Tìm thành ống… (' + tracks.length + ' thành)', Math.min(0.7, s / Math.max(1, sd.length) * 3));
      var p = sd[s]; if (vis.cell(p.x, p.y)) continue; tries++;
      var cx = p.x - 6 * p.nx, cy = p.y - 6 * p.ny; // vào phía vật liệu
      var m = measureAt(G, cx, cy, p.nx, p.ny, {L: 200, B: 8, need: 'seed'});
      vis.mark(p.x, p.y, 10, -1);
      if (!m.ok || m.nox * p.nx + m.noy * p.ny < 0.7 || Math.hypot(m.ex - p.x, m.ey - p.y) > 3 * q + 6 || m.lumen <= m.outside) continue;
      var n2 = refineNormal(G, m, {B: 8}); if (!n2) continue;
      var m2 = measureAt(G, m.cx, m.cy, n2[0], n2[1], {L: Math.round(m.t + 70), B: 8, need: 'track', sExpPk: -m.t / 2, tExp: m.t}); if (!m2.ok) continue;
      var id = tracks.length + 1, pts = trackWall(G, m2, {step: step, vis: vis, id: id});
      var good = pts.filter(function (z) { return z.ok; });
      if (good.length < (opt.minPts || 8)) { good.forEach(function (z) { vis.mark(z.ex, z.ey, 8, -1); }); continue; }
      pts.forEach(function (z) { if (z.ok) { vis.mark(z.ex, z.ey, Math.max(12, z.t * 0.6), id); vis.mark(z.px, z.py, Math.max(10, z.t * 0.5), id); vis.mark(z.cx, z.cy, Math.max(12, z.t * 0.6), id); } });
      bgCheck(pts);
      var len = 0; for (var i = 1; i < good.length; i++) len += Math.hypot(good[i].ex - good[i - 1].ex, good[i].ey - good[i - 1].ey);
      tracks.push({id: id, pts: pts, len: len, turn: turnOf(good.map(function (z) { return [z.ex, z.ey]; }))});
    }
    // bù độ nhoè từng thành (khớp mô hình ở vài điểm)
    for (var k = 0; k < tracks.length; k++) { if (prog) await prog('Khớp mô hình thành ' + (k + 1) + '/' + tracks.length + '…', 0.7 + 0.3 * k / tracks.length);
      tracks[k].blur = opt.fit === false ? null : blurBias(G, tracks[k].pts, {B: 8}); Object.assign(tracks[k], thinFlags(tracks[k].pts, step)); }
    var pipes = pairTracks(tracks, step);
    // thành lẻ nằm trong lòng một ống đã ghép: mực chất lỏng / cặn / mép vật bên trong, không phải thành ống
    tracks.forEach(function (tk) { if (pipes.some(function (p) { return p.walls.indexOf(tk.id) >= 0; })) return;
      var g = tk.pts.filter(function (z) { return z.ok; });
      pipes.forEach(function (p) { var inside = 0, tw = Math.max(p.tMed[0] || 0, p.tMed[1] || 0);
        g.forEach(function (z) { var dm = 1e9; p.center.forEach(function (c) { var d = Math.hypot(z.ex - c[0], z.ey - c[1]); if (d < dm) dm = d; }); if (dm < p.od / 2 - 0.5 * tw) inside++; });
        if (inside >= 0.6 * g.length) tk.inside = p.id; }); });
    return {tracks: tracks, pipes: pipes, ms: Date.now() - t0, seeds: sd.length, tries: tries, q: q};
  }
  R.findPipes = findPipes;

  function turnOf(P) { // tổng góc đổi hướng (độ) của đường gấp khúc, đã làm trơn
    if (P.length < 5) return 0; var k = Math.max(2, Math.round(P.length / 12)), a0 = null, prev = null, tot = 0, i;
    for (i = k; i < P.length; i += k) { var a = Math.atan2(P[i][1] - P[i - k][1], P[i][0] - P[i - k][0]); if (prev != null) { var d = a - prev; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; tot += d; } else a0 = a; prev = a; }
    void a0; return tot * 180 / Math.PI;
  }
  /* đoạn cong của đường tâm: độ cong κ = dθ/ds (làm trơn), phần cong = |κ| > 35% cực đại; bán kính = chiều dài cung / góc */
  function bendOf(C) {
    var n = C.length, th = [], ss = [0], i, k = 2; if (n < 2 * k + 3) return {R: null, arc: 0, at: null};
    for (i = 1; i < n; i++) ss.push(ss[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]));
    for (i = k; i < n - k; i++) th.push(Math.atan2(C[i + k][1] - C[i - k][1], C[i + k][0] - C[i - k][0]));
    for (i = 1; i < th.length; i++) { while (th[i] - th[i - 1] > Math.PI) th[i] -= 2 * Math.PI; while (th[i] - th[i - 1] < -Math.PI) th[i] += 2 * Math.PI; }
    var ka = []; for (i = 1; i < th.length; i++) ka.push((th[i] - th[i - 1]) / Math.max(1e-6, ss[i + k] - ss[i + k - 1]));
    var ks = gauss1(Float64Array.from(ka), 1.5), mx = 0; for (i = 0; i < ks.length; i++) mx = Math.max(mx, Math.abs(ks[i]));
    if (mx < 1e-4) return {R: null, arc: 0, at: null};
    var a0 = -1, a1 = -1; for (i = 0; i < ks.length; i++) if (Math.abs(ks[i]) > 0.35 * mx) { if (a0 < 0) a0 = i; a1 = i; }
    var ang = Math.abs(th[a1 + 1] - th[a0]), arc = ss[a1 + 1 + k] - ss[a0 + k], mid = Math.round((a0 + a1) / 2) + k;
    return {R: ang > 0.1 ? arc / ang : null, arc: arc, at: C[Math.min(n - 1, mid)], deg: ang * 180 / Math.PI};
  }
  R.bendOf = bendOf;
  /* ghép hai thành đối diện thành một ống: tia từ mép ngoài của thành A đi vào trong gặp mép ngoài của thành B có pháp tuyến ngược chiều */
  function pairTracks(tracks, step) {
    var cand = [];
    for (var a = 0; a < tracks.length; a++) for (var b = 0; b < tracks.length; b++) { if (a === b) continue;
      var A = tracks[a].pts.filter(function (z) { return z.ok; }), Bp = tracks[b].pts.filter(function (z) { return z.ok; }), hits = [];
      A.forEach(function (p, i) { var best = null;
        Bp.forEach(function (q) { if (p.nox * q.nox + p.noy * q.noy > -0.8) return; var vx = q.ex - p.ex, vy = q.ey - p.ey, along = -(vx * p.nox + vy * p.noy), perp = Math.abs(vx * p.noy - vy * p.nox);
          if (along > 2 * p.t + 4 && perp < 0.75 * step && (!best || along < best.along)) best = {along: along, q: q}; });
        if (best) hits.push({i: i, od: best.along, p: p, q: best.q}); });
      if (hits.length >= Math.max(5, 0.4 * Math.min(A.length, Bp.length))) { var od = med(hits.map(function (h) { return h.od; })), mo = madv(hits.map(function (h) { return h.od; }), od);
        cand.push({a: a, b: b, hits: hits, od: od, odMad: mo, sc: hits.length / (1 + mo / Math.max(1, od) * 10)}); } }
    cand.sort(function (p, q) { return q.sc - p.sc; });
    var used = {}, pipes = [];
    cand.forEach(function (c) { if (used[c.a] || used[c.b]) return; used[c.a] = used[c.b] = 1;
      var C = c.hits.map(function (h) { return [h.p.ex - h.p.nox * h.od / 2, h.p.ey - h.p.noy * h.od / 2]; }), clen = 0;
      for (var i = 1; i < C.length; i++) clen += Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]);
      var Cx = gauss1(Float64Array.from(C.map(function (z) { return z[0]; })), 2), Cy = gauss1(Float64Array.from(C.map(function (z) { return z[1]; })), 2); C = C.map(function (z, i2) { return [Cx[i2], Cy[i2]]; });
      var turn = turnOf(C), tA = tracks[c.a], tB = tracks[c.b], bd = bendOf(C), bent = Math.abs(turn) >= 20 && bd.R != null && bd.R > 0.5 * c.od && bd.R < 12 * c.od;
      pipes.push({walls: [tA.id, tB.id], od: c.od, odMad: c.odMad, center: C, len: clen, turn: turn, bent: bent, rBend: bent ? bd.R : null, bendArc: bd.arc, bendAt: bd.at,
        tMed: [tA.tMed, tB.tMed], thin: tA.thin.length + tB.thin.length}); });
    pipes.sort(function (p, q) { return q.len - p.len; });
    pipes.forEach(function (p, i) { p.id = i + 1; });
    return pipes;
  }

  /* ---------- bản đồ bất thường trong lòng ống ---------- */
  function boxAlong(row, n, win) { // trung bình trượt bỏ NaN
    var cs = new Float64Array(n + 1), cn = new Float64Array(n + 1), o = new Float64Array(n), i, h = win >> 1;
    for (i = 0; i < n; i++) { var v = row[i]; cs[i + 1] = cs[i] + (v === v ? v : 0); cn[i + 1] = cn[i] + (v === v ? 1 : 0); }
    for (i = 0; i < n; i++) { var a = Math.max(0, i - h), b = Math.min(n, i + h + 1), c = cn[b] - cn[a]; o[i] = c > 0 ? (cs[b] - cs[a]) / c : NaN; }
    return o;
  }
  function blur2(A, W, H, sg) { // Gauss tách được, bỏ NaN
    var r = Math.max(1, Math.ceil(2.5 * sg)), k = [], j; for (j = -r; j <= r; j++) k.push(Math.exp(-0.5 * j * j / (sg * sg)));
    var T = new Float32Array(W * H), O = new Float32Array(W * H), x, y;
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) { var s = 0, w = 0; for (j = -r; j <= r; j++) { var xx = x + j; if (xx < 0 || xx >= W) continue; var v = A[y * W + xx]; if (v === v) { s += k[j + r] * v; w += k[j + r]; } } T[y * W + x] = w > 0.3 ? s / w : NaN; }
    for (y = 0; y < H; y++) for (x = 0; x < W; x++) { var s2 = 0, w2 = 0; for (j = -r; j <= r; j++) { var yy = y + j; if (yy < 0 || yy >= H) continue; var v2 = T[yy * W + x]; if (v2 === v2) { s2 += k[j + r] * v2; w2 += k[j + r]; } } O[y * W + x] = w2 > 0.3 && A[y * W + x] === A[y * W + x] ? s2 / w2 : NaN; }
    return O;
  }
  /* phần dư "ống đều" trên dải đã duỗi thẳng: hàng = vị trí ngang ống (u), cột = dọc trục (s).
     1) trừ profile ngang (trung vị dọc trục); 2) trừ xu hướng chậm dọc trục (cửa sổ dài, loại ngoại lai 3 lượt); 3) làm mờ nhẹ */
  function stripAnomaly(Rs, Ww, hS, opt) {
    var win = opt.win || 301, row = new Float64Array(Ww), buf = [], ys, xa;
    for (ys = 0; ys < hS; ys++) { buf.length = 0; for (xa = 0; xa < Ww; xa += 3) { var v = Rs[ys * Ww + xa]; if (v === v) buf.push(v); }
      var M = buf.length > 8 ? medN(buf, buf.length) : NaN; if (!(M === M)) { for (xa = 0; xa < Ww; xa++) Rs[ys * Ww + xa] = NaN; continue; }
      for (xa = 0; xa < Ww; xa++) row[xa] = Rs[ys * Ww + xa] - M;
      var m = boxAlong(row, Ww, win), r2 = new Float64Array(Ww);
      for (var it = 0; it < 3; it++) { var dv = []; for (xa = 0; xa < Ww; xa += 3) { var e = row[xa] - m[xa]; if (e === e) dv.push(Math.abs(e)); }
        var sg = dv.length ? 1.4826 * medN(dv, dv.length) + 1e-4 : 1;
        for (xa = 0; xa < Ww; xa++) { var r0 = row[xa]; r2[xa] = r0 === r0 && Math.abs(r0 - m[xa]) <= 2.5 * sg ? r0 : NaN; }
        var mn = boxAlong(r2, Ww, win); for (xa = 0; xa < Ww; xa++) if (mn[xa] === mn[xa]) m[xa] = mn[xa]; }
      for (xa = 0; xa < Ww; xa++) { var r1 = row[xa]; Rs[ys * Ww + xa] = r1 === r1 ? r1 - m[xa] : NaN; } }
    return blur2(Rs, Ww, hS, opt.sigma || 2.5);
  }
  /* đường tâm cong -> mẫu 1 px theo chiều dài, có pháp tuyến (làm trơn) */
  function centerSamples(C) {
    var n = C.length, xs = gauss1(Float64Array.from(C.map(function (c) { return c[0]; })), 1.5), ys = gauss1(Float64Array.from(C.map(function (c) { return c[1]; })), 1.5), out = [], i;
    for (i = 1; i < n; i++) { var d = Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]), k = Math.max(1, Math.round(d)); for (var j = 0; j < k; j++) { var t = j / k; out.push([xs[i - 1] + t * (xs[i] - xs[i - 1]), ys[i - 1] + t * (ys[i] - ys[i - 1])]); } }
    out.push([xs[n - 1], ys[n - 1]]);
    var m = out.length, tx = new Float64Array(m), ty = new Float64Array(m), h = 12;
    for (i = 0; i < m; i++) { var a = out[Math.max(0, i - h)], b = out[Math.min(m - 1, i + h)], u = unit(b[0] - a[0], b[1] - a[1]); tx[i] = u[0]; ty[i] = u[1]; }
    tx = gauss1(tx, 8); ty = gauss1(ty, 8);
    return out.map(function (p, k) { var u = unit(tx[k], ty[k]); return {x: p[0], y: p[1], nx: -u[1], ny: u[0]}; });
  }
  /* G: bản đồ độ đen; src: {pipes: [...] từ findPipes} | {pipe: pipeFind v1.2} | null; opt: {sigma, win, skipRows, skipCols, zt, minArea} */
  function anomalyMap(G, src, opt) {
    opt = opt || {}; src = src || {}; var W = G.W, H = G.H, D = G.D, t0 = Date.now(), Z = new Float32Array(W * H).fill(NaN), dD = new Float32Array(W * H).fill(NaN), mode, info = {}, strips = [];
    var skipRows = opt.skipRows || null, skipCols = opt.skipCols || null, Gm = G;
    var D2 = Float32Array.from(D), x, y; for (var ii = 0; ii < D2.length; ii++) if (D2[ii] < BURN + 0.01) D2[ii] = NaN;
    if (skipRows || skipCols) for (y = 0; y < H; y++) for (x = 0; x < W; x++) if ((skipRows && skipRows[y]) || (skipCols && skipCols[x])) D2[y * W + x] = NaN;
    Gm = {W: W, H: H, D: D2};
    if (src.pipes && src.pipes.length) {
      mode = 'pipes'; info.pipes = [];
      src.pipes.forEach(function (p) {
        var cs = centerSamples(p.center), half = Math.round(p.od / 2) + 4, hS = 2 * half + 1, Ww = cs.length, Rs = new Float32Array(Ww * hS);
        for (var xa = 0; xa < Ww; xa++) { var c = cs[xa]; for (var ys = 0; ys < hS; ys++) { var u = ys - half, au = Math.abs(u); Rs[ys * Ww + xa] = au >= p.od / 2 - 5 || xa < 16 || xa > Ww - 17 ? NaN : at(Gm, c.x + u * c.nx, c.y + u * c.ny); } } // bỏ 16 px hai đầu: đường tâm kém chắc ở đầu dải
        var Sm = stripAnomaly(Rs, Ww, hS, opt); strips.push({Sm: Sm, Ww: Ww, hS: hS, cs: cs, half: half}); info.pipes.push({id: p.id, len: Ww, od: p.od});
      });
    } else if (src.pipe && src.pipe.ok && src.pipe.walls && src.pipe.walls.length) {
      mode = 'straight'; var pipe = src.pipe, dir = pipe.dir, Ww2 = dir === 'h' ? W : H, Hh = dir === 'h' ? H : W, sl = pipe.slope || 0, xm = pipe.xmid, ws = pipe.walls, y0 = 0, y1 = Hh - 1;
      if (ws.length >= 2) { y0 = Math.max(0, Math.floor(Math.min(ws[0].outer, ws[1].outer)) - 4); y1 = Math.min(Hh - 1, Math.ceil(Math.max(ws[0].outer, ws[1].outer)) + 4); }
      else { var w = ws[0]; if (w.side === 'top') y0 = Math.max(0, Math.floor(w.outer) - 4); else y1 = Math.min(Hh - 1, Math.ceil(w.outer) + 4); }
      var hS2 = y1 - y0 + 1, Rs2 = new Float32Array(Ww2 * hS2).fill(NaN), Dm = Gm.D;
      for (var ys2 = 0; ys2 < hS2; ys2++) for (var xa2 = 0; xa2 < Ww2; xa2++) { var yb = Math.round(y0 + ys2 + sl * (xa2 - xm)); if (yb < 0 || yb >= Hh) continue; Rs2[ys2 * Ww2 + xa2] = dir === 'h' ? Dm[yb * W + xa2] : Dm[xa2 * W + yb]; }
      ws.forEach(function (w) { for (var yy2 = Math.round(w.outer) - 5; yy2 <= Math.round(w.outer) + 5; yy2++) { var q2 = yy2 - y0; if (q2 >= 0 && q2 < hS2) for (var xq = 0; xq < Ww2; xq++) Rs2[q2 * Ww2 + xq] = NaN; } });
      var Sm2 = stripAnomaly(Rs2, Ww2, hS2, opt); strips.push({Sm: Sm2, Ww: Ww2, hS: hS2, straight: {dir: dir, y0: y0, sl: sl, xm: xm, Hh: Hh}}); info.dir = dir; info.span = [y0, y1];
    } else {
      mode = 'general'; var q = 4, w4 = Math.ceil(W / q), h4 = Math.ceil(H / q), S4 = new Float32Array(w4 * h4).fill(NaN), i2, j2, Dg = Gm.D;
      for (j2 = 0; j2 < h4; j2++) for (i2 = 0; i2 < w4; i2++) { var ss = 0, cc = 0; for (var bb = 0; bb < q; bb++) for (var aa = 0; aa < q; aa++) { var X = i2 * q + aa, Y = j2 * q + bb; if (X >= W || Y >= H) continue; var vv = Dg[Y * W + X]; if (vv === vv) { ss += vv; cc++; } } if (cc > 4) S4[j2 * w4 + i2] = ss / cc; }
      var Bg = blur2(S4, w4, h4, 10), Rr = new Float32Array(W * H).fill(NaN);
      for (var yy = 0; yy < H; yy++) for (var xx = 0; xx < W; xx++) { var fx = Math.min(w4 - 1.001, Math.max(0, xx / q - 0.5)), fy = Math.min(h4 - 1.001, Math.max(0, yy / q - 0.5)), ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        var bgv = (Bg[iy * w4 + ix] * (1 - tx) + Bg[iy * w4 + ix + 1] * tx) * (1 - ty) + (Bg[(iy + 1) * w4 + ix] * (1 - tx) + Bg[(iy + 1) * w4 + ix + 1] * tx) * ty, v3 = Dg[yy * W + xx];
        if (v3 === v3 && bgv === bgv) Rr[yy * W + xx] = v3 - bgv; }
      strips.push({Sm: blur2(Rr, W, H, opt.sigma || 2.5), Ww: W, hS: H, general: true});
    }
    // nhiễu chung (trung vị tuyệt đối) và đưa về toạ độ ảnh
    var a = []; strips.forEach(function (st) { for (var i = 0; i < st.Sm.length; i += 7) if (st.Sm[i] === st.Sm[i]) a.push(Math.abs(st.Sm[i])); });
    var sn = a.length ? 1.4826 * medN(a, a.length) + 1e-6 : 1; info.noise = sn;
    strips.forEach(function (st) {
      var Sm = st.Sm, Ww = st.Ww, hS = st.hS, k, v;
      if (st.general) { for (k = 0; k < Sm.length; k++) if (Sm[k] === Sm[k]) { dD[k] = Sm[k]; Z[k] = Sm[k] / sn; } return; }
      if (st.straight) { var g = st.straight; for (var y = 0; y < g.Hh; y++) for (var x = 0; x < Ww; x++) { var yq = Math.round(y - g.sl * (x - g.xm)) - g.y0; if (yq < 0 || yq >= hS) continue; v = Sm[yq * Ww + x]; if (!(v === v)) continue; k = g.dir === 'h' ? y * W + x : x * W + y; dD[k] = v; Z[k] = v / sn; } return; }
      // dải cong: rải mẫu 0,5 px về ảnh
      for (var s2 = 0; s2 < Ww - 1; s2 += 0.5) { var i0 = Math.floor(s2), f = s2 - i0, c0 = st.cs[i0], c1 = st.cs[i0 + 1], cx = c0.x + f * (c1.x - c0.x), cy = c0.y + f * (c1.y - c0.y), nx = c0.nx + f * (c1.nx - c0.nx), ny = c0.ny + f * (c1.ny - c0.ny);
        for (var u2 = 0; u2 < hS - 1; u2 += 0.5) { var j0 = Math.floor(u2), g2 = u2 - j0, a00 = Sm[j0 * Ww + i0], a01 = Sm[j0 * Ww + i0 + 1], a10 = Sm[(j0 + 1) * Ww + i0], a11 = Sm[(j0 + 1) * Ww + i0 + 1];
          v = (a00 * (1 - f) + a01 * f) * (1 - g2) + (a10 * (1 - f) + a11 * f) * g2; if (!(v === v)) continue;
          var X2 = Math.round(cx + (u2 - st.half) * nx), Y2 = Math.round(cy + (u2 - st.half) * ny); if (X2 < 0 || Y2 < 0 || X2 >= W || Y2 >= H) continue;
          k = Y2 * W + X2; dD[k] = v; Z[k] = v / sn; } }
    });
    var res = {Z: Z, dD: dD, mode: mode, info: info, W: W, H: H, ms: 0};
    res.blobs = anomalyBlobs(res, opt); res.ms = Date.now() - t0;
    return res;
  }
  R.anomalyMap = anomalyMap;
  /* tách vùng: |z| ≥ zt, liên thông 8 hướng trên lưới thưa 2 px, diện tích ≥ minArea (px ảnh) */
  function anomalyBlobs(A, opt) {
    opt = opt || {}; var zt = opt.zt || 4, q = 2, W = A.W, H = A.H, w = Math.ceil(W / q), h = Math.ceil(H / q), lab = new Int32Array(w * h), out = [], minA = opt.minArea || 120, i, j;
    function z(i, j) { return A.Z[(j * q) * W + i * q]; }
    for (j = 0; j < h; j++) for (i = 0; i < w; i++) { var z0 = z(i, j); if (!(Math.abs(z0) >= zt) || lab[j * w + i]) continue;
      var sgn = z0 > 0 ? 1 : -1, st = [j * w + i], id = out.length + 1, n = 0, sx = 0, sy = 0, x0 = i, x1 = i, y0 = j, y1 = j, zp = 0, sd = 0; lab[j * w + i] = id;
      while (st.length) { var k = st.pop(), ii = k % w, jj = (k / w) | 0, zz = z(ii, jj); n++; sx += ii; sy += jj; if (ii < x0) x0 = ii; if (ii > x1) x1 = ii; if (jj < y0) y0 = jj; if (jj > y1) y1 = jj;
        if (Math.abs(zz) > Math.abs(zp)) zp = zz; sd += A.dD[(jj * q) * W + ii * q];
        for (var b = -1; b <= 1; b++) for (var a = -1; a <= 1; a++) { var i2 = ii + a, j2 = jj + b; if (i2 < 0 || j2 < 0 || i2 >= w || j2 >= h) continue; var k2 = j2 * w + i2; if (lab[k2]) continue; var z2 = z(i2, j2); if (z2 * sgn >= zt * 0.6) { lab[k2] = id; st.push(k2); } } }
      var area = n * q * q; if (area < minA) { out.push(null); continue; }
      out.push({sign: sgn, x: sx / n * q, y: sy / n * q, x0: x0 * q, x1: x1 * q + q, y0: y0 * q, y1: y1 * q + q, area: area, zPeak: zp, dDmean: sd / n}); }
    var bl = out.filter(function (b) { return b; }).sort(function (p, r) { return Math.abs(r.zPeak) * Math.sqrt(r.area) - Math.abs(p.zPeak) * Math.sqrt(p.area); }).slice(0, opt.maxBlobs || 60);
    bl.forEach(function (b, k) { b.id = k + 1; });
    return bl;
  }
  R.anomalyBlobs = anomalyBlobs;

  /* hệ số phóng đại theo EN 16407-1 (tia xuyên tiếp tuyến): M = SDD / (SDD - OFD) */
  R.magnification = function (sdd, ofd) { return sdd > 0 && ofd >= 0 && ofd < sdd ? sdd / (sdd - ofd) : 1; };
  R.darkMap = darkMap; R.normalAt = normalAt; R.profileAt = profileAt;
  R.MEAS = {version: '1.4'};
})(IRD);
if (typeof module !== 'undefined') module.exports = IRD;
