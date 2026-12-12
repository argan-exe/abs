/* Mesin pembaca panel JAWABAN LJK (UMD: global LJKA / modul Node). BELUM diuji pada foto nyata. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.LJKA = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const C = {
    MAXDIM: 1600,        // sisi terpanjang frame setelah diperkecil
    PANEL_W: 1600,       // lebar panel setelah rektifikasi
    ASPECT: 0.40,        // tinggi/lebar panel (perkiraan dari foto; sesuaikan bila perlu)
    ASP_TOL: 0.35,       // toleransi relatif rasio panel
    MIN_AREA: 0.15,      // luas minimal panel terhadap frame
    R_RATIO: 0.018 / 2,  // jari-jari gelembung relatif lebar panel
    R_TOL: 0.35,
    INNER: 0.55,         // cakram sampling = 55% jari-jari
    THR_MIN: 25, THR_MAX: 140, THR_DEF: 55, GAP_MIN: 12,
    CROSS_RING: [1.1, 1.3, 1.5], CROSS_RATIO: 0.35,
    // kisi perkiraan (cadangan bila lingkaran tak terdeteksi), diukur kasar dari foto
    NOM_X: [0.069, 0.277, 0.482, 0.686, 0.893], NOM_DX: 0.0256, NOM_Y0: 0.141, NOM_P: 0.070
  };
  const err = (stage, msg) => { const e = new Error(msg); e.stage = stage; return e; };
  const median = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };

  // kelompokkan nilai 1D (data terurut) dengan toleransi
  function cluster(vals, tol) {
    const s = vals.slice().sort((a, b) => a - b), out = [];
    for (const v of s) {
      const c = out[out.length - 1];
      if (c && v - c.last <= tol) { c.items.push(v); c.last = v; } else out.push({ items: [v], last: v });
    }
    return out.map(c => ({ c: c.items.reduce((a, b) => a + b, 0) / c.items.length, n: c.items.length }));
  }
  // regresi linear y = a + b*x
  function fit(xs, ys) {
    const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0;
    for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; }
    const b = sxx ? sxy / sxx : 0; return [my - b * mx, b];
  }
  function orderCorners(p) { // TL, TR, BR, BL
    const sum = p.map(q => q.x + q.y), dif = p.map(q => q.x - q.y);
    return [p[sum.indexOf(Math.min(...sum))], p[dif.indexOf(Math.max(...dif))],
            p[sum.indexOf(Math.max(...sum))], p[dif.indexOf(Math.min(...dif))]];
  }

  function findPanel(cv, gray, W, H, del, minArea) {
    const edges = del(new cv.Mat()), k = del(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(3, 3)));
    cv.Canny(gray, edges, 40, 120); cv.dilate(edges, edges, k);
    const cs = del(new cv.MatVector()), hier = del(new cv.Mat());
    cv.findContours(edges, cs, hier, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);
    let best = null;
    for (let i = 0; i < cs.size(); i++) {
      const c = cs.get(i), ap = new cv.Mat();
      cv.approxPolyDP(c, ap, 0.02 * cv.arcLength(c, true), true);
      if (ap.rows === 4 && cv.isContourConvex(ap)) {
        const area = cv.contourArea(ap);
        if (area >= (minArea || C.MIN_AREA) * W * H) {
          const pts = []; for (let j = 0; j < 4; j++) pts.push({ x: ap.data32S[j * 2], y: ap.data32S[j * 2 + 1] });
          const o = orderCorners(pts), d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
          const asp = (d(o[0], o[3]) + d(o[1], o[2])) / (d(o[0], o[1]) + d(o[3], o[2]));
          if (Math.abs(asp - C.ASPECT) / C.ASPECT <= C.ASP_TOL && (!best || area > best.area)) best = { area, o };
        }
      }
      ap.delete(); c.delete();
    }
    return best && best.o;
  }

  function readPanel(cv, img, opts) {
    const N = (opts && opts.numQuestions) || 50, mats = [];
    const del = m => { mats.push(m); return m; };
    try {
      const src = del(cv.matFromImageData(img));
      const sc = Math.min(1, ((opts && opts.maxDim) || C.MAXDIM) / Math.max(img.width, img.height)); // maxDim: scan besar butuh resolusi lebih
      const small = del(new cv.Mat());
      cv.resize(src, small, new cv.Size(Math.round(img.width * sc), Math.round(img.height * sc)), 0, 0, cv.INTER_AREA);
      const gray = del(new cv.Mat()); cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY); cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
      const q = opts && opts.quad ? opts.quad.map(p => ({ x: p.x * sc, y: p.y * sc })) : findPanel(cv, gray, small.cols, small.rows, del, opts && opts.minArea); // quad = 4 sudut hasil atur manual (TL,TR,BR,BL)
      if (!q) throw err('panel', 'Garis tepi panel JAWABAN tidak ditemukan. Pastikan seluruh panel masuk bingkai dan terang merata.');
      const PW = C.PANEL_W, PH = Math.round(PW * C.ASPECT);
      const from = del(cv.matFromArray(4, 1, cv.CV_32FC2, q.flatMap(p => [p.x, p.y])));
      const to = del(cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, PW, 0, PW, PH, 0, PH]));
      const M = del(cv.getPerspectiveTransform(from, to));
      let warped = del(new cv.Mat());
      cv.warpPerspective(small, warped, M, new cv.Size(PW, PH), cv.INTER_LINEAR, cv.BORDER_REPLICATE);
      // orientasi: bar teal "JAWABAN" (merah rendah) harus di atas
      const ch = del(new cv.MatVector()); cv.split(warped, ch);
      const red = ch.get(0), blue = ch.get(2);
      const band = (m, y0, y1) => cv.mean(m.roi(new cv.Rect(0, y0, PW, y1 - y0)))[0];
      if (!(opts && opts.quad) && band(red, Math.round(PH * 0.9), PH) < band(red, 0, Math.round(PH * 0.1))) {
        cv.rotate(warped, warped, cv.ROTATE_180); cv.rotate(blue, blue, cv.ROTATE_180);
      }
      del(red);
      const ink = del(new cv.Mat()); cv.bitwise_not(blue, ink); // tinta = 255 - biru
      del(blue);
      // deteksi lingkaran
      const g2 = del(new cv.Mat()); cv.cvtColor(warped, g2, cv.COLOR_RGBA2GRAY); cv.GaussianBlur(g2, g2, new cv.Size(5, 5), 0);
      const r0 = PW * C.R_RATIO, circ = del(new cv.Mat());
      cv.HoughCircles(g2, circ, cv.HOUGH_GRADIENT, 1, r0 * 1.6, 100, 14, Math.floor(r0 * (1 - C.R_TOL)), Math.ceil(r0 * (1 + C.R_TOL)));
      const cs = []; for (let i = 0; i < circ.cols; i++) cs.push({ x: circ.data32F[i * 3], y: circ.data32F[i * 3 + 1], r: circ.data32F[i * 3 + 2] });
      const r = median(cs.map(c => c.r)) || r0;
      let grid, nominal = false;
      try {
      // kolom: klaster x, pecah jadi 5 blok lewat 4 celah terbesar
      const cols = cluster(cs.map(c => c.x), r * 0.8).filter(c => c.n >= 4).map(c => c.c);
      if (cols.length < 20) throw err('kisi', 'Kisi jawaban tidak terbaca (kolom ' + cols.length + '/25). Dekatkan, kurangi pantulan, atau coba senter.');
      const gaps = cols.slice(1).map((c, i) => [c - cols[i], i]).sort((a, b) => b[0] - a[0]).slice(0, 4).map(g => g[1]).sort((a, b) => a - b);
      const blocks = []; let st = 0;
      for (const g of gaps.concat([cols.length - 1])) { blocks.push(cols.slice(st, g + 1)); st = g + 1; }
      if (blocks.length !== 5 || blocks.some(b => b.length !== 5)) throw err('kisi', 'Kisi tidak terdiri dari 5 blok × 5 kolom (terbaca ' + blocks.map(b => b.length).join('/') + ').');
      // kisi per blok: x = xa + k*dx ; y = y0 + slot*p (slot melompati celah antara baris 5 dan 6)
      grid = blocks.map(bc => {
        const [xa, dx] = fit([0, 1, 2, 3, 4], bc);
        const inBlk = cs.filter(c => c.x > bc[0] - r && c.x < bc[4] + r);
        const rows = cluster(inBlk.map(c => c.y), r * 0.8).filter(c => c.n >= 4).map(c => c.c);
        if (rows.length < 6) throw err('kisi', 'Baris pada blok jawaban kurang (' + rows.length + '/10).');
        const diffs = rows.slice(1).map((v, i) => v - rows[i]), p0 = Math.min(...diffs);
        const small2 = diffs.filter(d => d < p0 * 1.5), p = median(small2);
        const slots = rows.map(y => Math.round((y - rows[0]) / p));
        const [y0, pp] = fit(slots, rows);
        return { xa, dx, y0, p: pp };
      });
      } catch (e) {
        if (!(opts && opts.quad)) throw e; // mode manual: pakai kisi perkiraan
        nominal = true; grid = C.NOM_X.map(x0 => ({ xa: PW * x0, dx: PW * C.NOM_DX, y0: PH * C.NOM_Y0, p: PH * C.NOM_P }));
      }
      // sampling cakram dalam
      const cell = (cx, cy, rad) => {
        let s = 0, n = 0; const x0 = Math.floor(cx - rad), y0 = Math.floor(cy - rad);
        for (let y = y0; y <= cy + rad; y++) for (let x = x0; x <= cx + rad; x++)
          if ((x - cx) ** 2 + (y - cy) ** 2 <= rad * rad && x >= 0 && y >= 0 && x < PW && y < PH) { s += ink.data[y * PW + x]; n++; }
        return n ? s / n : 0;
      };
      const pos = (b, qn, o) => { const g = grid[b], row = qn % 10, slot = row < 5 ? row : row + 1; return { x: g.xa + o * g.dx, y: g.y0 + slot * g.p }; };
      const vals = [], base = [];
      for (let b = 0; b < 5; b++) {
        const all = [];
        for (let qn = 0; qn < 10; qn++) for (let o = 0; o < 5; o++) { const ps = pos(b, qn, o); all.push(cell(ps.x, ps.y, r * C.INNER)); }
        base[b] = median(all);
      }
      for (let qn = 0; qn < N; qn++) for (let o = 0; o < 5; o++) { const ps = pos(Math.floor(qn / 10), qn, o); vals.push(cell(ps.x, ps.y, r * C.INNER) - base[Math.floor(qn / 10)]); }
      // ambang adaptif: celah terbesar pada rentang masuk akal
      const sv = vals.slice().sort((a, b) => a - b); let thr = C.THR_DEF, bg = 0;
      for (let i = 1; i < sv.length; i++) if (sv[i] >= C.THR_MIN && sv[i - 1] <= C.THR_MAX && sv[i] - sv[i - 1] > bg) { bg = sv[i] - sv[i - 1]; thr = (sv[i] + sv[i - 1]) / 2; }
      if (bg < C.GAP_MIN) thr = C.THR_DEF;
      thr = Math.max(C.THR_MIN, Math.min(C.THR_MAX, thr));
      // cek silang: tinta pada cincin di luar lingkaran sepanjang diagonal
      const crossed = (cx, cy, bl) => {
        let hit = 0;
        for (const a of [45, 135, 225, 315]) {
          const t = a * Math.PI / 180; let m = 0;
          for (const k of C.CROSS_RING) m += cell(cx + Math.cos(t) * k * r, cy + Math.sin(t) * k * r, r * 0.3) - bl;
          if (m / C.CROSS_RING.length > thr * C.CROSS_RATIO) hit++;
        }
        return hit >= 2;
      };
      let ans = '', marks = []; const flags = { ganda: [], silang: [], kosong: [] };
      for (let qn = 0; qn < N; qn++) {
        const b = Math.floor(qn / 10), mk = [];
        for (let o = 0; o < 5; o++) if (vals[qn * 5 + o] > thr) mk.push(o);
        let live = [];
        for (const o of mk) { const ps = pos(b, qn, o), x = crossed(ps.x, ps.y, base[b]); if (x) marks.push({ q: qn + 1, opt: 'ABCDE'[o], x: ps.x, y: ps.y, batal: true }); else live.push(o); }
        const nx = mk.length - live.length;
        if (nx) flags.silang.push(qn + 1);
        if (live.length === 1) { ans += 'ABCDE'[live[0]]; const ps = pos(b, qn, live[0]); marks.push({ q: qn + 1, opt: 'ABCDE'[live[0]], x: ps.x, y: ps.y }); }
        else {
          ans += ' ';
          if (live.length > 1) { flags.ganda.push(qn + 1); live.forEach(o => { const ps = pos(b, qn, o); marks.push({ q: qn + 1, opt: 'ABCDE'[o], x: ps.x, y: ps.y, ganda: true }); }); }
          else if (!nx) flags.kosong.push(qn + 1);
        }
      }
      const rgba = del(new cv.Mat()); cv.cvtColor(warped, rgba, cv.COLOR_RGBA2RGBA);
      return { answers: ans, flags, marks, panel: { width: PW, height: PH },
        warped: { data: new Uint8ClampedArray(rgba.data), width: PW, height: PH }, debug: { thr, stage: 'ok', circles: cs.length, r, nominal } };
    } finally { mats.forEach(m => { try { m.delete(); } catch (e) {} }); }
  }
  // tebak 4 sudut panel (untuk foto unggahan); null bila tidak ketemu
  function detectQuad(cv, img, minArea) {
    const mats = [], del = m => { mats.push(m); return m; };
    try {
      const src = del(cv.matFromImageData(img)), sc = Math.min(1, C.MAXDIM / Math.max(img.width, img.height)), small = del(new cv.Mat());
      cv.resize(src, small, new cv.Size(Math.round(img.width * sc), Math.round(img.height * sc)), 0, 0, cv.INTER_AREA);
      const gray = del(new cv.Mat()); cv.cvtColor(small, gray, cv.COLOR_RGBA2GRAY); cv.GaussianBlur(gray, gray, new cv.Size(5, 5), 0);
      const q = findPanel(cv, gray, small.cols, small.rows, del, minArea);
      return q ? q.map(p => ({ x: p.x / sc, y: p.y / sc })) : null;
    } finally { mats.forEach(m => { try { m.delete(); } catch (e) {} }); }
  }
  return { readPanel, detectQuad, C };
});
