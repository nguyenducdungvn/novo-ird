/* Image Remove Deadlines - core (part 4, v1.2): giữ thành ống.
   - Phân xử line lỗi / cấu trúc vật (thành ống, mép vật, mực chất lỏng): độ trôi theo đoạn, độ lệch vị trí,
     độ đều của độ lệch, bề rộng, bản đồ line học từ nhiều ảnh, mô hình thành ống.
   - Thuật toán "Tự động giữ thành ống": hiệu chỉnh độ nhạy từng hàng bằng hệ số trơn dọc line, ước lượng
     chỉ ở chỗ nền tin cậy (không kéo trung bình hàng về giá trị nội suy) -> không làm phẳng đỉnh thành ống.
     Line chết song song thành ống: lấp theo mô hình thành ống + vân nhiễu.
   - Dò ống thẳng, mô hình thành cục bộ, đo chiều dày thành dọc trục, tự thử "giữ thành".
   - Gợi ý chụp ảnh 2.
   Quy ước: f theo quy ước âm bản (workView): vật liệu dày -> giá trị cao. Log(f) dùng làm "độ đen". */
(function (R) {
  'use strict';
  var VLO = R.VLO, VHI = R.VHI;
  R.VERSION = '1.2';
  function valid(v) { return v > VLO && v < VHI; }
  function med(a) { var b = Float64Array.from(a).sort(), n = b.length; if (!n) return NaN; return n & 1 ? b[n >> 1] : 0.5 * (b[n / 2 - 1] + b[n / 2]); }
  function madv(a, m) { if (m === undefined) m = med(a); return 1.4826 * med(Array.prototype.map.call(a, function (v) { return Math.abs(v - m); })); }
  function pct(a, p) { var b = Float64Array.from(a).sort(); return b[Math.min(b.length - 1, Math.max(0, Math.round(p / 100 * (b.length - 1))))]; }
  function box(a, r) { var n = a.length, o = new Float64Array(n), c = new Float64Array(n + 1), i; for (i = 0; i < n; i++) c[i + 1] = c[i] + a[i];
    for (i = 0; i < n; i++) { var lo = Math.max(0, i - r), hi = Math.min(n - 1, i + r); o[i] = c[hi + 1] - c[lo]; } return o; }
  /* làm trơn ~Gauss (3 lần box) có trọng số; trả về [giá trị, mật độ trọng số 0..1] */
  function smoothW(src, s, w) {
    var n = src.length, r = Math.max(1, Math.round(s * 0.5)), num = new Float64Array(n), den = new Float64Array(n), i, k;
    for (i = 0; i < n; i++) { var q = w ? w[i] : 1; if (!(src[i] === src[i])) q = 0; num[i] = q * (q ? src[i] : 0); den[i] = q; }
    for (k = 0; k < 3; k++) { num = box(num, r); den = box(den, r); }
    var out = new Float64Array(n), norm = Math.pow(2 * r + 1, 3);
    for (i = 0; i < n; i++) { out[i] = den[i] > 1e-9 ? num[i] / den[i] : NaN; den[i] /= norm; }
    return [out, den];
  }
  /* h(x) = c0(x) + c1(x)·(B(x) - B̄(x)): hồi quy q theo mức nền trong cửa sổ trơn có trọng số; c1 chỉ dùng khi mức nền biến thiên đủ (có điều chỉnh). */
  function fitLin(q, B, s, w) {
    var n = q.length, w0 = new Float64Array(n), i;
    for (i = 0; i < n; i++) w0[i] = (q[i] === q[i] && B[i] === B[i]) ? (w ? w[i] : 1) : 0;
    var r0 = smoothW(q, s, w0), mB = smoothW(B, s, w0)[0], dB = new Float64Array(n), dBq = new Float64Array(n), dBB = new Float64Array(n);
    for (i = 0; i < n; i++) { var d = B[i] - mB[i]; dB[i] = d; dBq[i] = d * (q[i] - r0[0][i]); dBB[i] = d * d; }
    var cq = smoothW(dBq, s, w0)[0], cb = smoothW(dBB, s, w0)[0], out = new Float64Array(n);
    for (i = 0; i < n; i++) { var c1 = cb[i] === cb[i] ? cq[i] / (cb[i] + 0.0025) : 0; c1 = Math.max(-0.5, Math.min(0.5, c1 || 0)); out[i] = r0[0][i] + c1 * (dB[i] === dB[i] ? dB[i] : 0); }
    return [out, r0[1]];
  }
  function rng(seed) { var s = (seed >>> 0) || 1; return function () { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
  function randn(r) { var u = 0; while (u === 0) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); }
  function interpNaN(P) { var n = P.length, o = Float64Array.from(P), i = 0, last = -1;
    for (i = 0; i < n; i++) if (o[i] === o[i]) { if (last < 0) for (var k = 0; k < i; k++) o[k] = o[i]; else for (k = last + 1; k < i; k++) o[k] = o[last] + (o[i] - o[last]) * (k - last) / (i - last); last = i; }
    if (last < 0) return o; for (k = last + 1; k < n; k++) o[k] = o[last]; return o; }
  function sampleP(P, y) { var n = P.length; if (y <= 0) return P[0]; if (y >= n - 1) return P[n - 1]; var i = Math.floor(y), t = y - i; return P[i] * (1 - t) + P[i + 1] * t; }
  /* truy cập theo khung của hướng dir: hàng = vị trí ngang qua line, cột = dọc line */
  function acc(f, W, H, dir) { return dir === 'v' ? {Ww: H, Hh: W, at: function (y, x) { return f[x * W + y]; }} : {Ww: W, Hh: H, at: function (y, x) { return f[y * W + x]; }}; }

  /* ---------- profile theo đoạn quanh một dải ---------- */
  function segProfiles(f, W, H, dir, y0, y1, S) {
    var A = acc(f, W, H, dir), Ww = A.Ww, segs = [], buf = new Float64Array(S);
    for (var s = 0; s + S <= Ww; s += S) {
      var p = new Float64Array(y1 - y0 + 1);
      for (var y = y0; y <= y1; y++) { var c = 0; for (var x = s; x < s + S; x++) { var v = A.at(y, x); if (valid(v)) buf[c++] = Math.log(v); }
        p[y - y0] = c > S * 0.4 ? med(buf.subarray(0, c)) : NaN; }
      segs.push({x: s + S / 2, p: p});
    }
    return segs;
  }

  /* ---------- đặc trưng một line: line lỗi cố định theo detector, cấu trúc thì trôi / đổi dấu ---------- */
  function lineFeatures(f, W, H, l, S) {
    S = S || 128; var A = acc(f, W, H, l.dir), Hh = A.Hh;
    var a0 = l.a0 != null ? l.a0 : l.a, b0 = l.b0 != null ? l.b0 : l.b, a = l.a, b = l.b, w = b0 - a0 + 1;
    var y0 = Math.max(0, a - 30), y1 = Math.min(Hh - 1, b + 30);
    var segs = segProfiles(f, W, H, l.dir, y0, y1, S), n = y1 - y0 + 1;
    var P = [Math.max(0, a - 5 - y0), Math.max(0, a - 2 - y0), Math.min(n - 1, b + 2 - y0), Math.min(n - 1, b + 5 - y0)];
    var ds = [], pos = [], xs = [], nseg = segs.length;
    segs.forEach(function (sg) {
      var p = sg.p, ok = true; for (var y = Math.max(0, a - 6 - y0); y <= Math.min(n - 1, b + 6 - y0); y++) if (!(p[y] === p[y])) { ok = false; break; }
      if (!ok) return;
      var V = P.map(function (i) { return p[i]; }), dv = 0, cnt = 0;
      for (y = a0 - y0; y <= b0 - y0; y++) { var s = 0; for (var i = 0; i < 4; i++) { var L = 1; for (var j = 0; j < 4; j++) if (j !== i) L *= (y - P[j]) / (P[i] - P[j]); s += L * V[i]; } dv += p[y] - s; cnt++; }
      ds.push(dv / cnt);
      // vị trí điểm bất thường mạnh nhất (thông cao 15 px)
      var q = interpNaN(p), sm = box(q, 7), best = 0, bk = 0, lo = Math.max(0, a0 - 12 - y0), hi = Math.min(n - 1, b0 + 12 - y0);
      for (y = lo; y <= hi; y++) { var h = Math.abs(q[y] - sm[y] / 15); if (h > best) { best = h; bk = y; } }
      pos.push(bk - ((a0 + b0) / 2 - y0)); xs.push(sg.x);
    });
    var out = {w: w, nseg: nseg, nval: ds.length};
    if (ds.length < 2) return out;
    var m = med(ds), sp = madv(ds, m);
    out.dev = m; out.spread = sp; out.R = Math.abs(m) / (sp + 1e-4);
    out.agree = ds.filter(function (v) { return Math.sign(v) === Math.sign(m); }).length / ds.length;
    if (ds.length >= 3) {
      var mx = xs.reduce(function (s, v) { return s + v; }, 0) / xs.length, my = pos.reduce(function (s, v) { return s + v; }, 0) / pos.length, sxx = 0, sxy = 0;
      for (var i = 0; i < xs.length; i++) { sxx += (xs[i] - mx) * (xs[i] - mx); sxy += (xs[i] - mx) * (pos[i] - my); }
      out.drift = sxx > 0 ? sxy / sxx * (A.Ww) : 0; out.posMad = madv(pos);
    } else { out.drift = 0; out.posMad = 0; }
    return out;
  }
  R.lineFeatures = lineFeatures;

  /* ---------- bản đồ line học từ nhiều ảnh (cùng detector) ----------
     learn = {serial, items: [{dir, a, b, scenes: {key: 1}, n}]}. Line thật của tấm nằm cùng chỗ ở mọi ảnh;
     cấu trúc vật đổi chỗ theo cảnh. */
  function learnAdd(learn, lines, scene) {
    learn.items = learn.items || [];
    lines.forEach(function (l) {
      var a = l.a0 != null ? l.a0 : l.a, b = l.b0 != null ? l.b0 : l.b;
      if (b - a + 1 > 15 || l.guard === 'struct') return; // dải rộng / cấu trúc: không học
      var it = learn.items.find(function (q) { return q.dir === l.dir && learnMatch(q, a, b); });
      if (!it) { it = {dir: l.dir, a: a, b: b, scenes: {}}; learn.items.push(it); }
      it.scenes[scene] = 1; it.n = Object.keys(it.scenes).length;
      var dv = l.strength === l.strength && l.strength != null ? l.strength : null;
      if (dv != null && l.kind !== 'dead' && Math.abs(dv) < 0.5) { it.devs = it.devs || {}; it.devs[scene] = +dv.toFixed(4); }
    });
    learn.scenes = learn.scenes || {}; learn.scenes[scene] = 1; learn.nScenes = Object.keys(learn.scenes).length;
    return learn;
  }
  function learnMatch(q, a, b) { var tol = Math.max(2, Math.round(0.3 * (q.b - q.a + 1))); return Math.abs(a - q.a) <= tol && Math.abs(b - q.b) <= tol; }
  function learnCount(learn, l, scene) {
    if (!learn || !learn.items) return 0; var a = l.a0 != null ? l.a0 : l.a, b = l.b0 != null ? l.b0 : l.b, n = 0;
    if (b - a + 1 > 15) return 0;
    learn.items.forEach(function (q) { if (q.dir === l.dir && learnMatch(q, a, b)) { var k = Object.keys(q.scenes).filter(function (s) { return s !== scene; }).length;
      if (k > n) { n = k; var dv = q.devs ? Object.keys(q.devs).filter(function (s) { return s !== scene; }).map(function (s) { return q.devs[s]; }) : [];
        l.learnDev = dv.length >= 2 ? med(dv) : null; } } });
    return n;
  }
  R.learnAdd = learnAdd; R.learnCount = learnCount;

  /* ---------- phân xử ----------
     Gán l.guard = 'real' | 'struct', l.guardWhy; line 'struct' bị bỏ tích (on = false) nếu opt.apply !== false.
     Nguồn chắc chắn: hiệu chuẩn (cal/both), hoặc có ở >= 2 cảnh khác trong bản đồ học. */
  var GT = {posMad: 2.5, driftMin: 6, driftW: 0.8, Rmin: 1.0, wR: 6, wWide: 12, devWide: 0.02, nLearn: 2};
  R.GUARD = GT;
  function guardLines(f, W, H, lines, opt) {
    opt = opt || {}; var pipe = opt.pipe, rep = [];
    lines.forEach(function (l) {
      var why = '', verdict = 'real', ft = null, nL = learnCount(opt.learn, l, opt.scene);
      l.learnN = nL;
      if (l.src === 'cal' || l.src === 'both') why = 'có trong hiệu chuẩn';
      else if (nL >= GT.nLearn) why = 'cùng chỗ trên ' + nL + ' cảnh khác (bản đồ học)';
      else {
        ft = lineFeatures(f, W, H, l); l.feat = ft;
        if (ft.w >= 16) { verdict = 'struct'; why = 'dải rộng ' + ft.w + ' px chỉ thấy trên ảnh (không có trong hiệu chuẩn / bản đồ học)'; }
        else if (ft.dev == null) { if (ft.w >= 6) { verdict = 'struct'; why = 'dải rộng ' + ft.w + ' px, ít dữ liệu để xác nhận'; } else why = 'ít dữ liệu, giữ như line lỗi'; }
        else {
          var w = ft.w, r = [];
          if (ft.posMad >= GT.posMad) r.push('vị trí dao động ' + ft.posMad.toFixed(1) + ' px');
          if (Math.abs(ft.drift) >= Math.max(GT.driftMin, GT.driftW * w) && ft.nval >= 3) r.push('trôi ' + Math.abs(ft.drift).toFixed(0) + ' px dọc line');
          if (ft.R < GT.Rmin && w >= GT.wR) r.push('độ lệch không đều (đổi dấu)');
          if (w >= GT.wWide && Math.abs(ft.dev) < GT.devWide) r.push('dải rộng ' + w + ' px, lệch nhỏ');
          if (r.length) { verdict = 'struct'; why = 'giống cấu trúc vật: ' + r.join('; '); }
          else why = 'cố định theo detector (trôi ' + Math.abs(ft.drift).toFixed(0) + ' px, lệch ' + (ft.dev * 100).toFixed(1) + '%)';
        }
      }
      // mô hình thành ống: line song song thành, nằm trong vùng thành, được mô hình giải thích
      if (verdict === 'real' && pipe && pipe.ok && l.dir === pipe.dir && !(l.src === 'cal' || l.src === 'both') && nL < GT.nLearn) {
        var z = structZone(pipe), inZ = 0; for (var y = Math.max(0, l.a); y <= Math.min(z.length - 1, l.b); y++) inZ = Math.max(inZ, z[y]);
        if (inZ) { var LM = localModel(pipe, l.a, l.b, pipe.bad), a0 = l.a0 != null ? l.a0 : l.a, b0 = l.b0 != null ? l.b0 : l.b;
          if (LM && LM.name === 'wall') { var dv = 0, c = 0; for (y = a0; y <= b0; y++) { var mv = LM.f(y); if (mv === mv && pipe.raw[y] === pipe.raw[y]) { dv += pipe.raw[y] - mv; c++; } }
            dv = c ? dv / c : 0; var thr = Math.max(0.004, 3 * LM.rms);
            if (Math.abs(dv) < thr) { verdict = 'struct'; why = 'trùng ' + (inZ === 2 ? 'mực chất lỏng' : 'thành ống') + ', mô hình thành giải thích được (lệch ' + (dv * 100).toFixed(2) + '%)'; } } }
      }
      l.guard = verdict; l.guardWhy = why;
      if (verdict === 'struct' && opt.apply !== false && !l.forced) { l.on = false; l.kind = l.kind || 'gain'; }
      rep.push({id: l.id, dir: l.dir, a: l.a, b: l.b, guard: verdict, why: why});
    });
    return rep;
  }
  R.guardLines = guardLines;

  /* ---------- dò ống thẳng ----------
     Profile ngang qua trục (trung vị theo đoạn, đã bù nghiêng). Thành ống: mép ngoài (dốc lên từ nền) + đỉnh tiếp tuyến trong
     (cực đại "độ đen" gần mép ngoài). Trả về {ok, dir (hướng thành = hướng line song song thành), slope, xmid, prof, raw, bad, walls[], fluid}. */
  function pipeFind(f, W, H, lines, opt) {
    opt = opt || {}; var best = null;
    ['h', 'v'].forEach(function (dir) {
      var A = acc(f, W, H, dir), Ww = A.Ww, Hh = A.Hh, S = 128;
      var bad = new Uint8Array(Hh), badC = new Uint8Array(Ww);
      (lines || []).forEach(function (l) { if (l.on === false && l.guard === 'struct') return; var tgt = l.dir === dir ? bad : badC, n = l.dir === dir ? Hh : Ww; for (var y = Math.max(0, l.a); y <= Math.min(n - 1, l.b); y++) tgt[y] = 1; });
      var segs = [], buf = new Float64Array(S);
      for (var s = 0; s + S <= Ww; s += S) { var p = new Float64Array(Hh);
        for (var y = 0; y < Hh; y++) { var c = 0; for (var x = s; x < s + S; x += 2) { if (badC[x]) continue; var v = A.at(y, x); if (valid(v)) buf[c++] = Math.log(v); } p[y] = c > S / 2 * 0.5 ? med(buf.subarray(0, c)) : NaN; }
        segs.push({x: s + S / 2, p: p}); }
      // tham chiếu & độ dịch từng đoạn (tương quan gradient)
      var lowv = Infinity; segs.forEach(function (sg) { for (var y = 0; y < Hh; y++) if (sg.p[y] < lowv) lowv = sg.p[y]; });
      if (!isFinite(lowv)) return;
      var fillLow = function (p) { var o = Float64Array.from(p); for (var y = 0; y < Hh; y++) if (!(o[y] === o[y])) o[y] = lowv - 0.3; for (y = 0; y < Hh; y++) if (bad[y]) o[y] = NaN; return interpNaN(o); };
      var sm = segs.map(function (sg) { return smoothW(fillLow(sg.p), 2)[0]; });
      var ref = new Float64Array(Hh); for (var y2 = 0; y2 < Hh; y2++) ref[y2] = med(sm.map(function (p) { return p[y2]; }));
      var gr = function (p) { var g = new Float64Array(Hh); for (var y = 1; y < Hh - 1; y++) g[y] = p[y + 1] - p[y - 1]; return g; }, gR = gr(ref), sh = [], wt = [];
      sm.forEach(function (p) { var g = gr(p), bk = 0, bv = -1e300, cs = [];
        for (var k = -40; k <= 40; k++) { var c = 0; for (var y = 45; y < Hh - 45; y++) c += g[y] * gR[y - k]; cs.push(c); if (c > bv) { bv = c; bk = k; } }
        var i = bk + 40, d = 0; if (i > 0 && i < cs.length - 1) { var den = cs[i - 1] - 2 * cs[i] + cs[i + 1]; if (den < 0) d = 0.5 * (cs[i - 1] - cs[i + 1]) / den; }
        sh.push(bk + d); wt.push(Math.max(0, bv)); });
      var a = 0, b = 0;
      for (var it = 0; it < 3; it++) { var rs = sh.map(function (v, i) { return v - (a + b * segs[i].x); }), md = madv(rs, 0) + 0.3, sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (var i = 0; i < segs.length; i++) { var w = wt[i] * (Math.abs(rs[i]) < 3 * md ? 1 : 0), xx = segs[i].x; sw += w; sx += w * xx; sy += w * sh[i]; sxx += w * xx * xx; sxy += w * xx * sh[i]; }
        var dd = sw * sxx - sx * sx; if (sw > 0 && Math.abs(dd) > 1e-9) { b = (sw * sxy - sx * sy) / dd; a = (sy - b * sx) / sw; } }
      if (Math.abs(b) > 0.2) b = 0;
      var xmid = Ww / 2, raw = new Float64Array(Hh);
      for (y = 0; y < Hh; y++) { var vv = []; segs.forEach(function (sg) { var q = sampleP(sg.p, y + b * (sg.x - xmid)); if (q === q) vv.push(q); }); raw[y] = vv.length >= Math.max(2, segs.length * 0.3) ? med(vv) : NaN; }
      var prof = Float64Array.from(raw); for (y = 0; y < Hh; y++) if (!(prof[y] === prof[y])) prof[y] = lowv - 0.3; for (y = 0; y < Hh; y++) if (bad[y]) prof[y] = NaN; prof = interpNaN(prof);
      var ft = pipeFeatures(prof, raw);
      var res = {dir: dir, slope: b, xmid: xmid, prof: prof, raw: raw, bad: bad, Ww: Ww, Hh: Hh, walls: ft.walls, fluid: ft.fluid, span: ft.span, contrast: ft.contrast, ok: ft.walls.length > 0, angleDeg: Math.atan(b) * 180 / Math.PI};
      res.sc = ft.walls.reduce(function (s, w) { return s + 10 + Math.min(10, w.prom * 20); }, 0) + ft.contrast;
      if (!best || res.sc > best.sc) best = res;
    });
    if (best && best.ok) {
      best.walls.forEach(function (w) { w.model = wallModel(best, w); });
      // thành không dựng được mô hình (khớp kém) -> bỏ: thường là mép vật khác, không phải thành ống
      best.walls = best.walls.filter(function (w) { return w.model && w.model.rms < 0.03 && w.model.t > 4; });
      best.ok = best.walls.length > 0;
      if (best.walls.length < 2) best.fluid = null;
    }
    return best;
  }
  R.pipeFind = pipeFind;

  /* tìm các thành trong profile "độ đen" P (cao = nhiều vật liệu) */
  function pipeFeatures(prof, raw) {
    var Hh = prof.length, Ps = smoothW(prof, 1.5)[0], out = {walls: [], fluid: null, span: null, contrast: 0};
    var hi = pct(Ps, 98), lo = pct(Ps, 2); out.contrast = hi - lo; if (out.contrast < 0.1) return out;
    var d = new Float64Array(Hh); for (var y = 1; y < Hh - 1; y++) d[y] = (Ps[y + 1] - Ps[y - 1]) / 2;
    var dm = madv(Array.prototype.slice.call(d, 2, Hh - 2), 0) + 1e-5;
    // cặp mép ngoài (dốc mạnh) -> đỉnh (cực đại cục bộ) phía vật liệu
    var cands = [];
    for (y = 3; y < Hh - 3; y++) { var ad = Math.abs(d[y]); if (ad < 8 * dm || ad < 0.004) continue; if (ad < Math.abs(d[y - 1]) || ad < Math.abs(d[y + 1])) continue;
      var dirIn = d[y] > 0 ? 1 : -1; // vật liệu ở phía y tăng nếu dốc lên
      // đỉnh: cực đại của Ps trong khoảng 3..120 px vào trong, sau đó giảm rõ (lòng ống)
      var pk = -1, pv = -1e9; for (var k = 2; k <= 160; k++) { var yy = y + dirIn * k; if (yy < 1 || yy >= Hh - 1) break; if (Ps[yy] > pv) { pv = Ps[yy]; pk = yy; } if (Ps[yy] < pv - 0.04 && pk >= 0) break; }
      if (pk < 0) continue; var t = Math.abs(pk - y); if (t < 8) continue;
      // lòng ống: sau đỉnh 10..40 px phải thấp hơn rõ
      var yIn = pk + dirIn * Math.min(40, Math.max(10, t)); if (yIn < 0 || yIn >= Hh) continue;
      var prom = pv - Ps[yIn]; if (prom < 0.03) continue;
      // phía nền: trước mép phải thấp hơn đỉnh rõ
      var yOut = y - dirIn * Math.min(20, Math.max(6, t / 2)); if (yOut < 0 || yOut >= Hh) continue;
      if (pv - Ps[yOut] < 0.1) continue;
      cands.push({side: dirIn > 0 ? 'top' : 'bottom', edge: y, outer: y, inner: pk, t: t, prom: prom, rise: pv - Ps[yOut], slope: ad});
    }
    // chọn cặp thành đối diện tốt nhất (top trước, bottom sau, khoảng cách hợp lý); nếu không có cặp thì lấy 1 thành mạnh nhất
    var tops = cands.filter(function (c) { return c.side === 'top'; }), bots = cands.filter(function (c) { return c.side === 'bottom'; }), bestP = null;
    tops.forEach(function (tp) { bots.forEach(function (bt) { var gap = bt.inner - tp.inner; if (gap < 2 * Math.max(tp.t, bt.t) || gap > 0.98 * Hh) return;
      var sim = Math.min(tp.t, bt.t) / Math.max(tp.t, bt.t), sc = (tp.prom + bt.prom) * (0.5 + sim) + 0.001 * gap;
      if (!bestP || sc > bestP.sc) bestP = {sc: sc, w: [tp, bt]}; }); });
    var walls = bestP ? bestP.w : cands.length ? [cands.sort(function (p, q) { return q.prom * q.rise - p.prom * p.rise; })[0]] : [];
    walls.forEach(function (w) {
      // tinh chỉnh dưới px
      var y = w.inner, a = Ps[y - 1], b = Ps[y], c = Ps[y + 1], den = a - 2 * b + c; if (den < 0) w.inner = y + 0.5 * (a - c) / den;
      var e = w.outer, g = function (k) { return Math.abs(d[k]); }; a = g(e - 1); b = g(e); c = g(e + 1); den = a - 2 * b + c; if (den < 0) w.outer = e + 0.5 * (a - c) / den;
      w.t = Math.abs(w.inner - w.outer);
    });
    out.walls = walls;
    if (walls.length === 2) {
      out.span = [walls[0].outer, walls[1].outer];
      // mực chất lỏng: bậc sắc trong lòng ống
      var y0 = Math.round(walls[0].inner + 12), y1 = Math.round(walls[1].inner - 12), sh = smoothW(prof, 1.2)[0], so = smoothW(prof, 8)[0], bs = 0, by = null, st = [];
      for (y = y0 + 4; y < y1 - 4; y++) { var s1 = sh[y + 3] - sh[y - 3], s2 = so[y + 3] - so[y - 3]; st.push(Math.abs(sh[y + 1] - sh[y])); if (Math.abs(s1) > bs && Math.abs(s1) > 2 * Math.abs(s2 - s1) + 0.005) { bs = Math.abs(s1); by = y; } }
      if (by != null && st.length) { var nm = madv(st, 0) + 1e-5, fr = (walls[1].inner - by) / Math.max(1, walls[1].inner - walls[0].inner); if (bs > 10 * nm && fr > 0.08 && fr < 0.92) out.fluid = {y: by, step: bs, frac: fr}; }
    }
    return out;
  }

  /* ---------- mô hình thành ống cục bộ ----------
     độ đen D(y) = c0 + c1·(y-ym) + k·mờ(dây cung vành khuyên) + kw·mờ(dây cung lòng ống) */
  function chord(yy, side, yo, t, Rr) {
    var s = side === 'top' ? yy - yo : yo - yy, u = Rr - s, r = Rr - t;
    if (u >= Rr) return [0, 0];
    var ca = 2 * Math.sqrt(Math.max(0, Rr * Rr - u * u)) - (Math.abs(u) < r ? 2 * Math.sqrt(r * r - u * u) : 0), cb = Math.abs(u) < r ? 2 * Math.sqrt(r * r - u * u) : 0;
    return [ca, cb];
  }
  function wallEval(p, side, Rr, ys) {
    var yo = p[0], t = Math.max(1, p[1]), k = p[2], c0 = p[3], c1 = p[4], sg = Math.max(0.4, Math.abs(p[5])), kw = p[6], k2 = p[7] || 0;
    var lo = ys[0] - 4 * sg - 1, hi = ys[ys.length - 1] + 4 * sg + 1, st = 0.25, n = Math.ceil((hi - lo) / st) + 1, A = new Float64Array(n), i;
    for (i = 0; i < n; i++) { var c = chord(lo + i * st, side, yo, t, Rr); A[i] = k * c[0] + k2 * c[0] * c[0] + kw * c[1]; }
    var r = Math.ceil(3 * sg / st), ker = [], ks = 0; for (var j = -r; j <= r; j++) { var v = Math.exp(-0.5 * Math.pow(j * st / sg, 2)); ker.push(v); ks += v; }
    var ym = (ys[0] + ys[ys.length - 1]) / 2;
    return ys.map(function (y) { var ci = Math.round((y - lo) / st), s = 0; for (var j = -r; j <= r; j++) s += ker[j + r] * A[Math.min(n - 1, Math.max(0, ci + j))]; return c0 + c1 * (y - ym) + s / ks; });
  }
  function nelder(fn, x0, step, it) {
    var n = x0.length, S = [x0.slice()], i, j; for (i = 0; i < n; i++) { var x = x0.slice(); x[i] += step[i]; S.push(x); }
    var F = S.map(fn);
    for (var k = 0; k < (it || 600); k++) {
      var idx = F.map(function (v, i) { return i; }).sort(function (a, b) { return F[a] - F[b]; }); S = idx.map(function (i) { return S[i]; }); F = idx.map(function (i) { return F[i]; });
      var c = new Array(n).fill(0); for (i = 0; i < n; i++) for (j = 0; j < n; j++) c[j] += S[i][j] / n;
      var xr = c.map(function (v, j) { return v + (v - S[n][j]); }), fr = fn(xr);
      if (fr < F[0]) { var xe = c.map(function (v, j) { return v + 2 * (v - S[n][j]); }), fe = fn(xe); if (fe < fr) { S[n] = xe; F[n] = fe; } else { S[n] = xr; F[n] = fr; } }
      else if (fr < F[n - 1]) { S[n] = xr; F[n] = fr; }
      else { var xc = c.map(function (v, j) { return v + 0.5 * (S[n][j] - v); }), fc = fn(xc);
        if (fc < F[n]) { S[n] = xc; F[n] = fc; } else for (i = 1; i <= n; i++) { S[i] = S[i].map(function (v, j) { return S[0][j] + 0.5 * (v - S[0][j]); }); F[i] = fn(S[i]); } }
      if (Math.abs(F[n] - F[0]) < 1e-12 * (1 + Math.abs(F[0]))) break;
    }
    var i0 = F.indexOf(Math.min.apply(null, F)); return {x: S[i0], f: F[i0]};
  }
  function wallModel(pipe, w) {
    var Hh = pipe.Hh, side = w.side, other = pipe.walls.find(function (q) { return q !== w; });
    var Rr = other ? Math.abs(other.outer - w.outer) / 2 : Math.max(8 * w.t, 200);
    var y0 = Math.max(0, Math.round(side === 'top' ? w.outer - 16 : w.inner - Math.max(30, w.t))), y1 = Math.min(Hh - 1, Math.round(side === 'top' ? w.inner + Math.max(30, w.t) : w.outer + 16));
    var ys = [], ds = []; for (var y = y0; y <= y1; y++) if (!pipe.bad[y] && pipe.raw[y] === pipe.raw[y]) { ys.push(y); ds.push(pipe.raw[y]); }
    if (ys.length < 15) return null;
    var bg = side === 'top' ? ds[0] : ds[ds.length - 1], pk = Math.max.apply(null, ds), cp = 2 * Math.sqrt(Math.max(1, Rr * Rr - Math.pow(Rr - w.t, 2))), k0 = Math.max(1e-5, (pk - bg) / cp);
    var fn = function (p) { if (p[1] < 2 || p[5] < 0.3 || p[5] > 8) return 1e9; var m = wallEval(p, side, Rr, ys), s = 0; for (var i = 0; i < ys.length; i++) { var e = m[i] - ds[i]; s += e * e; } return s; };
    var bestR = null, k20 = -0.3 * k0 / cp;
    [[0, 0], [-0.3 * k0, 0], [0.3 * k0, 0], [0, k20], [-0.3 * k0, k20]].forEach(function (q) { var r = nelder(fn, [w.outer, w.t, k0, bg, 0, 1.5, q[0], q[1]], [2, 2, k0 * 0.2, 0.05, 0.001, 0.5, k0 * 0.1 + 1e-5, Math.abs(k20) * 0.3 + 1e-8], 900); if (!bestR || r.f < bestR.f) bestR = r; });
    for (var rep = 0; rep < 2; rep++) { var r2 = nelder(fn, bestR.x, bestR.x.map(function (v, i) { return [0.5, 0.5, Math.abs(v) * 0.05 + 1e-6, 0.01, 0.0005, 0.2, Math.abs(v) * 0.1 + 1e-5, Math.abs(v) * 0.1 + 1e-8][i]; }), 900); if (r2.f < bestR.f) bestR = r2; }
    var yall = []; for (y = y0; y <= y1; y++) yall.push(y);
    return {y0: y0, y1: y1, p: bestR.x, Rr: Rr, rms: Math.sqrt(bestR.f / ys.length), val: Float64Array.from(wallEval(bestR.x, side, Rr, yall)), outer: bestR.x[0], t: bestR.x[1], blur: Math.abs(bestR.x[5])};
  }
  R.wallModel = wallModel;
  function structZone(pipe) {
    var z = new Uint8Array(pipe.Hh); if (!pipe || !pipe.ok) return z;
    pipe.walls.forEach(function (w) { var top = w.inner > w.outer, lo = Math.floor(Math.min(w.outer, w.inner) - (top ? 6 : 4)), hi = Math.ceil(Math.max(w.outer, w.inner) + (top ? 4 : 6)); for (var y = Math.max(0, lo); y <= Math.min(pipe.Hh - 1, hi); y++) z[y] = 1; });
    if (pipe.fluid) for (var y = Math.max(0, pipe.fluid.y - 5); y <= Math.min(pipe.Hh - 1, pipe.fluid.y + 5); y++) z[y] = 2;
    return z;
  }
  R.structZone = structZone;
  function lsq(X, d) { var n = X[0].length, A = [], i, r, c; for (r = 0; r < n; r++) A.push(new Float64Array(n + 1));
    for (i = 0; i < X.length; i++) for (r = 0; r < n; r++) { for (c = 0; c < n; c++) A[r][c] += X[i][r] * X[i][c]; A[r][n] += X[i][r] * d[i]; }
    for (c = 0; c < n; c++) { var p = c; for (r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; var tmp = A[c]; A[c] = A[p]; A[p] = tmp; if (Math.abs(A[c][c]) < 1e-14) return null;
      for (r = 0; r < n; r++) if (r !== c) { var q = A[r][c] / A[c][c]; for (var k = c; k <= n; k++) A[r][k] -= q * A[c][k]; } }
    return A.map(function (row, i) { return row[n] / row[i]; }); }
  function erf(x) { var s = Math.sign(x); x = Math.abs(x); var t = 1 / (1 + 0.3275911 * x); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }
  /* mô hình cục bộ quanh dải [a,b] trên profile của ống: đa thức bậc 3 / bậc thang mờ / thành ống; chọn theo AIC */
  function localModel(pipe, a, b, bad) {
    var raw = pipe.raw, Hh = raw.length, m = 14, y0 = Math.max(0, a - m), y1 = Math.min(Hh - 1, b + m), ys = [], ds = [], cand = [], yc = (a + b) / 2;
    for (var y = y0; y <= y1; y++) if (!(bad && bad[y]) && (y < a || y > b) && raw[y] === raw[y]) { ys.push(y); ds.push(raw[y]); }
    if (ys.length >= 8) {
      var X = ys.map(function (y) { var u = (y - yc) / m; return [1, u, u * u, u * u * u]; }), c = lsq(X, ds);
      if (c) cand.push({name: 'poly', np: 4, f: function (y) { var u = (y - yc) / m; return c[0] + c[1] * u + c[2] * u * u + c[3] * u * u * u; }});
      var bs = null;
      for (var s0 = a - 2; s0 <= b + 2; s0 += 0.5) [0.8, 1.3, 2].forEach(function (sg) {
        var X2 = ys.map(function (y) { return [1, (y - yc) / m, 0.5 * (1 + erf((y - s0) / (Math.SQRT2 * sg)))]; }), c2 = lsq(X2, ds); if (!c2) return;
        var e = 0; for (var i = 0; i < ys.length; i++) { var q = c2[0] + c2[1] * X2[i][1] + c2[2] * X2[i][2] - ds[i]; e += q * q; } if (!bs || e < bs.e) bs = {e: e, c2: c2, s0: s0, sg: sg}; });
      if (bs) cand.push({name: 'step', np: 5, f: function (y) { return bs.c2[0] + bs.c2[1] * (y - yc) / m + bs.c2[2] * 0.5 * (1 + erf((y - bs.s0) / (Math.SQRT2 * bs.sg))); }});
    }
    (pipe.walls || []).forEach(function (w) { var M = w.model; if (!M || a - 3 < M.y0 || b + 3 > M.y1) return;
      cand.push({name: 'wall', np: 8, wall: w, f: function (y) { if (!(y >= M.y0 && y <= M.y1)) return NaN; var u = y - M.y0, i = Math.floor(u), t = u - i; return i + 1 < M.val.length ? M.val[i] * (1 - t) + M.val[i + 1] * t : M.val[i]; }}); });
    var best = null;
    cand.forEach(function (c) { var e = 0, n = 0; for (var i = 0; i < ys.length; i++) { var v = c.f(ys[i]); if (!(v === v)) continue; e += Math.pow(v - ds[i], 2); n++; }
      if (n < 6) return; c.rms = Math.sqrt(e / n); c.crit = n * Math.log(e / n + 1e-14) + 2 * c.np; if (!best || c.crit < best.crit) best = c; });
    // trong vùng thành: ưu tiên mô hình thành ống (đa thức khớp hai bên nhưng không thấy được đỉnh thành nằm trong dải)
    var wc = cand.find(function (c) { return c.name === 'wall' && c.rms != null; });
    if (wc && best && best !== wc && wc.rms < Math.max(0.02, 2.5 * best.rms)) best = wc;
    return best;
  }
  R.localModel = localModel;

  /* ---------- thuật toán "Tự động giữ thành ống" (dải ngang; dải dọc được chuyển vị bởi applyBands) ----------
     Với mỗi hàng của dải: q(x) = log(g) - nền(x). Nền: mô hình cục bộ của ống (khi line song song thành và nằm trong vùng thành)
     hoặc bậc ba qua 4 nhóm hàng tốt. Trọng số theo độ tin của nền (độ dốc hai bên khớp nhau). Hệ số lệch h(x) = trung bình trơn
     có trọng số, bền (loại ngoại lai), cửa sổ ~64 px, nới dần khi thiếu chỗ tin cậy. Sửa: log(g) - h(x). Dữ liệu thật của hàng
     (đỉnh thành, chỉ thị, hạt nhiễu) được giữ nguyên; chỉ bỏ độ lệch biến đổi chậm. Hàng mất tín hiệu: nền + vân nhiễu. */
  function bandKeep(g, W, H, band, ctx) {
    var a = band.a, b = band.b, l = band.line || {}, opt = (ctx && ctx.opt) || {};
    if (a < 1 || b > H - 2) return R.bandAuto11 ? R.bandAuto11(g, W, H, band, ctx) : undefined;
    var sg = opt.keepSigma || 64;
    function sideMean(y0, y1) { var v = new Float64Array(W).fill(NaN), n = new Float64Array(W), s = new Float64Array(W), c = 0;
      for (var y = y0; y <= y1; y++) { if (y < 0 || y >= H) continue; if (ctx && ctx.maskT && ctx.maskT[y * W] && (y < a || y > b)) continue; c++;
        for (var x = 0; x < W; x++) { var q = g[y * W + x]; if (valid(q)) { s[x] += Math.log(q); n[x]++; } } }
      if (!c) return null; for (var x2 = 0; x2 < W; x2++) if (n[x2] >= Math.max(1, c * 0.6)) v[x2] = s[x2] / n[x2]; return {v: v, yc: (y0 + y1) / 2}; }
    var S1 = sideMean(a - 3, a - 1), S2 = sideMean(b + 1, b + 3), S1b = sideMean(a - 7, a - 5), S2b = sideMean(b + 5, b + 7);
    if (!S1 && !S2) return;
    // mô hình ống (chỉ khi line song song thành)
    var pipe = ctx && ctx.pipe, km = keepModel(pipe, a, b, l, W, H), LM = km.LM, inZ = km.inZ, slope = km.slope, xmid = km.xmid, y;
    var x, r1 = null, r2 = null, ex = new Float64Array(W);
    if (LM) {
      r1 = new Float64Array(W); r2 = new Float64Array(W);
      for (x = 0; x < W; x++) { r1[x] = S1 ? S1.v[x] - LM.f(S1.yc - slope * (x - xmid)) : NaN; r2[x] = S2 ? S2.v[x] - LM.f(S2.yc - slope * (x - xmid)) : NaN; }
      if (!S1) r1 = r2; if (!S2) r2 = r1; r1 = smoothW(r1, 4)[0]; r2 = smoothW(r2, 4)[0];
      for (x = 0; x < W; x++) ex[x] = Math.abs(r1[x] - r2[x]);
      ex = smoothW(ex, 6)[0];
    } else {
      for (x = 0; x < W; x++) { var s1 = S1 && S1b ? (S1.v[x] - S1b.v[x]) / 4 : 0, s2 = S2 && S2b ? (S2b.v[x] - S2.v[x]) / 4 : 0; ex[x] = (s1 - s2) * (b - a + 4) / 4; }
      ex = smoothW(ex, 8)[0]; for (x = 0; x < W; x++) ex[x] = Math.abs(ex[x]);
    }
    var sigN = ctx && ctx.sigPix ? ctx.sigPix : 0.01, s0 = LM ? Math.max(0.003, sigN / 2) : Math.max(0.003, 1.5 * sigN * (b - a + 4) / 4 / Math.sqrt(24));
    for (x = 0; x < W; x++) if (ex[x] === ex[x]) ex[x] = Math.max(0, ex[x] - 0.7 * s0); // bỏ phần do nhiễu
    var Pc = [], Vs = []; [S1b, S1, S2, S2b].forEach(function (S) { if (S) { Pc.push(S.yc); Vs.push(S.v); } });
    function base(y, x) {
      if (LM) { var t = (y - (S1 ? S1.yc : a)) / (((S2 ? S2.yc : b) - (S1 ? S1.yc : a)) || 1); return LM.f(y - slope * (x - xmid)) + r1[x] * (1 - t) + r2[x] * t; }
      var P = [], V = []; for (var i = 0; i < Pc.length; i++) { var v = Vs[i][x]; if (v === v) { P.push(Pc[i]); V.push(v); } }
      if (!P.length) return NaN; if (P.length === 1) return V[0];
      var s = 0; for (i = 0; i < P.length; i++) { var L = 1; for (var j = 0; j < P.length; j++) if (j !== i) L *= (y - P[j]) / (P[i] - P[j]); s += L * V[i]; }
      var lo = Math.min.apply(null, V), hi = Math.max.apply(null, V), pad = 2 * sigN; return Math.min(hi + pad, Math.max(lo - pad, s));
    }
    var w = new Float64Array(W); for (x = 0; x < W; x++) w[x] = ex[x] === ex[x] ? 1 / (1 + 4 * Math.pow(ex[x] / s0, 2)) : 0;
    // nhiễu tham chiếu cho vân nhiễu (cao tần của hàng tốt sát dải)
    var refRow = S1 ? S1.v : S2.v, hpRef = [], smR = smoothW(refRow, 2)[0]; for (x = 0; x < W; x += 2) if (refRow[x] === refRow[x]) hpRef.push(refRow[x] - smR[x]);
    var sigTex = hpRef.length > 50 ? madv(hpRef, 0) * Math.sqrt(3) : sigN, rnd = rng(9173 + a * 31 + W);
    var stats = ctx ? (ctx.keepStats = ctx.keepStats || []) : [];
    var shrink = !!LM || (opt.keepShrink !== false && (function () { var c = 0; for (var x = 0; x < W; x++) if (w[x] < 0.5) c++; return c > 0.5 * W; })());
    var q = new Float64Array(W), Bv = new Float64Array(W), raw = new Float64Array(W), g0 = g.slice(a * W, (b + 1) * W), relWs = [];
    for (y = a; y <= b; y++) {
      var o = y * W, nv = 0;
      for (x = 0; x < W; x++) { var v0 = g[o + x]; raw[x] = valid(v0) ? Math.log(v0) : NaN; Bv[x] = base(y, x); q[x] = raw[x] - Bv[x]; if (raw[x] === raw[x]) nv++; }
      var wr = Float64Array.from(w), h = null, dens = null;
      for (var it = 0; it < 3; it++) { var res = fitLin(q, Bv, sg, wr); h = res[0]; dens = res[1];
        var rr = []; for (x = 0; x < W; x += 3) if (q[x] === q[x] && h[x] === h[x] && w[x] > 0.3) rr.push(q[x] - h[x]);
        var md = (rr.length > 20 ? madv(rr, 0) : 0.05) + 1e-6; for (x = 0; x < W; x++) wr[x] = w[x] * (q[x] === q[x] && h[x] === h[x] && Math.abs(q[x] - h[x]) < 3 * md ? 1 : 0.03); }
      var weak = false; for (x = 0; x < W; x++) if (!(dens[x] > 0.12)) { weak = true; break; }
      if (weak) { var res2 = smoothW(q, Math.max(sg * 4, W / 4), wr), res3 = smoothW(q, W, wr);
        for (x = 0; x < W; x++) if (!(dens[x] > 0.12)) h[x] = res2[1][x] > 0.04 ? res2[0][x] : res3[1][x] > 0.02 ? res3[0][x] : NaN; }
      var hs = [], ws = 0; for (x = 0; x < W; x++) if (h[x] === h[x]) { hs.push(h[x]); if (raw[x] === raw[x]) ws += w[x]; }
      var hm = hs.length ? med(hs) : 0, relW = ws / Math.max(1, nv);
      // mất tín hiệu? lệch quá lớn hoặc line đã phân loại chết, hoặc nhiễu hàng sau sửa >> nhiễu tham chiếu
      var hpRow = [], cr = new Float64Array(W); for (x = 0; x < W; x++) cr[x] = raw[x] - (h[x] === h[x] ? h[x] : 0);
      var smC = smoothW(cr, 2)[0]; for (x = 0; x < W; x += 2) if (cr[x] === cr[x] && smC[x] === smC[x]) hpRow.push(cr[x] - smC[x]);
      var nRow = hpRow.length > 50 ? madv(hpRow, 0) * Math.sqrt(3) : sigTex;
      var dead = l.kind === 'dead' || Math.abs(hm) > Math.log(3) || nRow > 2.5 * Math.max(sigTex, 1e-4) || nRow < 0.3 * sigTex || nv < W * 0.05;
      stats.push({dead: dead, h: hm, live: dead ? 0 : ws / W});
      if (dead && !LM && l.kind !== 'dead' && R.bandAuto11 && !ctx.noDelegate) { // hàng mất tín hiệu: xử lý cả dải như line chết của v1.1
        for (var yb = a; yb <= b; yb++) for (x = 0; x < W; x++) g[yb * W + x] = g0[(yb - a) * W + x];
        l.kind = 'dead'; return R.bandAuto11(g, W, H, band, ctx); }
      // cả hàng không có chỗ nền tin cậy (line chạy dọc cấu trúc): dùng hệ số học được, nếu không có thì giữ nguyên hàng
      var learnedH = opt.learnGain && l.id != null && opt.learnGain[l.dir + (y)] ;
      if (!dead && relW < 0.08 && !LM && learnedH == null) {
        var wu = new Float64Array(W).fill(1), hu = null; for (var it2 = 0; it2 < 3; it2++) { var ru = fitLin(q, Bv, sg, wu); hu = ru[0];
          var rr2 = []; for (x = 0; x < W; x += 3) if (q[x] === q[x] && hu[x] === hu[x]) rr2.push(q[x] - hu[x]); var md2 = (rr2.length > 20 ? madv(rr2, 0) : 0.05) + 1e-6;
          for (x = 0; x < W; x++) wu[x] = q[x] === q[x] && hu[x] === hu[x] && Math.abs(q[x] - hu[x]) < 3 * md2 ? 1 : 0.03; }
        var hum = []; for (x = 0; x < W; x++) if (hu[x] === hu[x] && raw[x] === raw[x]) hum.push(hu[x]); var hmu = hum.length ? med(hum) : 0;
        var exs = []; for (x = 0; x < W; x++) if (ex[x] === ex[x] && raw[x] === raw[x]) exs.push(ex[x]); var exm = exs.length ? med(exs) : 1;
        if (Math.abs(hmu) > Math.max(0.03, 3 * exm)) { h = hu; hm = hmu; relW = 1; if (ctx) ctx.strongFallback = (ctx.strongFallback || 0) + 1; }
      }
      if (!dead && relW < 0.08 && !LM) { if (learnedH != null) { for (x = 0; x < W; x++) h[x] = learnedH; hm = learnedH; } else { stats.push({dead: false, h: 0, live: 0, kept: true}); if (ctx) ctx.keptRows = (ctx.keptRows || 0) + 1; relWs.push(0); continue; } }
      var useLearn = opt.useLearnDev === true && l.learnDev != null && y >= (l.a0 != null ? l.a0 : a) && y <= (l.b0 != null ? l.b0 : b) && Math.abs(hm - l.learnDev) < Math.max(0.02, Math.abs(l.learnDev));
      for (x = 0; x < W; x++) {
        var i = o + x, val;
        if (dead) { if (!(Bv[x] === Bv[x])) continue; val = Bv[x] + sigTex * randn(rnd); }
        else { if (!(raw[x] === raw[x]) || !(h[x] === h[x])) continue; var hx = h[x], tau = shrink ? 2 * (ex[x] === ex[x] ? ex[x] : 0) + (LM ? 1.5 * LM.rms : 0) : 0;
          if (tau > 0) { var hs2 = Math.sign(hx) * Math.max(0, Math.abs(hx) - tau); if (useLearn && Math.abs(hs2) < 0.5 * Math.abs(hx)) hs2 = l.learnDev; hx = hs2; } val = raw[x] - hx; }
        g[i] = Math.exp(val);
      }
      if (ctx && ctx.srcMark) ctx.srcMark.push({y: y, mode: dead ? (LM ? 5 : 2) : 4});
      relWs.push(dead ? 1 : relW);
    }
    // ngoài vùng thành ống mà cả dải thiếu chỗ nền tin cậy: dùng cách của v1.1 (sửa được line, ít rủi ro làm phẳng cấu trúc ở đây)
    var mrw = relWs.length ? relWs.reduce(function (p, v) { return p + v; }, 0) / relWs.length : 1;
    if (!LM && !inZ && mrw < 0.25 && R.bandAuto11 && !(ctx && ctx.noDelegate)) {
      for (var yb2 = a; yb2 <= b; yb2++) for (x = 0; x < W; x++) g[yb2 * W + x] = g0[(yb2 - a) * W + x];
      if (ctx) ctx.delegated = (ctx.delegated || 0) + 1;
      return R.bandAuto11(g, W, H, band, ctx);
    }
  }
  R.bandKeep = bandKeep;
  /* mô hình cục bộ dùng cho dải [a,b] của line l (khung W×H), nếu line song song thành ống và nằm trong vùng thành */
  function keepModel(pipe, a, b, l, W, H) {
    var r = {LM: null, inZ: false, slope: 0, xmid: 0};
    if (!(pipe && pipe.ok && pipe.dir === l.dir && pipe.Hh === H && pipe.Ww === W)) return r;
    var z = structZone(pipe); for (var y = Math.max(0, a); y <= Math.min(H - 1, b); y++) if (z[y]) r.inZ = true;
    if (!r.inZ) return r;
    var LM = localModel(pipe, a, b, pipe.bad); r.slope = pipe.slope; r.xmid = pipe.xmid;
    if (LM && LM.rms > 0.02) LM = null;
    if (LM && LM.wall && Math.abs((a + b) / 2 - LM.wall.outer) < (b - a) / 2 + 4) LM = null; // mép ngoài: vị trí mép không đủ chính xác
    if (LM) for (var yq = a - 3; yq <= b + 3; yq++) if (!(LM.f(yq) === LM.f(yq))) { LM = null; break; }
    r.LM = LM; return r;
  }
  R.keepModel = keepModel;

  /* ---------- tự thử giữ thành ống ----------
     Cấy line giả (lệch nhạy ×0,85 và chết) lên mép ngoài / giữa thành / đỉnh tiếp tuyến trong, ở đoạn không có line thật,
     sửa bằng thuật toán id, so với ảnh trước khi cấy: % giữ độ cao đỉnh thành, lệch chiều dày (px), sai số / nhiễu. */
  function wallSelfTest(id, f, W, H, lines, pipe, opt) {
    opt = opt || {}; if (!pipe || !pipe.ok) return null;
    var dir = pipe.dir, A = acc(f, W, H, dir), Ww = A.Ww, Hh = A.Hh, bad = new Uint8Array(Hh), badC = new Uint8Array(Ww);
    lines.forEach(function (l) { if (l.on === false) return; var t = l.dir === dir ? bad : badC, n = l.dir === dir ? Hh : Ww; for (var y = Math.max(0, l.a); y <= Math.min(n - 1, l.b); y++) t[y] = 1; });
    // đoạn dọc trục không có line cắt ngang, dài nhất (tối đa 768)
    var bs = 0, be = -1, cs = -1; for (var x = 0; x <= Ww; x++) { var ok = x < Ww && !badC[x]; if (ok && cs < 0) cs = x; if (!ok && cs >= 0) { if (x - cs > be - bs) { bs = cs; be = x - 1; } cs = -1; } }
    var x0 = bs + 4, x1 = Math.min(be - 4, x0 + 768), Wt = x1 - x0; if (Wt < 192) return null;
    var tests = [], sig = opt.sigPix || R.pixNoise(f, W, H);
    pipe.walls.forEach(function (w) {
      var tg = [{pos: 'đỉnh tiếp tuyến trong', y: Math.round(w.inner)}, {pos: 'mép ngoài', y: Math.round(w.outer)}, {pos: 'giữa thành', y: Math.round((w.outer + w.inner) / 2)}];
      tg.forEach(function (t) { ['gain', 'dead'].forEach(function (kind) {
        var yy = null; [0, 1, -1, 2, -2, 3, -3].some(function (d) { for (var y = t.y + d - 1 - 6; y <= t.y + d + 1 + 6; y++) if (y < 0 || y >= Hh || bad[y]) return false; yy = t.y + d; return true; });
        if (yy === null) { tests.push({side: w.side, pos: t.pos, kind: kind, skip: 'trùng line thật'}); return; }
        var lo = Math.max(0, Math.round(Math.min(w.inner, w.outer) - 45)), hi = Math.min(Hh - 1, Math.round(Math.max(w.inner, w.outer) + 45)), hS = hi - lo + 1;
        var strip = new Float32Array(Wt * hS); for (var y = 0; y < hS; y++) for (var x = 0; x < Wt; x++) strip[y * Wt + x] = A.at(lo + y, x0 + x);
        var truth = Float32Array.from(strip), a = yy - 1 - lo, b = yy + 1 - lo, rd = rng(77 + yy);
        for (y = a; y <= b; y++) for (x = 0; x < Wt; x++) { var i = y * Wt + x; strip[i] = kind === 'dead' ? 2000 * (1 + 0.03 * randn(rd)) : strip[i] * 0.85 * (1 + 0.02 * Math.sin(x / 90)); }
        var fl = [{dir: 'h', a: a - 2, b: b + 2, a0: a, b0: b, kind: kind, src: 'img', on: true, id: 900}];
        var sp = subPipe(pipe, lo, hS, x0, Wt);
        var ro = R.runAlgo(id, strip, Wt, hS, fl, {pipe: sp, sigPix: sig}), out = ro.g; if (opt.debug) opt.debug.push({t: t.pos, kind: kind, a: a, b: b, iw: Math.round(w.inner - lo), km: R.keepModel(sp, a - 2, b + 2, fl[0], Wt, hS)});
        var pT = colMed(truth, Wt, hS), pF = colMed(out, Wt, hS), iw = Math.round(w.inner - lo), inward = w.side === 'top' ? 1 : -1;
        var depth = function (p) { var pk = -1e9; for (var k = -2; k <= 2; k++) pk = Math.max(pk, p[Math.max(0, Math.min(hS - 1, iw + k))]); return pk - p[Math.max(0, Math.min(hS - 1, iw + inward * Math.max(15, Math.round(w.t))))]; };
        var dT = depth(pT), dF = depth(pF), tw = function (p) { return profileWall(p, w.side, iw, Math.round(w.outer - lo)); }, wT = tw(pT), wF = tw(pF);
        var se = 0, n = 0; for (y = fl[0].a; y <= fl[0].b; y++) for (x = 0; x < Wt; x++) { var t1 = truth[y * Wt + x], t2 = out[y * Wt + x]; if (valid(t1) && t2 > 0) { se += Math.pow(Math.log(t2) - Math.log(t1), 2); n++; } }
        var pd = 0; for (y = fl[0].a; y <= fl[0].b; y++) pd = Math.max(pd, Math.abs(pF[y] - pT[y]));
        tests.push({side: w.side, pos: t.pos, kind: kind, keepDepth: dT > 0.005 ? dF / dT : 1, dThick: wT.t != null && wF.t != null ? wF.t - wT.t : null, err: n ? Math.sqrt(se / n) / sig : NaN, profDev: pd});
      }); });
    });
    var ok = tests.filter(function (t) { return !t.skip; });
    if (!ok.length) return {tests: tests, n: 0};
    var kd = ok.map(function (t) { return Math.min(1.5, Math.max(0, t.keepDepth)); }), dts = ok.filter(function (t) { return t.dThick != null; }).map(function (t) { return Math.abs(t.dThick); });
    return {tests: tests, n: ok.length, keepWall: Math.min.apply(null, kd.map(function (v) { return 1 - Math.abs(1 - v); })), keepWallMean: kd.reduce(function (s, v) { return s + (1 - Math.abs(1 - v)); }, 0) / kd.length,
      dThickMax: dts.length ? Math.max.apply(null, dts) : 0, profDevMax: Math.max.apply(null, ok.map(function (t) { return t.profDev; }))};
  }
  R.wallSelfTest = wallSelfTest;
  function colMed(Ar, Ww, Hh) { var p = new Float64Array(Hh), b = []; for (var y = 0; y < Hh; y++) { b.length = 0; for (var x = 0; x < Ww; x += 2) { var v = Ar[y * Ww + x]; if (valid(v)) b.push(Math.log(v)); } p[y] = b.length ? med(b) : NaN; } return p; }
  function subPipe(pipe, lo, hS, x0, Wt) {
    var sp = {ok: true, dir: 'h', slope: pipe.slope, xmid: pipe.xmid - x0, Hh: hS, Ww: Wt, walls: [], fluid: null, raw: Float64Array.from(pipe.raw.slice(lo, lo + hS)), prof: Float64Array.from(pipe.prof.slice(lo, lo + hS)), bad: new Uint8Array(hS)};
    pipe.walls.forEach(function (w) { var q = {side: w.side, outer: w.outer - lo, inner: w.inner - lo, t: w.t, prom: w.prom};
      if (w.model) { var M = w.model; q.model = Object.assign({}, M, {y0: M.y0 - lo, y1: M.y1 - lo}); } sp.walls.push(q); });
    return sp;
  }
  function profileWall(p, side, iw, ow) {
    var n = p.length, ps = smoothW(interpNaN(p), 1)[0], inner = null, mv = -1e9, y;
    for (y = Math.max(1, iw - 6); y <= Math.min(n - 2, iw + 6); y++) if (ps[y] > mv) { mv = ps[y]; inner = y; }
    if (inner !== null) { var a = ps[inner - 1], b = ps[inner], c = ps[inner + 1], den = a - 2 * b + c; if (den < 0) inner += 0.5 * (a - c) / den; }
    var outer = null, m = 0; if (ow != null) { for (y = Math.max(1, ow - 6); y <= Math.min(n - 2, ow + 6); y++) { var d = Math.abs(ps[y + 1] - ps[y - 1]); if (d > m) { m = d; outer = y; } }
      if (outer !== null && outer > 1 && outer < n - 2) { var g = function (k) { return Math.abs(ps[k + 1] - ps[k - 1]); }, a2 = g(outer - 1), b2 = g(outer), c2 = g(outer + 1), den2 = a2 - 2 * b2 + c2; if (den2 < 0) outer += 0.5 * (a2 - c2) / den2; } }
    return {inner: inner, outer: outer, t: inner != null && outer != null ? Math.abs(inner - outer) : null};
  }
  R.profileWall = profileWall;

  /* ---------- đo chiều dày thành dọc trục ống ---------- */
  function wallThickness(f, W, H, pipe, opt) {
    opt = opt || {}; if (!pipe || !pipe.ok) return null;
    var A = acc(f, W, H, pipe.dir), Ww = A.Ww, Hh = A.Hh, step = opt.step || 48, half = opt.half || 24, out = [];
    pipe.walls.forEach(function (w) {
      var pts = [];
      for (var xc = half; xc < Ww - half; xc += step) {
        var sh = pipe.slope * (xc - pipe.xmid), lo = Math.max(0, Math.round(Math.min(w.inner, w.outer) + sh - 30)), hi = Math.min(Hh - 1, Math.round(Math.max(w.inner, w.outer) + sh + 30));
        var p = new Float64Array(hi - lo + 1), buf = [], nv = 0;
        for (var y = lo; y <= hi; y++) { buf.length = 0; for (var x = xc - half; x < xc + half; x++) { var v = A.at(y, x); if (valid(v)) buf.push(Math.log(v)); } p[y - lo] = buf.length > half ? med(buf) : NaN; if (p[y - lo] === p[y - lo]) nv++; }
        if (nv < p.length * 0.8) { pts.push({x: xc, t: null, skip: 'thiếu dữ liệu'}); continue; }
        var oo = Math.round(w.outer + sh - lo) + (w.side === 'top' ? -12 : 12), outV = p[Math.max(0, Math.min(p.length - 1, oo))], refO = pipe.raw[Math.round(w.outer) + (w.side === 'top' ? -12 : 12)];
        if (!(outV === outV) && !(refO === refO)) {} else if (!(outV === outV) !== !(refO === refO) || Math.abs(outV - refO) > 0.12) { pts.push({x: xc, t: null, skip: 'chồng vật khác'}); continue; }
        var pr = profileWall(p, w.side, Math.round(w.inner + sh - lo), Math.round(w.outer + sh - lo));
        // kiểm tra hợp lệ: đỉnh phải nằm gần vị trí dự kiến
        if (pr.t != null && Math.abs(pr.t - w.t) > Math.max(6, 0.6 * w.t)) pr.t = null;
        pts.push({x: xc, t: pr.t, inner: pr.inner != null ? pr.inner + lo : null, outer: pr.outer != null ? pr.outer + lo : null});
      }
      var ts = pts.map(function (q) { return q.t; }).filter(function (v) { return v != null; }), mdn = ts.length ? med(ts) : null, mad = ts.length > 3 ? madv(ts, mdn) : 0;
      var lim = mdn != null ? Math.max(2, 0.1 * mdn, 3 * mad) : null, flags = [], cur = null;
      pts.forEach(function (q) { var thin = q.t != null && mdn != null && q.t < mdn - lim;
        if (thin) { if (!cur) cur = {x0: q.x - step / 2, x1: q.x + step / 2, tMin: q.t}; else { cur.x1 = q.x + step / 2; cur.tMin = Math.min(cur.tMin, q.t); } } else if (cur) { flags.push(cur); cur = null; } });
      if (cur) flags.push(cur);
      out.push({side: w.side, pts: pts, tMed: mdn, tMad: mad, lim: lim, thin: flags, nValid: ts.length});
    });
    return out;
  }
  R.wallThickness = wallThickness;
  /* profile trung bình ngang qua ống (độ đen) trên đoạn [x0,x1] dọc trục */
  function crossProfile(f, W, H, pipe, x0, x1) {
    var A = acc(f, W, H, pipe.dir), Hh = A.Hh, p = new Float64Array(Hh), buf = [];
    for (var y = 0; y < Hh; y++) { buf.length = 0; for (var x = x0; x < x1; x += 2) { var yy = Math.round(y + pipe.slope * (x - pipe.xmid)); if (yy < 0 || yy >= Hh) continue; var v = A.at(yy, x); if (valid(v)) buf.push(Math.log(v)); } p[y] = buf.length > 3 ? med(buf) : NaN; }
    return p;
  }
  R.crossProfile = crossProfile;

  /* ---------- gợi ý chụp ảnh 2 ----------
     Với mỗi hướng có line thật: tìm độ dịch d (px, vuông góc line) nhỏ nhất sao cho
     (1) chỗ lỗi ở ảnh 1 rơi vào chỗ tốt ở ảnh 2, (2) thành ống / mực chất lỏng không nằm trên line ở ảnh 2,
     (3) chịu được sai số đặt tấm ±tol mm. Kèm gợi ý xoay tấm 90° khi line chạy dọc thành ống. */
  function suggestShot2(lines, pipe, W, H, opt) {
    opt = opt || {}; var pitch = opt.pitch || 0.139, tolMm = opt.tolMm == null ? 3 : opt.tolMm, maxMm = opt.maxMm || 60, marg = opt.margin == null ? 2 : opt.margin;
    var act = lines.filter(function (l) { return l.guard !== 'struct' && (l.on !== false || l.guard === 'real'); }), res = {dirs: [], pitch: pitch, tolMm: tolMm};
    ['h', 'v'].forEach(function (dir) {
      var ls = act.filter(function (l) { return l.dir === dir; }); if (!ls.length) return;
      var N = dir === 'h' ? H : W, badA = new Uint8Array(N), imp = new Uint8Array(N), hasImp = false, onWall = [];
      ls.forEach(function (l) { for (var y = Math.max(0, l.a - marg); y <= Math.min(N - 1, l.b + marg); y++) badA[y] = 1; });
      if (pipe && pipe.ok && pipe.dir === dir) { var z = structZone(pipe); for (var y = 0; y < N; y++) if (z[y]) { imp[y] = 1; hasImp = true; }
        ls.forEach(function (l) { for (var y = l.a; y <= l.b; y++) if (z[y]) { onWall.push(l.id); break; } }); }
      var maxPx = Math.round(maxMm / pitch), tolPx = Math.round(tolMm / pitch), M = 2 * maxPx + 1, conf = new Float64Array(M), ci = new Float64Array(M);
      for (var d = -maxPx; d <= maxPx; d++) { var c = 0, cc = 0;
        for (y = 0; y < N; y++) { var y2 = y + d; if (y2 < 0 || y2 >= N) continue; if (badA[y] && badA[y2]) c++; if (imp[y] && badA[y2]) cc++; }
        conf[d + maxPx] = c; ci[d + maxPx] = cc; }
      // phủ chỗ lỗi: tỉ lệ hàng lỗi của ảnh 1 rơi vào hàng tốt ở ảnh 2; chọn d có độ phủ tốt nhất kể cả khi đặt lệch ±tol
      var nBad = 0; for (y = 0; y < N; y++) if (badA[y]) nBad++;
      var cov = function (d) { return d < -maxPx || d > maxPx ? 0 : 1 - conf[d + maxPx] / Math.max(1, nBad); };
      var best = null;
      for (d = -maxPx; d <= maxPx; d++) { if (Math.abs(d) < 3) continue; var rob = 1; for (var k = -tolPx; k <= tolPx; k++) rob = Math.min(rob, cov(d + k));
        var sc = rob - 0.12 * Math.abs(d) / maxPx - (ci[d + maxPx] > 0 ? 0.03 : 0);
        if (!best || sc > best.sc) best = {d: d, sc: sc, rob: rob, cov: cov(d), imp: ci[d + maxPx]}; }
      var pick = best ? {d: best.d, safe: tolPx, imp: best.imp} : null, note = '';
      if (best && best.imp > 0) note = 'thành ống ở ảnh 2 vẫn chạm line ' + best.imp + ' px';
      var cands = []; for (d = -maxPx; d <= maxPx; d++) if (d && conf[d + maxPx] === 0) cands.push({d: d});
      // phương án xoay tấm 180°: điểm vật ở hàng y (ảnh 1) nằm ở hàng N-1-y+d trên tấm (ảnh 2)
      var c180 = new Float64Array(2 * maxPx + 1); for (d = -maxPx; d <= maxPx; d++) { var cc2 = 0; for (y = 0; y < N; y++) { if (!badA[y]) continue; var y3 = N - 1 - y + d; if (y3 >= 0 && y3 < N && badA[y3]) cc2++; } c180[d + maxPx] = cc2; }
      var cov2 = function (d) { return d < -maxPx || d > maxPx ? 0 : 1 - c180[d + maxPx] / Math.max(1, nBad); }, b180 = null;
      for (d = -maxPx; d <= maxPx; d++) { var rb = 1; for (var k2 = -tolPx; k2 <= tolPx; k2++) rb = Math.min(rb, cov2(d + k2)); var sc2 = rb - 0.12 * Math.abs(d) / maxPx;
        if (!b180 || sc2 > b180.sc) b180 = {d: d, sc: sc2, rob: rb, cov: cov2(d)}; }
      // độ dịch tối thiểu (bỏ qua sai số đặt tấm)
      var minAbs = cands.length ? cands.slice().sort(function (p, q) { return Math.abs(p.d) - Math.abs(q.d); })[0] : null;
      res.dirs.push({dir: dir, nLines: ls.length, hasImp: hasImp, onWall: onWall, note: note,
        pick: pick ? {px: pick.d, mm: +(pick.d * pitch).toFixed(1), tolMm: tolMm, cover: best.cov, robust: best.rob} : null,
        min: minAbs ? {px: minAbs.d, mm: +(minAbs.d * pitch).toFixed(1)} : null,
        rot180: b180 ? {px: b180.d, mm: +(b180.d * pitch).toFixed(1), cover: b180.cov, robust: b180.rob} : null});
    });
    res.rotate = res.dirs.some(function (d) { return pipe && pipe.ok && d.dir === pipe.dir && d.onWall.length; });
    res.text = shotText(res);
    return res;
  }
  function shotText(res) {
    var t = [], dh = res.dirs.find(function (d) { return d.dir === 'h'; }), dv = res.dirs.find(function (d) { return d.dir === 'v'; });
    function mm(px) { return Math.abs(px * res.pitch).toFixed(0); }
    function pc(p) { return p.robust >= 0.999 ? 'phủ hết chỗ lỗi kể cả khi đặt lệch ±' + p.tolMm + ' mm' : (p.cover >= 0.999 ? 'phủ hết chỗ lỗi nếu đặt đúng' : 'phủ ' + Math.round(p.cover * 100) + '% chỗ lỗi') + ', còn ≥ ' + Math.round(p.robust * 100) + '% khi đặt lệch ±' + p.tolMm + ' mm'; }
    if (dh && dh.pick) t.push('Dịch tấm theo phương DỌC của ảnh ' + mm(dh.pick.px) + ' mm (vật hiện ' + (dh.pick.px > 0 ? 'thấp xuống' : 'cao lên') + ' ' + Math.abs(dh.pick.px) + ' px trên ảnh 2): ' + pc(dh.pick) + '.');
    if (dv && dv.pick) t.push('Dịch tấm theo phương NGANG của ảnh ' + mm(dv.pick.px) + ' mm (vật hiện ' + (dv.pick.px > 0 ? 'lệch phải' : 'lệch trái') + ' ' + Math.abs(dv.pick.px) + ' px trên ảnh 2): ' + pc(dv.pick) + '.');
    if (dh && dv && dh.pick && dv.pick) t.push('Có line cả hai phương: dịch chéo, làm cả hai độ dịch trên trong cùng một lần chụp.');
    var r1 = dh && dh.rot180, r2 = dv && dv.rot180;
    if (r1 || r2) t.push('Nếu chụp lại với tấm XOAY 180°: so với vị trí đối xứng, dịch thêm' + (r1 ? ' ' + mm(r1.px) + ' mm theo phương dọc (' + pc({cover: r1.cover, robust: r1.robust, tolMm: res.tolMm}) + ')' : '') + (r1 && r2 ? ',' : '') + (r2 ? ' ' + mm(r2.px) + ' mm theo phương ngang (' + pc({cover: r2.cover, robust: r2.robust, tolMm: res.tolMm}) + ')' : '') + '. Xoay mà dịch tuỳ ý thì các line đối xứng của tấm có thể chồng nhau.');
    if (res.rotate) t.push('Có line chạy dọc thành ống: nếu bố trí được, xoay tấm 90° để line cắt ngang trục ống. Khi đó phần lấp chạy dọc trục ống, không làm méo thành.');
    [dh, dv].forEach(function (d) { if (d && d.note) t.push((d.dir === 'h' ? 'Phương dọc: ' : 'Phương ngang: ') + d.note + '.'); });
    if (!t.length) t.push('Không cần chụp ảnh 2: không có line lỗi cần bù.');
    else t.push('Giữ nguyên nguồn, khoảng cách nguồn – tấm và thời gian chụp như ảnh 1. Mở cả hai ảnh trong app, app sẽ tự căn khớp và ghép.');
    return t;
  }
  R.suggestShot2 = suggestShot2;
})(IRD);
/* Đăng ký thuật toán: "Tự động" của v1.2 = giữ thành ống; bản v1.1 giữ lại với mã auto11 */
(function (R) {
  'use strict';
  var old = R.ALGOS.find(function (a) { return a.id === 'auto'; });
  if (old && !R.bandAuto11) {
    R.bandAuto11 = old.fn; old.id = 'auto11'; old.name = 'Tự động v1.1 (kết hợp)';
    old.desc = 'Thuật toán tự động của v1.1. Có thể làm phẳng đỉnh thành ống khi line chạy dọc thành; giữ để đối chiếu.';
    var keep = function (g, W, H, band, ctx) {
      var cur = R._cur; ctx.pipe = ctx.opt && ctx.opt.pipe !== undefined ? ctx.opt.pipe : (cur && cur.n === W * H ? cur.pipe : null);
      ctx.sigPix = (ctx.opt && ctx.opt.sigPix) || (cur && cur.n === W * H ? cur.sigPix : 0) || 0.01;
      var l = band.line || {}, km = R.keepModel(ctx.pipe, band.a, band.b, l, W, H);
      ctx.v12 = ctx.v12 || {keep: 0, v11: 0, onWall: []};
      // line nằm dọc trong vùng thành ống có mô hình dùng được: giữ thành (lệch nhạy: bỏ độ lệch trơn; chết: lấp theo mô hình khi mô hình rất khớp)
      var useKeep = km.LM && (l.kind !== 'dead' || (km.LM.name === 'wall' && km.LM.rms <= 0.008));
      if (km.inZ) ctx.v12.onWall.push({id: l.id, dir: l.dir, a: band.a, b: band.b, kind: l.kind, model: km.LM ? km.LM.name : null, how: useKeep ? 'keep' : 'v11'});
      if (useKeep) { ctx.v12.keep++; return R.bandKeep(g, W, H, band, ctx); }
      ctx.v12.v11++; return R.bandAuto11(g, W, H, band, ctx);
    };
    R.ALGOS.unshift({id: 'auto', name: 'Tự động giữ thành ống (v1.2)', fn: keep,
      desc: 'Mặc định v1.2. Line nằm dọc trong vùng thành ống: dùng mô hình thành ống làm nền, chỉ bỏ độ lệch trơn của line, giữ nguyên đỉnh thành, hạt nhiễu và chỉ thị (line chết: lấp theo mô hình thành khi mô hình khớp tốt). Các line khác: như Tự động v1.1. Dải bị phân xử là cấu trúc vật (thành ống, mép vật) không bị sửa.'});
  }
})(IRD);
if (typeof module !== 'undefined') module.exports = IRD;
/* Đánh giá v1.2: thêm điều kiện giữ thành ống (khi app tìm thấy ống) */
(function (R) {
  'use strict';
  var base = R.resultStatus;
  R.THRESH.wallOk = 0.9; R.THRESH.wallMin = 0.75; R.THRESH.dThickOk = 1.5; R.THRESH.dThickMax = 3;
  R.resultStatus = function (m) {
    var st = base(m); if (!m || m.keepWall == null || st.level === 'na' || m.wallRel === false) return st; // chỉ xét khi có line nằm dọc thành ống
    var T = R.THRESH, kw = m.keepWall, dt = m.dThick || 0, why = st.why.slice();
    if (kw < T.wallOk || dt > T.dThickOk) why.push('giữ thành ống ' + Math.round(kw * 100) + '%, lệch chiều dày ' + dt.toFixed(1) + ' px');
    var lv = st.level;
    if (lv === 'dat' && (kw < T.wallOk || dt > T.dThickOk)) lv = 'than_trong';
    if (lv !== 'chi_xem' && (kw < T.wallMin || dt > T.dThickMax)) lv = 'chi_xem';
    return {level: lv, text: {dat: 'Đạt', than_trong: 'Dùng thận trọng', chi_xem: 'Chỉ để xem'}[lv], why: why};
  };
})(IRD);
if (typeof module !== 'undefined') module.exports = IRD;
