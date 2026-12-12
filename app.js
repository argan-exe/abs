/* UI & state Koreksi LJK. Semua teks Bahasa Indonesia. */
const KEY = 'ljk-sesi-v1';
const $ = id => document.getElementById(id);
const h = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [x, v] of Object.entries(a)) { if (x.startsWith('on')) e[x] = v; else if (x === 'class') e.className = v; else e.setAttribute(x, v); } k.flat().forEach(c => e.append(c)); return e; };
const FIELDS = [['mapel', 'Mata pelajaran'], ['kelas', 'Kelas/program'], ['tes', 'Nama tes'], ['materi', 'Materi pokok'], ['pengajar', 'Nama pengajar'], ['nbm', 'NBM/NIP'], ['semester', 'Semester'], ['tahun', 'Tahun pelajaran'], ['tglTes', 'Tanggal tes', 'date'], ['tglPeriksa', 'Tanggal diperiksa', 'date']];
let S = { f: { tes: 'SUMATIF AKHIR SEMESTER', semester: 'GANJIL' }, key: '', sk: { opsi: 5, benar: 2.5, salah: 0, skala: 100 }, students: [], cur: 0, mode: 'penuh' };
let tplBuf = null, stream = null, busy = false, pending = null;
const results = {}; // hasil baca unggahan massal (hanya di memori): indeks siswa -> {answers, flagList, imgUrl}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
try { const d = localStorage.getItem(KEY); if (d) S = Object.assign(S, JSON.parse(d)); } catch (e) {}

// ---- mesin
const eng = $('eng');
function boot() {
  eng.textContent = 'Memuat mesin pembaca…';
  Promise.all([loadOCV(), loadXL()]).then(() => { eng.textContent = 'Mesin siap.'; }).catch(() => {
    eng.replaceChildren('Gagal memuat mesin pembaca/Excel. ', h('button', { onclick: boot }, 'Coba lagi'));
  });
}
boot();
fetch('template/ABS_SAS_GANJIL.xlsx').then(r => r.ok ? r.arrayBuffer() : null).then(b => { if (b) tplBuf = b; }).catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('service-worker.js').catch(() => {});

// ---- navigasi
function show(s) { for (const x of ['setup', 'scan', 'hasil']) $(x).classList.toggle('hid', x !== s); document.querySelectorAll('nav button').forEach(b => b.classList.toggle('on', b.dataset.s === s));
  if (s !== 'scan') stopCam(); if (s === 'setup') drawSetup(); if (s === 'scan') drawScan(); if (s === 'hasil') drawHasil(); }
document.querySelectorAll('nav button').forEach(b => b.onclick = () => show(b.dataset.s));

// ---- skor
function score(ans) {
  const N = S.key.length; let b = 0;
  for (let i = 0; i < N; i++) if (S.key[i] === '*' || (ans[i] && ans[i] !== ' ' && ans[i] === S.key[i])) b++;
  const sal = N - b, skor = b * S.sk.benar + sal * S.sk.salah;
  return { b, sal, nilai: N ? Math.round(skor / (N * S.sk.benar) * S.sk.skala * 100) / 100 : 0 };
}

// ---- PERSIAPAN
function drawSetup() {
  const root = $('setup'); const msg = h('div', { class: 'err' });
  const useTpl = async buf => { try { const t = await XLSXIO.readTemplate(buf); tplBuf = buf; Object.assign(S.f, Object.fromEntries(Object.entries(t.fields).filter(([k, v]) => v))); 
    for (const k of ['tglTes', 'tglPeriksa']) if (t.fields[k] instanceof Date) S.f[k] = t.fields[k].toISOString().slice(0, 10);
    if (t.key) S.key = t.key; S.sk = t.scoring; if (t.students.length) S.students = t.students.map(s => ({ ...s, status: 'belum', ans: '' })); S.cur = 0; save(); drawSetup(); } catch (e) { msg.textContent = e.message; } };
  const file = h('input', { type: 'file', accept: '.xlsx', class: 'hid', onchange: async () => { if (file.files[0]) useTpl(await file.files[0].arrayBuffer()); } });
  const keyIn = h('input', { value: S.key, oninput: () => { keyIn.value = keyIn.value.toUpperCase().replace(/[^A-E*]/g, ''); S.key = keyIn.value; cnt.textContent = 'Jumlah soal: ' + S.key.length; save(); upd(); } });
  const cnt = h('div', {}, 'Jumlah soal: ' + S.key.length);
  const ff = FIELDS.map(([k, l, t]) => h('label', {}, l, h('input', { type: t || 'text', value: S.f[k] || '', oninput: e => { S.f[k] = e.target.value; save(); } })));
  const sk = [['benar', 'Skor benar'], ['salah', 'Skor salah'], ['skala', 'Skala nilai'], ['opsi', 'Jumlah opsi']].map(([k, l]) => h('label', {}, l, h('input', { type: 'number', step: '0.5', value: S.sk[k], oninput: e => { S.sk[k] = Number(e.target.value); save(); } })));
  const list = h('div'), info = h('div'), go = h('button', { onclick: () => show('scan') }, 'Mulai scan');
  const upd = () => { go.disabled = !(S.key.length >= 1 && S.key.length <= 50 && S.students.length); };
  const rl = () => { list.replaceChildren(...S.students.map((s, i) => h('div', { class: 'row' },
    h('input', { value: s.nama, oninput: e => { s.nama = e.target.value; save(); } }), h('select', { onchange: e => { s.jk = e.target.value; save(); } }, ...['', 'L', 'P'].map(o => h('option', { value: o, ...(s.jk === o ? { selected: '' } : {}) }, o || '-'))),
    h('button', { class: 'sec', onclick: () => { if (i) { [S.students[i - 1], S.students[i]] = [S.students[i], S.students[i - 1]]; save(); rl(); } } }, '↑'),
    h('button', { class: 'sec', onclick: () => { S.students.splice(i, 1); save(); rl(); } }, '✕'))));
    info.textContent = S.students.length + ' siswa' + (S.students.length > 39 ? ' — peringatan: Report hanya mencetak 39' : ''); info.className = S.students.length > 41 ? 'err' : ''; upd(); };
  const paste = h('textarea', { rows: 4, placeholder: 'Tempel banyak nama, satu per baris' });
  root.replaceChildren(
    h('div', { class: 'card' }, h('div', { class: 'row' }, h('button', { onclick: async () => { if (!tplBuf) { msg.textContent = 'Template bawaan belum termuat.'; return; } useTpl(tplBuf); } }, 'Pakai template bawaan'), h('button', { class: 'sec', onclick: () => file.click() }, 'Unggah template Excel'), h('a', { href: 'template/ABS_SAS_GANJIL.xlsx', download: 'ABS_SAS_GANJIL.xlsx', style: 'padding:8px 10px;border:1px solid var(--bd);border-radius:8px;color:var(--fg);text-decoration:none' }, 'Unduh template kosong'), file), h('small', {}, 'Data siswa tidak pernah keluar dari browser ini.'), msg),
    h('div', { class: 'card grid' }, ff, sk, h('label', {}, 'Kunci jawaban (A–E dan *)', keyIn, cnt)),
    h('div', { class: 'card' }, h('b', {}, 'Daftar siswa'), info, list, paste, h('div', { class: 'row' }, h('button', { class: 'sec', onclick: () => { S.students.push({ nama: '', jk: '', status: 'belum', ans: '' }); rl(); } }, '+ Siswa'),
      h('button', { class: 'sec', onclick: () => { paste.value.split('\n').map(x => x.trim()).filter(Boolean).forEach(n => S.students.push({ nama: n, jk: '', status: 'belum', ans: '' })); paste.value = ''; save(); rl(); } }, 'Tambah dari tempelan'))),
    h('div', { class: 'row' }, go, h('button', { class: 'sec', onclick: () => { if (confirm('Hapus data sesi di browser ini?')) { localStorage.removeItem(KEY); location.reload(); } } }, 'Hapus data sesi')));
  rl();
}

// ---- SCAN (jepret manual + atur 4 sudut panel)
const ASPECT = 0.40; // tinggi/lebar panel, harus sama dengan CSS .guide
let el = {}, shot = null, quad = null, drag = -1;
function nextIdx(from) { const n = S.students.length; for (let k = 0; k < n; k++) { const i = (from + k) % n; if (S.students[i].status === 'belum') return i; } return -1; }
function drawScan() {
  const root = $('scan'); if (!S.students.length || !S.key) { root.replaceChildren(h('div', { class: 'card' }, 'Lengkapi persiapan dulu.')); return; }
  el.banner = h('div', { class: 'banner' }); el.status = h('div'); el.video = h('video', { playsinline: '', muted: '', autoplay: '' });
  el.review = h('div', { class: 'card hid' }); el.list = h('div', { class: 'card' }); el.torch = h('button', { class: 'sec hid' }, 'Senter');
  el.adj = h('canvas'); el.adj.style.touchAction = 'none';
  const pos = e => { const r = el.adj.getBoundingClientRect(); return { x: (e.clientX - r.left) * el.adj.width / r.width, y: (e.clientY - r.top) * el.adj.height / r.height }; };
  el.adj.onpointerdown = e => { const p = pos(e); let b = -1, bd = el.adj.width / 8; quad.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; b = i; } }); drag = b; if (b >= 0) el.adj.setPointerCapture(e.pointerId); };
  el.adj.onpointermove = e => { if (drag < 0) return; const p = pos(e); quad[drag] = { x: Math.max(0, Math.min(el.adj.width, p.x)), y: Math.max(0, Math.min(el.adj.height, p.y)) }; paintAdj(); };
  el.adj.onpointerup = () => { drag = -1; };
  const up1 = h('input', { type: 'file', accept: 'image/*', class: 'hid', onchange: () => { if (up1.files[0]) loadFile(up1.files[0]); up1.value = ''; } });
  const upN = h('input', { type: 'file', accept: 'image/*', multiple: '', class: 'hid', onchange: () => { const fs = [...upN.files]; upN.value = ''; if (fs.length) unggah(fs); } });
  el.live = h('div', {}, h('div', { class: 'vid' }, el.video, h('div', { class: 'guide' })),
    h('div', { style: 'display:flex;justify-content:center;margin:12px 0' }, h('button', { onclick: capture, 'aria-label': 'Jepret', style: 'width:84px;height:84px;border-radius:50%;padding:0;font-size:38px;line-height:1;border:5px solid #fff;box-shadow:0 0 0 3px var(--ac)' }, '📷')),
    h('div', { class: 'row', style: 'justify-content:center' }, el.torch),
    h('div', { class: 'card' }, h('b', {}, 'Sudah punya hasil scan/foto?'),
      h('div', { class: 'row', style: 'margin:6px 0' }, h('button', { class: 'sec', onclick: () => upN.click() }, '📁 Unggah scan (otomatis, bisa banyak)'), h('button', { class: 'sec', onclick: () => up1.click() }, '🖼 Unggah 1 foto, atur sudut sendiri'), up1, upN),
      h('small', { style: 'color:#c77700' }, '⚠ Pastikan file yang diunggah sudah urut sesuai nomor absen. Aplikasi memasangkan file pertama ke siswa berikutnya, dan seterusnya. Salah urutan menjadi tanggung jawab pengguna. Cek kolom "file" di daftar siswa sebelum menyimpan.')),
    h('small', {}, 'Kamera: cocokkan garis kuning putus-putus dengan garis tepi panel JAWABAN, lalu ketuk tombol kamera.'));
  el.adjBox = h('div', { class: 'card hid' }, h('div', {}, 'Geser 4 titik kuning tepat ke 4 sudut garis tepi panel JAWABAN.'), el.adj,
    h('div', { class: 'row' }, h('button', { onclick: baca }, 'Baca jawaban'), h('button', { class: 'sec', onclick: retake }, 'Ulang foto')));
  root.replaceChildren(h('div', { class: 'card' }, el.banner), el.live, el.adjBox, el.status, el.review, el.list);
  if (S.students[S.cur].status !== 'belum' && nextIdx(S.cur) >= 0 && !el.manual) S.cur = nextIdx(S.cur);
  refresh(); startCam();
}
function refresh() {
  const done = S.students.filter(s => s.status !== 'belum').length, s = S.students[S.cur];
  el.banner.textContent = nextIdx(0) < 0 ? 'Semua siswa selesai — buka tab Hasil' : `Berikutnya: No. ${S.cur + 1} — ${s.nama.toUpperCase()}   (${done}/${S.students.length})`;
  el.list.replaceChildren(...S.students.map((x, i) => h('div', { class: 'st' + (i === S.cur ? ' cur' : ''), onclick: () => { S.cur = i; el.manual = true; el.review.classList.add('hid'); save(); refresh(); if (x.cek) { el.live.classList.add('hid'); el.adjBox.classList.add('hid'); lock(openFor(i)); } } },
    h('span', {}, `${i + 1}. ${x.nama}`, x.src ? h('small', { style: 'opacity:.6' }, ` — file: ${x.src}`) : ''),
    h('span', { style: 'display:flex;gap:6px;align-items:center' },
      h('span', { style: x.cek ? 'color:#e69a00;font-weight:700' : '' }, x.cek ? 'perlu dicek' : x.status === 'ok' ? 'tersimpan (' + score(x.ans).nilai + ')' : x.status === 'lewat' ? 'dilewati' : 'belum'),
      x.cek ? h('button', { class: 'sec', style: 'padding:3px 8px', onclick: e => { e.stopPropagation(); ulangUnggah(i); } }, 'Unggah ulang') : ''))));
}
const openFor = i => results[i] || { answers: S.students[i].ans, flagList: S.students[i].fl || [], stored: true };
async function startCam() {
  if (stream) return;
  try {
    if (!isSecureContext) throw new Error('Kamera butuh HTTPS.');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    el.video.srcObject = stream; await el.video.play();
    const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities ? tr.getCapabilities() : {};
    if (cap.focusMode && cap.focusMode.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    if (cap.torch) { let on = false; el.torch.classList.remove('hid'); el.torch.onclick = () => { on = !on; tr.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); }; }
  } catch (e) { el.status.className = 'err'; el.status.textContent = /Permission|NotAllowed/i.test(e.name + e.message) ? 'Izin kamera ditolak. Izinkan kamera di pengaturan browser.' : 'Kamera tidak bisa dipakai: ' + e.message; }
}
function stopCam() { if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
function capture() {
  const v = el.video; if (!v.videoWidth) { el.status.textContent = 'Kamera belum siap.'; return; }
  const sc = Math.min(1, 1920 / Math.max(v.videoWidth, v.videoHeight)), c = document.createElement('canvas');
  c.width = Math.round(v.videoWidth * sc); c.height = Math.round(v.videoHeight * sc); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  setShot(c, false);
}
async function loadFile(f) { // foto/scan yang sudah ada
  try {
    const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }), sc = Math.min(1, 1920 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
    c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); setShot(c, true);
  } catch (e) { el.status.className = 'err'; el.status.textContent = 'Foto tidak bisa dibuka: ' + e.message; }
}
function setShot(c, auto) {
  shot = c; const W = c.width, H = c.height; let note = '';
  // sudut awal = bingkai panduan; untuk foto unggahan coba tebak otomatis dulu
  const w = W * 0.92, hh = w * ASPECT, x0 = W * 0.04, y0 = (H - hh) / 2;
  quad = [{ x: x0, y: y0 }, { x: x0 + w, y: y0 }, { x: x0 + w, y: y0 + hh }, { x: x0, y: y0 + hh }];
  if (auto && window.cv && cv.Mat) { try { const q = LJKA.detectQuad(cv, c.getContext('2d').getImageData(0, 0, W, H)); if (q) { quad = q; note = 'Sudut terdeteksi otomatis — periksa dan geser kalau meleset.'; } else note = 'Sudut belum terdeteksi — geser 4 titik ke sudut panel.'; } catch (e) { note = 'Geser 4 titik ke sudut panel.'; } }
  if (el.video) el.video.pause(); el.live.classList.add('hid'); el.adjBox.classList.remove('hid'); el.adj.width = W; el.adj.height = H; el.adj.style.width = '100%'; el.status.className = ''; el.status.textContent = note; paintAdj();
}
function paintAdj() {
  const g = el.adj.getContext('2d'), W = el.adj.width; g.drawImage(shot, 0, 0); g.lineWidth = Math.max(2, W / 400); g.strokeStyle = '#ff0'; g.beginPath();
  quad.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.closePath(); g.stroke();
  quad.forEach(p => { g.fillStyle = '#ff0'; g.beginPath(); g.arc(p.x, p.y, W / 70, 0, 7); g.fill(); });
}
function retake() { el.adjBox.classList.add('hid'); el.live.classList.remove('hid'); el.review.classList.add('hid'); el.status.textContent = ''; el.video.play(); }
function baca() {
  if (busy) return; if (!window.cv || !cv.Mat) { el.status.className = 'err'; el.status.textContent = 'Mesin pembaca belum siap.'; return; }
  busy = true; el.status.className = ''; el.status.textContent = 'Membaca…';
  setTimeout(() => { // beri waktu UI menampilkan "Membaca…"
    try {
      const img = shot.getContext('2d').getImageData(0, 0, shot.width, shot.height);
      pending = LJKA.readPanel(cv, img, { numQuestions: S.key.length, quad });
      const f = pending.flags; el.status.textContent = `Terbaca ${pending.answers.replace(/ /g, '').length}/${S.key.length}` + (pending.debug.nominal ? ' — kisi dari perkiraan, periksa teliti' : '') + ((f.ganda.length + f.silang.length) ? ` — periksa: ${[...f.ganda, ...f.silang].join(', ')}` : '');
      lock();
    } catch (e) { el.status.className = 'err'; el.status.textContent = (e.stage === 'panel' ? 'Panel tidak ditemukan: ' : e.stage === 'kisi' ? 'Kisi tidak terbaca: ' : 'Error: ') + e.message + ' Coba geser titik sudut lalu baca lagi.'; }
    finally { busy = false; }
  }, 30);
}
const rot = (c, deg) => { const o = document.createElement('canvas'); o.width = c.height; o.height = c.width; const g = o.getContext('2d'); g.translate(o.width / 2, o.height / 2); g.rotate(deg * Math.PI / 180); g.drawImage(c, -c.width / 2, -c.height / 2); return o; };
async function readFileAuto(f) { // baca seluruh file scan: cari panel sendiri, coba putar 0/90/270
  const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }), sc = Math.min(1, 2400 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas');
  c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc); c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); if (bmp.close) bmp.close();
  let err;
  for (const deg of [0, 90, 270]) {
    const cc = deg ? rot(c, deg) : c, img = cc.getContext('2d').getImageData(0, 0, cc.width, cc.height);
    try { return LJKA.readPanel(cv, img, { numQuestions: S.key.length, minArea: 0.06, maxDim: 2400 }); } catch (e) { err = err || e; }
  }
  throw err;
}
async function unggah(files) {
  if (busy) return; if (!window.cv || !cv.Mat) { el.status.className = 'err'; el.status.textContent = 'Mesin pembaca belum siap.'; return; }
  busy = true; el.status.className = '';
  try {
    if (files.length === 1) { // satu file: baca otomatis, kalau gagal beralih ke atur sudut manual
      el.status.textContent = 'Membaca…'; await new Promise(r => setTimeout(r, 30));
      try { pending = await readFileAuto(files[0]); el.status.textContent = `Terbaca ${pending.answers.replace(/ /g, '').length}/${S.key.length}` + (pending.debug.nominal ? ' — kisi dari perkiraan, periksa teliti' : ''); lock(); return; }
      catch (e) { busy = false; await loadFile(files[0]); el.status.textContent = 'Panel tidak terbaca otomatis — geser 4 titik ke sudut panel.'; return; }
    }
    const targets = []; for (let i = S.cur; i < S.students.length && targets.length < files.length; i++) if (S.students[i].status === 'belum') targets.push(i);
    const lines = []; let okN = 0;
    if (files.length > targets.length) lines.push(`Hanya ${targets.length} siswa tersisa; ${files.length - targets.length} file terakhir diabaikan.`);
    for (let k = 0; k < targets.length; k++) {
      const st = S.students[targets[k]], f = files[k]; el.status.textContent = `Membaca ${k + 1}/${targets.length}: ${f.name}…`; await new Promise(r => setTimeout(r, 30));
      try {
        const r = await readFileAuto(f), t = annotated(r), fl = [...r.flags.ganda, ...r.flags.silang];
        results[targets[k]] = { answers: r.answers, flagList: fl, imgUrl: t.toDataURL('image/jpeg', 0.7) };
        Object.assign(st, { ans: r.answers.padEnd(S.key.length, ' '), status: 'ok', src: f.name, fl, cek: fl.length > 0 || !!r.debug.nominal }); okN++;
      } catch (e) { lines.push(`Gagal: ${f.name} (untuk ${st.nama}) — ${e.message}`); }
    }
    save(); refresh();
    const cekN = S.students.filter(s => s.cek).length;
    el.status.replaceChildren(h('div', {}, `Selesai: ${okN} terbaca${cekN ? `, ${cekN} perlu dicek` : ''}. Pastikan nama sesuai file di daftar bawah.`), ...lines.map(l => h('div', { class: 'err' }, l)));
    const c = S.students.findIndex(s => s.cek);
    if (c >= 0) { S.cur = c; el.manual = true; el.live.classList.add('hid'); el.adjBox.classList.add('hid'); lock(openFor(c)); }
    else { const n = nextIdx(0); if (n >= 0) S.cur = n; refresh(); }
  } finally { busy = false; }
}
// unggah ulang satu file untuk siswa i (mis. hasil massal akurasinya buruk)
function ulangUnggah(i) {
  const inp = h('input', { type: 'file', accept: 'image/*' });
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f || busy) return;
    if (!window.cv || !cv.Mat) { el.status.className = 'err'; el.status.textContent = 'Mesin pembaca belum siap.'; return; }
    busy = true; el.status.className = ''; el.status.textContent = `Membaca ulang untuk ${S.students[i].nama}…`;
    S.cur = i; el.manual = true; el.review.classList.add('hid'); el.live.classList.add('hid'); el.adjBox.classList.add('hid');
    try {
      await new Promise(r => setTimeout(r, 30));
      const r = await readFileAuto(f), t = annotated(r), fl = [...r.flags.ganda, ...r.flags.silang];
      results[i] = { answers: r.answers, flagList: fl, imgUrl: t.toDataURL('image/jpeg', 0.7) };
      Object.assign(S.students[i], { ans: r.answers.padEnd(S.key.length, ' '), status: 'ok', src: f.name, fl, cek: true }); // tetap "perlu dicek" sampai Anda setujui
      save(); refresh(); el.status.textContent = ''; lock(openFor(i));
    } catch (e) { busy = false; el.status.textContent = 'Tidak terbaca otomatis — geser 4 titik ke sudut panel.'; await loadFile(f); }
    finally { busy = false; }
  };
  inp.click();
}
function annotated(r) { // panel hasil rektifikasi + kotak jawaban
  const t = document.createElement('canvas'); t.width = r.panel.width; t.height = r.panel.height; const g = t.getContext('2d');
  g.putImageData(new ImageData(r.warped.data, r.warped.width, r.warped.height), 0, 0); g.lineWidth = 4;
  r.marks.forEach(m => { g.strokeStyle = (m.ganda || m.batal) ? '#e69a00' : '#1a9a4a'; g.strokeRect(m.x - 18, m.y - 18, 36, 36); });
  return t;
}
function lock(r0) {
  if (navigator.vibrate) navigator.vibrate(80);
  const r = r0 || pending, N = S.key.length, flagged = new Set(r.flagList || [...r.flags.ganda, ...r.flags.silang]), batch = !!(r.imgUrl || r.stored);
  let pic; if (r.imgUrl) pic = h('img', { src: r.imgUrl, style: 'width:100%' }); else if (r.warped) { pic = annotated(r); pic.style.width = '100%'; } else pic = h('small', {}, 'Foto tidak tersedia (halaman dimuat ulang). Periksa jawaban lewat nomor di bawah.');
  const inp = h('input', { value: r.answers, maxlength: N, style: 'width:100%;font-family:monospace;white-space:pre' });
  const prev = h('div'), chips = h('div', { class: 'chips' }), pick = h('div', { class: 'row' });
  let sel = -1; // soal yang sedang diedit lewat ketukan
  const setAt = (i, ch) => { const a = inp.value.padEnd(N, ' ').split(''); a[i] = ch; inp.value = a.join(''); flagged.delete(i + 1);
    let n = -1; for (let k = i + 1; k < N; k++) if (flagged.has(k + 1)) { n = k; break; } sel = n; upd(); };
  const upd = () => { inp.value = inp.value.toUpperCase().replace(/[^A-E ]/g, '').slice(0, N); const a = inp.value.padEnd(N, ' '), sc = score(a);
    prev.textContent = `Benar ${sc.b}, salah ${sc.sal}, nilai ${sc.nilai} (pratinjau; rumus Excel yang berlaku)`;
    chips.replaceChildren(...[...a].map((ch, i) => h('div', { class: 'chip' + (flagged.has(i + 1) ? ' w' : ''), style: 'cursor:pointer' + (i === sel ? ';outline:3px solid var(--ac)' : ''), onclick: () => { sel = i; upd(); } }, `${i + 1}${ch === ' ' ? '·' : ch}`)));
    pick.replaceChildren(...(sel < 0 ? [h('small', {}, 'Ketuk nomor soal untuk mengubah jawabannya.')] : [h('b', {}, `Soal ${sel + 1}:`), ...[...'ABCDE'].map(L => h('button', { onclick: () => setAt(sel, L) }, L)), h('button', { class: 'sec', onclick: () => setAt(sel, ' ') }, 'Kosong'), h('button', { class: 'sec', onclick: () => { sel = -1; upd(); } }, 'Tutup')])); };
  inp.oninput = upd;
  const next = () => { el.manual = false; const n = nextIdx(S.cur + 1); if (n >= 0) S.cur = n; done(); };
  const done = () => { pending = null; save(); refresh(); retake(); };
  const accept = () => { const a = inp.value.padEnd(N, ' '), dup = S.students.findIndex((s, i) => i !== S.cur && s.status === 'ok' && s.ans === a);
    if (dup >= 0 && !confirm(`Jawaban identik dengan ${S.students[dup].nama}. Tetap simpan?`)) return;
    const st = S.students[S.cur]; Object.assign(st, { ans: a, status: 'ok' }); delete st.cek; st.fl = [];
    if (batch) { const c = S.students.findIndex(s => s.cek); save(); if (c >= 0) { S.cur = c; refresh(); lock(openFor(c)); return; } const n = nextIdx(0); if (n >= 0) S.cur = n; done(); return; }
    next(); };
  sel = flagged.size ? Math.min(...flagged) - 1 : -1; upd(); // langsung pilih soal bertanda pertama
  el.review.replaceChildren(h('b', {}, `${S.cur + 1}. ${S.students[S.cur].nama}`), pic, chips, pick, h('div', {}, 'Jawaban (A–E, spasi = kosong):'), inp, prev,
    h('div', { class: 'row' }, h('button', { onclick: accept }, 'Cocok — simpan & lanjut'), ...(batch ? [h('button', { class: 'sec', onclick: () => ulangUnggah(S.cur) }, 'Unggah ulang')] : [h('button', { class: 'sec', onclick: () => el.review.classList.add('hid') }, 'Atur sudut lagi')]),
      h('button', { class: 'sec', onclick: () => { el.review.classList.add('hid'); retake(); } }, batch ? 'Tutup' : 'Foto ulang'),
      h('button', { class: 'sec', onclick: () => { S.students[S.cur].status = 'lewat'; S.students[S.cur].ans = ''; delete S.students[S.cur].cek; next(); } }, 'Lewati (tidak hadir)'),
      h('button', { class: 'sec', onclick: () => { if (S.cur > 0) { S.cur--; S.students[S.cur].status = 'belum'; delete S.students[S.cur].cek; } done(); } }, 'Mundur')));
  el.review.classList.remove('hid'); el.review.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ---- HASIL
function drawHasil() {
  const root = $('hasil'), N = S.key.length, left = S.students.filter(s => s.status === 'belum').length;
  const dl = h('button', { onclick: async () => {
    const cekN = S.students.filter(x => x.cek).length; if (cekN && !confirm(`${cekN} siswa masih "perlu dicek". Tetap unduh?`)) return;
    try { const blob = await XLSXIO.buildWorkbook(tplBuf, { fields: S.f, key: S.key, scoring: S.sk, students: S.students });
      const cl = x => String(x || '').replace(/[^\w\-]+/g, '_'), d = (S.f.tglTes || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
      const a = h('a', { href: URL.createObjectURL(blob), download: `ABS_SAS_${cl(S.f.kelas)}_${cl(S.f.mapel)}_${d}.xlsx` }); document.body.append(a); a.click(); a.remove();
    } catch (e) { alert('Gagal membuat Excel: ' + e.message); } } }, 'Unduh Excel (.xlsx)');
  dl.disabled = left > 0 || !tplBuf;
  const file = h('input', { type: 'file', accept: '.json', class: 'hid', onchange: async () => { try { S = Object.assign(S, JSON.parse(await file.files[0].text())); save(); drawHasil(); } catch (e) { alert('Cadangan tidak valid.'); } } });
  root.replaceChildren(h('div', { class: 'card' }, left ? `${left} siswa belum dipindai/dilewati.` : 'Semua siswa selesai.',
    h('table', {}, h('tr', {}, ...['No', 'Nama', 'Jawaban', 'Benar', 'Salah', 'Nilai', 'Status'].map(x => h('th', {}, x))),
      ...S.students.map((s, i) => { const sc = s.status === 'ok' ? score(s.ans) : null; return h('tr', {}, h('td', {}, i + 1), h('td', {}, s.nama), h('td', { style: 'font-family:monospace;white-space:pre' }, s.ans || ''), h('td', {}, sc ? sc.b : ''), h('td', {}, sc ? sc.sal : ''), h('td', {}, sc ? sc.nilai : ''), h('td', {}, s.cek ? 'perlu dicek' : s.status)); }))),
    h('div', { class: 'row' }, dl, h('button', { class: 'sec', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })), download: 'cadangan-ljk.json' }); a.click(); } }, 'Unduh cadangan (.json)'),
      h('button', { class: 'sec', onclick: () => file.click() }, 'Muat cadangan'), file,
      h('button', { class: 'sec', onclick: () => { if (confirm('Mulai sesi baru? Semua data hilang.')) { localStorage.removeItem(KEY); location.reload(); } } }, 'Sesi baru')),
    h('small', {}, 'Nilai di tabel adalah pratinjau; rumus Excel yang berlaku. Nama tersimpan hanya di browser ini.'));
}
show('setup');
