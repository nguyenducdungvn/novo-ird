/* Image Remove Deadlines - core (part 1): TIFF NOVO, tiện ích, dò line lỗi, bản đồ hiệu chuẩn
   Chạy được trong trình duyệt (main + Worker) và node. Không phụ thuộc thư viện ngoài. */
var IRD = (typeof IRD !== 'undefined') ? IRD : {};
(function (R) {
  'use strict';
  R.VERSION = '1.0';

  /* ---------------- TIFF ---------------- */
  var TSIZE = {1:1,2:1,3:2,4:4,5:8,6:1,7:1,8:2,9:4,10:8,11:4,12:8,16:8};
  function readTiff(buf) {
    var u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var le = u8[0] === 0x49; if (!le && u8[0] !== 0x4D) throw new Error('Không phải file TIFF');
    if (dv.getUint16(2, le) !== 42) throw new Error('TIFF không hợp lệ (BigTIFF chưa hỗ trợ)');
    var ifd = dv.getUint32(4, le), n = dv.getUint16(ifd, le), tags = [];
    for (var i = 0; i < n; i++) {
      var p = ifd + 2 + 12 * i, tag = dv.getUint16(p, le), type = dv.getUint16(p + 2, le), cnt = dv.getUint32(p + 4, le);
      var sz = (TSIZE[type] || 1) * cnt, off = sz <= 4 ? p + 8 : dv.getUint32(p + 8, le);
      tags.push({tag: tag, type: type, count: cnt, bytes: u8.slice(off, off + sz), valOff: off});
    }
    function val(t, k) {
      var e = tags.find(function (x) { return x.tag === t; }); if (!e) return undefined;
      var d = new DataView(e.bytes.buffer), s = TSIZE[e.type], out = [];
      for (var j = 0; j < e.count; j++) {
        var o = j * s;
        out.push(e.type === 3 ? d.getUint16(o, le) : e.type === 4 ? d.getUint32(o, le) : e.type === 1 ? d.getUint8(o) : d.getUint32(o, le));
      }
      return k === 'all' ? out : out[0];
    }
    var W = val(256), H = val(257), bps = val(258), comp = val(259) || 1;
    if (bps !== 16) throw new Error('Chỉ hỗ trợ ảnh 16-bit (file này ' + bps + '-bit)');
    if (comp !== 1) throw new Error('Chỉ hỗ trợ TIFF không nén');
    var so = val(273, 'all'), sc = val(279, 'all');
    var px = new Uint16Array(W * H), k = 0;
    for (var s = 0; s < so.length; s++) {
      var o2 = so[s], m = sc[s] / 2;
      for (var q = 0; q < m && k < px.length; q++, k++) px[k] = dv.getUint16(o2 + 2 * q, le);
    }
    var xml = '', e5 = tags.find(function (x) { return x.tag === 51151; });
    if (e5) xml = utf8(e5.bytes).replace(/\0+$/, '');
    var info = parseNovoXml(xml);
    return {W: W, H: H, px: px, tags: tags, le: le, raw: u8, stripOffsets: so, stripCounts: sc, xml: xml, info: info};
  }
  function utf8(b) {
    if (typeof TextDecoder !== 'undefined') return new TextDecoder('utf-8').decode(b);
    return Buffer.from(b).toString('utf8');
  }
  function enc(s) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s);
    return new Uint8Array(Buffer.from(s, 'utf8'));
  }
  function attr(xml, el, a) {
    var m = new RegExp('<' + el + '\\b[^>]*\\b' + a + '="([^"]*)"').exec(xml); return m ? m[1] : null;
  }
  function parseNovoXml(xml) {
    if (!xml) return {novo: false};
    var tagVal = function (name) {
      var m = new RegExp('Name="' + name.replace(/[()]/g, '\\$&') + '"[^>]*>\\s*<Data\\.\\d+ Value="([^"]*)"').exec(xml); return m ? m[1] : null;
    };
    return {
      novo: true, negative: attr(xml, 'imageinfo', 'Negative'), rot: +(attr(xml, 'CropInfo', 'r') || 0),
      cx: +(attr(xml, 'CropInfo', 'cx') || 0), cy: +(attr(xml, 'CropInfo', 'cy') || 0),
      grab: attr(xml, 'GeneralInfo', 'GrabTime'), folder: attr(xml, 'GeneralInfo', 'Folder'),
      label: attr(xml, 'GeneralInfo', 'LabelName'), serial: attr(xml, 'Detector', 'SerialNumber'),
      source: attr(xml, 'RadiationSource', 'SourceName'), exposure: attr(xml, 'Integration', 'Exposure'),
      calib: attr(xml, 'GeneralInfo', 'LastCorrectionTime'), sop: tagVal('SOPInstanceUID'), imageType: tagVal('ImageType'),
      pixel: tagVal('ImagerPixelSpacing')
    };
  }
  R.readTiff = readTiff; R.parseNovoXml = parseNovoXml;

  function randUid() {
    var a = []; for (var i = 0; i < 16; i++) a.push(Math.floor(Math.random() * 256)); return a.join('.');
  }
  /* Tạo XML bản DERIVED: ImageType = DERIVED\PRIMARY, SOPInstanceUID mới, thêm DerivationDescription. */
  function derivedXml(xml, desc) {
    if (!xml) return xml;
    var x = xml.replace(/(Name="ImageType"[^>]*>\s*<Data\.\d+ Value=")ORIGINAL/, '$1DERIVED');
    x = x.replace(/(Name="SOPInstanceUID"[^>]*>\s*<Data\.\d+ Value=")[^"]*/, '$1' + randUid());
    desc = String(desc || '').replace(/[<>&"]/g, ' ').slice(0, 1000);
    var m = /<group\.7>([\s\S]*?)<\/group\.7>/.exec(x);
    if (m) {
      var nTag = (m[1].match(/<Tag\.\d+ /g) || []).length + 1;
      var ind = (/\n(\s*)<Tag\.1 /.exec(m[1]) || [0, '            '])[1];
      var add = ind + '<Tag.' + nTag + ' Group="0x0008" uId="0x2111" PrivateCreator="" Type="10" Name="DerivationDescription" Version="DICONDE10">\n' +
        ind + '    <Data.' + nTag + ' Value="' + desc + '"/>\n' + ind + '</Tag.' + nTag + '>\n';
      x = x.replace(/(\s*)<\/group\.7>/, '\n' + add.replace(/\n$/, '') + '$1</group.7>');
    }
    return x;
  }
  R.derivedXml = derivedXml;

  /* Bản "y nguyên": chép nguyên byte file gốc, chỉ thay dữ liệu điểm ảnh tại vị trí dải dữ liệu. */
  function writeRawCopy(T, out16) {
    var u = new Uint8Array(T.raw), dv = new DataView(u.buffer), k = 0;
    for (var s = 0; s < T.stripOffsets.length; s++) {
      var o = T.stripOffsets[s], m = T.stripCounts[s] / 2;
      for (var q = 0; q < m && k < out16.length; q++, k++) dv.setUint16(o + 2 * q, out16[k], T.le);
    }
    return u;
  }
  /* Ghi lại TIFF với cùng bố cục NOVO: header, dữ liệu ở byte 8, IFD, giá trị ngoài IFD. Thẻ 51151 có thể thay. */
  function writeNovoTiff(T, out16, newXml) {
    var le = true, W = T.W, H = T.H, dataLen = W * H * 2;
    var tags = T.tags.map(function (t) { return {tag: t.tag, type: t.type, count: t.count, bytes: t.bytes}; });
    function setTag(tag, type, count, bytes) {
      var e = tags.find(function (x) { return x.tag === tag; });
      if (!e) { e = {tag: tag}; tags.push(e); }
      e.type = type; e.count = count; e.bytes = bytes;
    }
    function u32(v) { var b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v, true); return b; }
    // dữ liệu thô của các thẻ cũ đọc theo thứ tự byte của file gốc; chỉ hỗ trợ ghi lại nếu file gốc little-endian
    if (!T.le) throw new Error('File gốc big-endian: dùng bản y nguyên');
    setTag(273, 4, 1, u32(8)); setTag(279, 4, 1, u32(dataLen)); setTag(278, T.tags.find(function (x) { return x.tag === 278; }).type, 1,
      T.tags.find(function (x) { return x.tag === 278; }).type === 3 ? (function () { var b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, H, true); return b; })() : u32(H));
    if (newXml != null) { var xb = enc(newXml), xb0 = new Uint8Array(xb.length + 1); xb0.set(xb); setTag(51151, 2, xb0.length, xb0); }
    tags.sort(function (a, b) { return a.tag - b.tag; });
    var ifdOff = 8 + dataLen, ifdLen = 2 + 12 * tags.length + 4, extra = ifdOff + ifdLen, ext = [];
    // giữ thứ tự giá trị ngoài như NOVO: 282, 283, 51152, 51151, 51166 ... (theo tag tăng dần, ngoại lệ 51151 sau 51152)
    var order = tags.slice().sort(function (a, b) { var ka = a.tag === 51151 ? 51152.5 : a.tag, kb = b.tag === 51151 ? 51152.5 : b.tag; return ka - kb; });
    order.forEach(function (t) { if (t.bytes.length > 4) { t._off = extra; extra += t.bytes.length + (t.bytes.length & 1); ext.push(t); } });
    var out = new Uint8Array(extra), dv = new DataView(out.buffer);
    out[0] = 0x49; out[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, ifdOff, true);
    for (var i = 0; i < out16.length; i++) dv.setUint16(8 + 2 * i, out16[i], true);
    dv.setUint16(ifdOff, tags.length, true);
    tags.forEach(function (t, j) {
      var p = ifdOff + 2 + 12 * j; dv.setUint16(p, t.tag, true); dv.setUint16(p + 2, t.type, true); dv.setUint32(p + 4, t.count, true);
      if (t.bytes.length <= 4) out.set(t.bytes, p + 8); else dv.setUint32(p + 8, t._off, true);
    });
    dv.setUint32(ifdOff + 2 + 12 * tags.length, 0, true);
    ext.forEach(function (t) { out.set(t.bytes, t._off); });
    return out;
  }
  R.writeRawCopy = writeRawCopy; R.writeNovoTiff = writeNovoTiff;

  /* ---------------- tiện ích số ---------------- */
  function median(arr, n) {
    n = n == null ? arr.length : n; if (!n) return 0;
    var a = Float32Array.from(arr.subarray ? arr.subarray(0, n) : arr.slice(0, n)); a.sort();
    return n & 1 ? a[n >> 1] : 0.5 * (a[n / 2 - 1] + a[n / 2]);
  }
  function mad(arr) { var m = median(arr), d = new Float32Array(arr.length); for (var i = 0; i < arr.length; i++) d[i] = Math.abs(arr[i] - m); return 1.4826 * median(d); }
  function runMed1(p, w) { // trung vị trượt 1D (cửa sổ lẻ w), mép lặp
    var n = p.length, h = w >> 1, out = new Float32Array(n), buf = new Float32Array(w);
    for (var i = 0; i < n; i++) {
      var c = 0; for (var j = i - h; j <= i + h; j++) buf[c++] = p[j < 0 ? 0 : j >= n ? n - 1 : j];
      out[i] = median(buf, c);
    }
    return out;
  }
  function boxBlur1(src, n, stride, off, r, dst) { // trung bình trượt trên một dãy (stride), mép kẹp
    var s = 0, i;
    for (i = -r; i <= r; i++) s += src[off + Math.min(n - 1, Math.max(0, i)) * stride];
    for (i = 0; i < n; i++) {
      dst[i] = s / (2 * r + 1);
      s += src[off + Math.min(n - 1, i + r + 1) * stride] - src[off + Math.max(0, i - r) * stride];
    }
  }
  function runs(idx, gap) {
    var out = []; gap = gap || 1;
    idx.forEach(function (i) { if (out.length && i <= out[out.length - 1][1] + gap) out[out.length - 1][1] = i; else out.push([i, i]); });
    return out;
  }
  R.median = median; R.mad = mad; R.runMed1 = runMed1; R.runs = runs;

  /* Giá trị dùng cho dò/thống kê: quy về quy ước âm bản; hợp lệ khi không cháy, không bão hoà. */
  function workView(img) {
    var n = img.px.length, f = new Float32Array(n), inv = img.info && img.info.negative === '0';
    for (var i = 0; i < n; i++) f[i] = inv ? 65535 - img.px[i] : img.px[i];
    return f;
  }
  R.workView = workView;
  var VLO = 300, VHI = 65000;
  R.VLO = VLO; R.VHI = VHI;

  /* Dò line lỗi trên ảnh.
     Mỗi đoạn SEG điểm ảnh dọc theo line: P_s(y) = trung bình log giá trị hợp lệ của hàng y trong đoạn s.
     r_s(y) = P_s(y) - trung vị P_s ở hai dải [y-D, y-d] và [y+d, y+D]. R(y) = trung vị r_s qua các đoạn.
     Line lỗi nằm cùng hàng ở mọi đoạn nên còn lại; mép vật thể nghiêng nằm ở hàng khác nhau giữa các đoạn nên bị loại. */
  function detectLines(img, opt) {
    opt = opt || {}; var k = opt.k || 6, W = img.W, H = img.H, d = opt.d || 10, D = opt.D || 24, SEG = opt.seg || 128;
    var f = opt.f || workView(img), out = [], prof = {}, edgeT = opt.edgeT || 0.08;
    ['h', 'v'].forEach(function (dir) {
      if (opt.dirs && opt.dirs.indexOf(dir) < 0) return;
      var tr = dir === 'v', L = tr ? W : H, M = tr ? H : W, nS = Math.max(1, Math.floor(M / SEG));
      var P = new Float32Array(nS * L).fill(NaN);
      for (var g = 0; g < nS; g++) {
        var b0 = g * SEG, b1 = g === nS - 1 ? M : b0 + SEG;
        for (var a = 0; a < L; a++) {
          var s = 0, c = 0;
          for (var b = b0; b < b1; b++) { var v = tr ? f[b * W + a] : f[a * W + b]; if (v > VLO && v < VHI) { s += Math.log(v); c++; } }
          if (c >= (b1 - b0) * 0.4) P[g * L + a] = s / c;
        }
      }
      var p = new Float32Array(L).fill(NaN), rs = new Float32Array(nS), ref = new Float32Array(2 * (D - d + 1)), cnt = new Int32Array(L);
      for (a = 0; a < L; a++) {
        var ns = 0;
        for (g = 0; g < nS; g++) {
          var pv = P[g * L + a]; if (pv !== pv) continue;
          // loại đoạn có mép vật thể gần: hai đầu cửa sổ phải hợp lệ và chênh nhau ít
          if (a - D < 0 || a + D >= L) continue;
          var e1 = P[g * L + a - D], e2 = P[g * L + a + D], e3 = P[g * L + a - d], e4 = P[g * L + a + d];
          if (!(e1 === e1 && e2 === e2) || Math.abs(e1 - e2) > edgeT || (e3 === e3 && e4 === e4 && Math.abs(e3 - e4) > edgeT)) continue;
          var nr = 0;
          for (var q = d; q <= D; q++) {
            var u1 = a - q, u2 = a + q;
            if (u1 >= 0) { var w1 = P[g * L + u1]; if (w1 === w1) ref[nr++] = w1; }
            if (u2 < L) { var w2 = P[g * L + u2]; if (w2 === w2) ref[nr++] = w2; }
          }
          if (nr >= 6) rs[ns++] = pv - median(ref, nr);
        }
        cnt[a] = ns;
        if (ns >= Math.min(2, nS)) p[a] = median(rs, ns);
      }
      var ok = []; for (a = 0; a < L; a++) if (p[a] === p[a]) ok.push(p[a]);
      var sig = ok.length > 20 ? mad(Float32Array.from(ok)) : 1, thr = Math.max(k * sig, opt.minRel || 0.003);
      var bad = []; for (a = 0; a < L; a++) if (p[a] === p[a] && Math.abs(p[a]) > thr) bad.push(a);
      prof[dir] = {p: p, sig: sig, thr: thr, segs: cnt};
      runs(bad, 2).forEach(function (r) {
        var mx = 0, sm = 0; for (var q = r[0]; q <= r[1]; q++) { var v = p[q] === p[q] ? p[q] : 0; if (Math.abs(v) > Math.abs(mx)) mx = v; sm += v; }
        out.push({dir: dir, a: r[0], b: r[1], dev: mx, devMean: sm / (r[1] - r[0] + 1), sigma: Math.abs(mx) / sig, src: 'img'});
      });
    });
    return {lines: out, prof: prof};
  }

  /* Độ mạnh cục bộ của một dải [a,b]: với mỗi hàng trong dải, trung vị theo dọc line của
     log(giá trị) - log(nội suy tuyến tính từ hàng a-1-g và b+1+g). Trả về độ lệch lớn nhất (tỉ lệ) và số điểm dùng. */
  function lineStrength(f, W, H, dir, a, b, g, mask, curved) {
    g = g || 0; var tr = dir === 'v', L = tr ? W : H, M = tr ? H : W, a0 = a - 1 - g, b0 = b + 1 + g;
    if (a0 < 0 || b0 >= L) return {dev: NaN, n: 0};
    var a1 = a0 - 3, b1 = b0 + 3, cur = curved && a1 >= 0 && b1 < L;
    var buf = new Float32Array(M), mx = 0, nUsed = 0, devs = [];
    for (var y = a; y <= b; y++) {
      var t = (y - a0) / (b0 - a0), c = 0, Lw = null;
      if (cur) { var P = [a1, a0, b0, b1]; Lw = P.map(function (pi, i) { var v = 1; for (var j = 0; j < 4; j++) if (j !== i) v *= (y - P[j]) / (pi - P[j]); return v; }); }
      for (var x = 0; x < M; x++) {
        var i0 = tr ? x * W + a0 : a0 * W + x, i1 = tr ? x * W + b0 : b0 * W + x, i = tr ? x * W + y : y * W + x;
        if (mask && (mask[i0] || mask[i1])) continue;
        var u = f[i0], w = f[i1], v = f[i];
        if (!(u > VLO && u < VHI && w > VLO && w < VHI && v > VLO && v < VHI)) continue;
        if (cur) {
          var i2 = tr ? x * W + a1 : a1 * W + x, i3 = tr ? x * W + b1 : b1 * W + x, u2 = f[i2], w2 = f[i3];
          if (!(u2 > VLO && u2 < VHI && w2 > VLO && w2 < VHI) || (mask && (mask[i2] || mask[i3]))) continue;
          var rf = Lw[0] * Math.log(u2) + Lw[1] * Math.log(u) + Lw[2] * Math.log(w) + Lw[3] * Math.log(w2);
          buf[c++] = Math.log(v) - rf;
        } else buf[c++] = Math.log(v) - Math.log((1 - t) * u + t * w);
      }
      if (c > 50) { var m = median(buf, c); devs.push(m); if (Math.abs(m) > Math.abs(mx)) mx = m; nUsed = Math.max(nUsed, c); }
    }
    return {dev: nUsed ? mx : NaN, n: nUsed, devs: devs};
  }
  /* Nhiễu tham chiếu của phép đo trên: đo cùng cách ở các dải tốt lân cận cùng bề rộng. */
  function strengthNoise(f, W, H, dir, a, b, mask, curved) {
    var w = b - a + 1, L = dir === 'v' ? W : H, vals = [];
    [-(2 * w + 8), 2 * w + 8, -(3 * w + 14), 3 * w + 14].forEach(function (o) {
      var A = a + o, B = b + o; if (A < 2 || B > L - 3) return;
      if (mask) { for (var y = A - (curved ? 4 : 1); y <= B + (curved ? 4 : 1); y++) { var i = dir === 'v' ? y : y * W; if (mask[i]) return; } }
      var r = lineStrength(f, W, H, dir, A, B, 0, mask, curved); if (r.n) r.devs.forEach(function (v) { vals.push(Math.abs(v)); });
    });
    return vals.length ? Math.max(1e-4, 1.25 * median(Float32Array.from(vals))) : NaN;
  }
  R.lineStrength = lineStrength; R.strengthNoise = strengthNoise;
  R.detectLines = detectLines;

  /* Phân loại line: 'dead' (mất tín hiệu), 'gain' (còn tín hiệu, lệch độ nhạy), 'weak' (lệch nhẹ). */
  function classifyLines(img, lines, f) {
    f = f || workView(img); var W = img.W, H = img.H;
    lines.forEach(function (ln) {
      var tr = ln.dir === 'v', L = tr ? W : H, M = tr ? H : W, a0 = ln.a - 1, b0 = ln.b + 1;
      if (a0 < 0) a0 = b0; if (b0 >= L) b0 = a0;
      if (a0 < 0 || a0 >= L) { ln.kind = 'dead'; ln.corr = 0; ln.slope = 0; return; }
      var get = function (a, b) { return tr ? f[b * W + a] : f[a * W + b]; };
      var cs = 0, ss = 0, nn = 0, R1 = new Float32Array(M), F1 = new Float32Array(M), R2 = new Float32Array(M), F2 = new Float32Array(M);
      for (var a = ln.a; a <= ln.b; a++) {
        var t = (a - a0) / ((b0 - a0) || 1);
        for (var b = 0; b < M; b++) { R1[b] = get(a, b); F1[b] = (1 - t) * get(a0, b) + t * get(b0, b); }
        // thông cao theo chiều dọc line
        var tmp = new Float32Array(M); boxBlur1(R1, M, 1, 0, 7, tmp); for (b = 0; b < M; b++) R2[b] = R1[b] - tmp[b];
        boxBlur1(F1, M, 1, 0, 7, tmp); for (b = 0; b < M; b++) F2[b] = F1[b] - tmp[b];
        var sxy = 0, sxx = 0, syy = 0, n = 0;
        for (b = 8; b < M - 8; b++) { var v = R1[b], u = F1[b]; if (v > VLO && v < VHI && u > VLO && u < VHI) { sxy += R2[b] * F2[b]; sxx += F2[b] * F2[b]; syy += R2[b] * R2[b]; n++; } }
        if (n > 100 && sxx > 0 && syy > 0) { cs += sxy / Math.sqrt(sxx * syy); ss += sxy / sxx; nn++; }
      }
      ln.corr = nn ? cs / nn : 0; ln.slope = nn ? ss / nn : 0;
      var st = lineStrength(f, W, H, ln.dir, ln.a, ln.b, 0), dv = st.n ? Math.abs(st.dev) : Math.abs(ln.localDev || ln.dev || 0);
      ln.strength = st.n ? st.dev : NaN;
      if (!st.n && Math.abs(ln.gainDev || 0) >= 0.5) dv = Math.abs(ln.gainDev);
      // chết: mất tương quan hoặc lệch quá lớn; lệch nhẹ: < 3%; còn lại: lệch độ nhạy (sửa được)
      ln.kind = (dv > 0.5 || (ln.slope < 0.3 && dv > 0.03) || (ln.corr < 0.15 && dv > 0.1)) ? 'dead' : (dv < 0.03 ? 'weak' : 'gain');
    });
    if (R.refineKinds) R.refineKinds(f, W, H, lines);
    return lines;
  }
  R.classifyLines = classifyLines;

  /* ---------------- Hiệu chuẩn (thư mục Detectors) ---------------- */
  function parseDetectorXml(xml) {
    var cur = attr(xml, 'CorrectionBundles', 'CurrentBundle');
    var roi = /<CorrectionROI Left="(\d+)" Top="(\d+)" Right="(\d+)" Bottom="(\d+)"/.exec(xml);
    var bundles = [], re = /<ImageBundle\.\w+ Name="([^"]*)"[^>]*XraySource="([^"]*)"[^>]*>([\s\S]*?)<\/ImageBundle/g, m;
    while ((m = re.exec(xml))) {
      var pm = [], r2 = /<Pixmap\.(\d) Pixmap="([^"]*)" Median="(\d+)" Average="(\d+)" Integration="(\d+)" Exposure="(\d+)"[^>]*Date="([^"]*)"/g, q;
      while ((q = r2.exec(m[3]))) pm.push({i: +q[1], file: q[2], median: +q[3], avg: +q[4], integ: +q[5], exp: +q[6], date: q[7]});
      bundles.push({name: m[1], source: m[2], pixmaps: pm});
    }
    var serial = (/SerialNumber="([^"]+)"/.exec(xml) || [])[1];
    var defRot = +(attr(xml, 'ImageSourceInformation\\.00000000', 'DefaultRotation') || 0);
    return {current: cur, bundles: bundles, roi: roi ? {l: +roi[1], t: +roi[2], r: +roi[3], b: +roi[4]} : null, serial: serial, defRot: defRot};
  }
  R.parseDetectorXml = parseDetectorXml;

  /* Dò cột/hàng lỗi trên ảnh tối D và ảnh sáng L (khung detector). */
  function calibDefects(D, L) {
    var W = D.W, H = D.H, res = [];
    var g = new Float32Array(W * H), d = D.px, l = L ? L.px : null, med = 1;
    if (l) {
      var s = []; for (var i = 0; i < g.length; i += 101) s.push(l[i] - d[i]); med = median(Float32Array.from(s)) || 1;
      for (i = 0; i < g.length; i++) g[i] = (l[i] - d[i]) / med;
    }
    function scan(arr, dir, kindRel) {
      var tr = dir === 'row', Lx = tr ? H : W, M = tr ? W : H, p = new Float32Array(Lx), buf = new Float32Array(M);
      for (var a = 0; a < Lx; a++) {
        var c = 0; for (var b = Math.floor(M * 0.05); b < Math.floor(M * 0.95); b++) buf[c++] = tr ? arr[a * W + b] : arr[b * W + a];
        p[a] = median(buf, c);
      }
      var bg = runMed1(p, 31), hp = new Float32Array(Lx); for (a = 0; a < Lx; a++) hp[a] = p[a] - bg[a];
      var sg = mad(hp), thr = Math.max(6 * sg, kindRel), bad = [];
      for (a = 0; a < Lx; a++) if (Math.abs(hp[a]) > thr) bad.push(a);
      return runs(bad, 1).map(function (r) {
        var mx = 0; for (var q = r[0]; q <= r[1]; q++) if (Math.abs(hp[q]) > Math.abs(mx)) mx = hp[q];
        return {ddir: dir, a: r[0], b: r[1], dev: mx};
      });
    }
    var df = new Float32Array(W * H); for (i = 0; i < df.length; i++) df[i] = d[i];
    var dark = scan(df, 'col', 60).concat(scan(df, 'row', 60)).map(function (x) { x.from = 'dark'; return x; });
    var gain = l ? scan(g, 'col', 0.015).concat(scan(g, 'row', 0.015)).map(function (x) { x.from = 'gain'; return x; }) : [];
    // gộp
    var all = gain.concat(dark), merged = [];
    all.forEach(function (x) {
      var e = merged.find(function (m) { return m.ddir === x.ddir && x.a <= m.b + 1 && x.b >= m.a - 1; });
      if (e) { e.a = Math.min(e.a, x.a); e.b = Math.max(e.b, x.b); if (x.from === 'gain') e.gainDev = Math.abs(x.dev) > Math.abs(e.gainDev || 0) ? x.dev : e.gainDev; else e.darkDev = x.dev; e.from = e.from === x.from ? e.from : 'both'; }
      else merged.push({ddir: x.ddir, a: x.a, b: x.b, from: x.from, gainDev: x.from === 'gain' ? x.dev : 0, darkDev: x.from === 'dark' ? x.dev : 0});
    });
    merged.sort(function (p, q) { return p.ddir < q.ddir ? -1 : p.ddir > q.ddir ? 1 : p.a - q.a; });
    return {W: W, H: H, lines: merged, gainMedian: med};
  }
  R.calibDefects = calibDefects;

  /* Chuyển line detector -> line ảnh theo phép quay. det: W=2400 (cột), H=2880 (hàng). roi: Left/Top/Right/Bottom. */
  function mapCalib(cal, roi, rot, imgW, imgH) {
    roi = roi || {l: 0, t: 0, r: cal.W, b: cal.H};
    var out = [];
    cal.lines.forEach(function (x) {
      var a = x.a, b = x.b, dir, A, B;
      if (x.ddir === 'col') { // cột detector
        if (rot === 90) { dir = 'h'; A = a - roi.l; B = b - roi.l; }
        else if (rot === 270) { dir = 'h'; A = (roi.r - 1) - b; B = (roi.r - 1) - a; }
        else if (rot === 180) { dir = 'v'; A = (roi.r - 1) - b; B = (roi.r - 1) - a; }
        else { dir = 'v'; A = a - roi.l; B = b - roi.l; }
      } else {
        if (rot === 90) { dir = 'v'; A = (roi.b - 1) - b; B = (roi.b - 1) - a; }
        else if (rot === 270) { dir = 'v'; A = a - roi.t; B = b - roi.t; }
        else if (rot === 180) { dir = 'h'; A = (roi.b - 1) - b; B = (roi.b - 1) - a; }
        else { dir = 'h'; A = a - roi.t; B = b - roi.t; }
      }
      var lim = dir === 'h' ? imgH : imgW;
      if (B < 0 || A >= lim) return;
      out.push({dir: dir, a: Math.max(0, A), b: Math.min(lim - 1, B), src: 'cal', calFrom: x.from, gainDev: x.gainDev, darkDev: x.darkDev, det: x.ddir + ' ' + x.a + (x.b > x.a ? '–' + x.b : '')});
    });
    return out;
  }
  /* Chọn phép quay khớp nhất với line dò được trên ảnh. */
  function fitCalib(cal, roi, imgLines, img) {
    var cands = [90, 270, 0, 180], best = null, pref = img.info && img.info.rot;
    cands.forEach(function (r) {
      var m = mapCalib(cal, roi, r, img.W, img.H), hit = 0, tot = 0;
      imgLines.forEach(function (il) {
        tot++;
        if (m.some(function (c) { return c.dir === il.dir && c.a <= il.b + 1 && c.b >= il.a - 1; })) hit++;
      });
      var sc = tot ? hit / tot : 0; if (r === pref) sc += 1e-3;
      if (!best || sc > best.score) best = {rot: r, score: sc, hit: hit, tot: tot, lines: m};
    });
    return best;
  }
  R.mapCalib = mapCalib; R.fitCalib = fitCalib;

  /* Gộp line từ ảnh và từ hiệu chuẩn.
     policy: 'confirm' = line hiệu chuẩn lấy khi chết trên gain (>=20%) hoặc ảnh cũng thấy (>=3σ); 'all'; 'none'. */
  function mergeLines(imgLines, calLines, prof, policy, dilate, ctx) {
    policy = policy || 'confirm'; dilate = dilate == null ? 2 : dilate;
    var out = imgLines.map(function (l) { return Object.assign({}, l); });
    // xác nhận line tự dò bằng phép đo cục bộ (loại báo nhầm do cấu trúc vật thể)
    if (ctx) out = out.filter(function (l) {
      var st = lineStrength(ctx.f, ctx.W, ctx.H, l.dir, l.a, l.b, 1), nz = strengthNoise(ctx.f, ctx.W, ctx.H, l.dir, l.a, l.b);
      l.localDev = st.dev; l.localSig = (st.n && nz === nz) ? Math.abs(st.dev) / nz : 0;
      return l.localSig >= (ctx.kConfirm || 4) && Math.abs(st.dev) >= 0.003;
    });
    (policy === 'none' ? [] : calLines).forEach(function (c) {
      var hit = out.find(function (l) { return l.dir === c.dir && c.a <= l.b + 1 && c.b >= l.a - 1; });
      if (hit) { hit.src = 'both'; hit.det = c.det; hit.calFrom = c.calFrom; hit.gainDev = c.gainDev; hit.a = Math.min(hit.a, c.a); hit.b = Math.max(hit.b, c.b); return; }
      var take = policy === 'all' || Math.abs(c.gainDev || 0) >= 0.2;
      var conf = 0;
      if (prof && prof[c.dir]) { var P = prof[c.dir]; for (var q = c.a; q <= c.b; q++) if (P.p[q] === P.p[q]) conf = Math.max(conf, Math.abs(P.p[q]) / P.sig); }
      if (ctx && !take) { var st = lineStrength(ctx.f, ctx.W, ctx.H, c.dir, c.a, c.b, 1), nz = strengthNoise(ctx.f, ctx.W, ctx.H, c.dir, c.a, c.b);
        if (st.n && nz === nz) { c.localDev = st.dev; conf = Math.max(conf, Math.abs(st.dev) / nz); } }
      if (!take && conf >= 4) take = true;
      if (take) out.push(Object.assign({}, c, {sigma: conf, dev: 0, src: 'cal'}));
    });
    out.forEach(function (l) { l.a0 = l.a; l.b0 = l.b; l.a = Math.max(0, l.a - dilate); l.b = l.b + dilate; });
    // hợp các line chồng nhau sau khi nới
    out.sort(function (p, q) { return p.dir < q.dir ? -1 : p.dir > q.dir ? 1 : p.a - q.a; });
    var m = [];
    out.forEach(function (l) {
      var e = m[m.length - 1];
      if (e && e.dir === l.dir && l.a <= e.b + 1) { e.b = Math.max(e.b, l.b); e.src = e.src === l.src ? e.src : 'both'; if (Math.abs(l.dev || 0) > Math.abs(e.dev || 0)) e.dev = l.dev; e.sigma = Math.max(e.sigma || 0, l.sigma || 0); e.det = e.det || l.det; }
      else m.push(l);
    });
    m.forEach(function (l, i) { l.id = i + 1; l.on = true; });
    return m;
  }
  R.mergeLines = mergeLines;

  function linesToMask(lines, W, H) {
    var m = new Uint8Array(W * H);
    lines.forEach(function (l) {
      if (l.on === false) return;
      if (l.dir === 'h') { var b = Math.min(H - 1, l.b); for (var y = l.a; y <= b; y++) m.fill(1, y * W, y * W + W); }
      else { var bb = Math.min(W - 1, l.b); for (var y2 = 0; y2 < H; y2++) for (var x = l.a; x <= bb; x++) m[y2 * W + x] = 1; }
    });
    return m;
  }
  R.linesToMask = linesToMask;
})(IRD);
if (typeof module !== 'undefined') module.exports = IRD;
