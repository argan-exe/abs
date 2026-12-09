/* UI & state Koreksi LJK. Semua teks Bahasa Indonesia. */
const LOCK_STABLE = 3, READ_MS = 600, KEY = 'ljk-sesi-v1';
const $ = id => document.getElementById(id);
const h = (t, a = {}, ...k) => { const e = document.createElement(t); for (const [x, v] of Object.entries(a)) { if (x.startsWith('on')) e[x] = v; else if (x === 'class') e.className = v; else e.setAttribute(x, v); } k.flat().forEach(c => e.append(c)); return e; };
const FIELDS = [['mapel', 'Mata pelajaran'], ['kelas', 'Kelas/program'], ['tes', 'Nama tes'], ['materi', 'Materi pokok'], ['pengajar', 'Nama pengajar'], ['nbm', 'NBM/NIP'], ['semester', 'Semester'], ['tahun', 'Tahun pelajaran'], ['tglTes', 'Tanggal tes', 'date'], ['tglPeriksa', 'Tanggal diperiksa', 'date']];
let S = { f: { tes: 'SUMATIF AKHIR SEMESTER', semester: 'GANJIL' }, key: '', sk: { opsi: 5, benar: 2.5, salah: 0, skala: 100 }, students: [], cur: 0, mode: 'penuh' };
let tplBuf = null, stream = null, timer = null, busy = false, pending = null, last = '', stable = 0, frozen = false, lastAcc = null;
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

// ---- SCAN
let el = {};
function nextIdx(from) { const n = S.students.length; for (let k = 0; k < n; k++) { const i = (from + k) % n; if (S.students[i].status === 'belum') return i; } return -1; }
function drawScan() {
  const root = $('scan'); if (!S.students.length || !S.key) { root.replaceChildren(h('div', { class: 'card' }, 'Lengkapi persiapan dulu.')); return; }
  el.banner = h('div', { class: 'banner' }); el.status = h('div'); el.video = h('video', { playsinline: '', muted: '', autoplay: '' }); el.prev = h('canvas', { width: 400, height: 160 });
  el.review = h('div', { class: 'card hid' }); el.list = h('div', { class: 'card' }); el.torch = h('button', { class: 'sec hid' }, 'Senter');
  el.mode = h('select', { onchange: e => { S.mode = e.target.value; save(); } }, h('option', { value: 'penuh' }, 'Otomatis saat semua soal terisi dan stabil'), h('option', { value: 'kosong' }, 'Boleh kunci walau ada soal kosong'));
  el.mode.value = S.mode;
  root.replaceChildren(h('div', { class: 'card' }, el.banner), h('div', { class: 'vid' }, el.video, h('div', { class: 'guide' })), el.status,
    h('div', { class: 'row' }, h('button', { onclick: () => lock() }, 'Kunci sekarang'), el.torch, el.mode), el.prev, el.review, el.list);
  if (S.students[S.cur].status !== 'belum' && nextIdx(S.cur) >= 0 && !el.manual) S.cur = nextIdx(S.cur);
  refresh(); startCam();
}
function refresh() {
  const done = S.students.filter(s => s.status !== 'belum').length, s = S.students[S.cur];
  el.banner.textContent = nextIdx(0) < 0 ? 'Semua siswa selesai — buka tab Hasil' : `Berikutnya: No. ${S.cur + 1} — ${s.nama.toUpperCase()}   (${done}/${S.students.length})`;
  el.list.replaceChildren(...S.students.map((x, i) => h('div', { class: 'st' + (i === S.cur ? ' cur' : ''), onclick: () => { S.cur = i; el.manual = true; frozen = false; el.review.classList.add('hid'); save(); refresh(); } },
    h('span', {}, `${i + 1}. ${x.nama}`), h('span', {}, x.status === 'ok' ? 'tersimpan (' + score(x.ans).nilai + ')' : x.status === 'lewat' ? 'dilewati' : 'belum'))));
}
async function startCam() {
  if (stream) return;
  try {
    if (!isSecureContext) throw new Error('Kamera butuh HTTPS.');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    el.video.srcObject = stream; await el.video.play();
    const tr = stream.getVideoTracks()[0], cap = tr.getCapabilities ? tr.getCapabilities() : {};
    if (cap.focusMode && cap.focusMode.includes('continuous')) tr.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
    if (cap.torch) { let on = false; el.torch.classList.remove('hid'); el.torch.onclick = () => { on = !on; tr.applyConstraints({ advanced: [{ torch: on }] }).catch(() => {}); }; }
    timer = setInterval(tick, READ_MS);
  } catch (e) { el.status.className = 'err'; el.status.textContent = /Permission|NotAllowed/i.test(e.name + e.message) ? 'Izin kamera ditolak. Izinkan kamera di pengaturan browser.' : 'Kamera tidak bisa dipakai: ' + e.message; }
}
function stopCam() { clearInterval(timer); timer = null; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
document.addEventListener('visibilitychange', () => { if (document.hidden) { clearInterval(timer); timer = null; } else if (stream && !timer) timer = setInterval(tick, READ_MS); });
function tick() {
  if (busy || frozen || document.hidden || !window.cv || !cv.Mat || !el.video.videoWidth || nextIdx(0) < 0) return;
  busy = true; el.status.className = '';
  try {
    const v = el.video, c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
    const g = c.getContext('2d'); g.drawImage(v, 0, 0); const img = g.getImageData(0, 0, c.width, c.height);
    const r = LJKA.readPanel(cv, img, { numQuestions: S.key.length }); pending = r;
    const px = el.prev.getContext('2d'); el.prev.width = 400; el.prev.height = Math.round(400 * r.panel.height / r.panel.width);
    const t = document.createElement('canvas'); t.width = r.warped.width; t.height = r.warped.height; t.getContext('2d').putImageData(new ImageData(r.warped.data, r.warped.width, r.warped.height), 0, 0); px.drawImage(t, 0, 0, el.prev.width, el.prev.height);
    const N = S.key.length, filled = r.answers.replace(/ /g, '').length, f = r.flags, bad = f.ganda.length + f.silang.length;
    if (lastAcc !== null && r.answers === lastAcc) { el.status.textContent = 'Lembar yang sama sudah disimpan. Ganti lembar berikutnya.'; return; }
    if (lastAcc !== null) lastAcc = null;
    stable = r.answers === last ? stable + 1 : 1; last = r.answers;
    const okFull = filled === N && !bad, okBlank = S.mode === 'kosong';
    el.status.textContent = `Terbaca ${filled}/${N}` + (bad ? ` — periksa: ${[...f.ganda, ...f.silang].join(', ')}` : '') + (okFull || (okBlank && !bad) ? ` — mengunci (${Math.min(stable, LOCK_STABLE)}/${LOCK_STABLE})` : ' — belum lengkap');
    if ((okFull || (okBlank && !bad)) && stable >= LOCK_STABLE) lock();
  } catch (e) { last = ''; stable = 0; lastAcc = null; el.status.className = 'err'; el.status.textContent = (e.stage === 'panel' ? 'Panel tidak ditemukan: ' : e.stage === 'kisi' ? 'Kisi tidak terbaca: ' : 'Error: ') + e.message; }
  finally { busy = false; }
}
function lock() {
  if (!pending) { el.status.textContent = 'Belum ada hasil bacaan.'; return; }
  frozen = true; el.video.pause(); if (navigator.vibrate) navigator.vibrate(80);
  const r = pending, N = S.key.length, flagged = new Set([...r.flags.ganda, ...r.flags.silang]);
  const t = document.createElement('canvas'); t.width = r.panel.width; t.height = r.panel.height; const g = t.getContext('2d'); g.putImageData(new ImageData(r.warped.data, r.warped.width, r.warped.height), 0, 0); g.lineWidth = 4;
  r.marks.forEach(m => { g.strokeStyle = (m.ganda || m.batal) ? '#e69a00' : '#1a9a4a'; g.strokeRect(m.x - 18, m.y - 18, 36, 36); });
  t.style.width = '100%';
  const inp = h('input', { value: r.answers, maxlength: N, style: 'width:100%;font-family:monospace;white-space:pre' });
  const prev = h('div'), chips = h('div', { class: 'chips' });
  const upd = () => { inp.value = inp.value.toUpperCase().replace(/[^A-E ]/g, '').slice(0, N); const a = inp.value.padEnd(N, ' '), sc = score(a);
    prev.textContent = `Benar ${sc.b}, salah ${sc.sal}, nilai ${sc.nilai} (pratinjau; rumus Excel yang berlaku)`;
    chips.replaceChildren(...[...a].map((ch, i) => h('div', { class: 'chip' + (flagged.has(i + 1) ? ' w' : '') }, `${i + 1}${ch === ' ' ? '·' : ch}`))); };
  inp.oninput = upd; upd();
  const accept = () => { const a = inp.value.padEnd(N, ' '), dup = S.students.findIndex((s, i) => i !== S.cur && s.status === 'ok' && s.ans === a);
    if (dup >= 0 && !confirm(`Jawaban identik dengan ${S.students[dup].nama}. Tetap simpan?`)) return;
    Object.assign(S.students[S.cur], { ans: a, status: 'ok' }); lastAcc = r.answers; el.manual = false; const n = nextIdx(S.cur + 1); if (n >= 0) S.cur = n; closeRev(); };
  const closeRev = () => { frozen = false; pending = null; last = ''; stable = 0; el.video.play(); el.review.classList.add('hid'); save(); refresh(); };
  el.review.replaceChildren(t, chips, h('div', {}, 'Jawaban (A–E, spasi = kosong):'), inp, prev,
    h('div', { class: 'row' }, h('button', { onclick: accept }, 'Cocok — simpan & lanjut'), h('button', { class: 'sec', onclick: () => { closeRev(); } }, 'Scan ulang'),
      h('button', { class: 'sec', onclick: () => { S.students[S.cur].status = 'lewat'; S.students[S.cur].ans = ''; el.manual = false; const n = nextIdx(S.cur + 1); if (n >= 0) S.cur = n; closeRev(); } }, 'Lewati (tidak hadir)'),
      h('button', { class: 'sec', onclick: () => { if (S.cur > 0) { S.cur--; S.students[S.cur].status = 'belum'; } closeRev(); } }, 'Mundur')));
  el.review.classList.remove('hid');
}

// ---- HASIL
function drawHasil() {
  const root = $('hasil'), N = S.key.length, left = S.students.filter(s => s.status === 'belum').length;
  const dl = h('button', { onclick: async () => {
    try { const blob = await XLSXIO.buildWorkbook(tplBuf, { fields: S.f, key: S.key, scoring: S.sk, students: S.students });
      const cl = x => String(x || '').replace(/[^\w\-]+/g, '_'), d = (S.f.tglTes || new Date().toISOString().slice(0, 10)).replace(/-/g, '');
      const a = h('a', { href: URL.createObjectURL(blob), download: `ABS_SAS_${cl(S.f.kelas)}_${cl(S.f.mapel)}_${d}.xlsx` }); document.body.append(a); a.click(); a.remove();
    } catch (e) { alert('Gagal membuat Excel: ' + e.message); } } }, 'Unduh Excel (.xlsx)');
  dl.disabled = left > 0 || !tplBuf;
  const file = h('input', { type: 'file', accept: '.json', class: 'hid', onchange: async () => { try { S = Object.assign(S, JSON.parse(await file.files[0].text())); save(); drawHasil(); } catch (e) { alert('Cadangan tidak valid.'); } } });
  root.replaceChildren(h('div', { class: 'card' }, left ? `${left} siswa belum dipindai/dilewati.` : 'Semua siswa selesai.',
    h('table', {}, h('tr', {}, ...['No', 'Nama', 'Jawaban', 'Benar', 'Salah', 'Nilai', 'Status'].map(x => h('th', {}, x))),
      ...S.students.map((s, i) => { const sc = s.status === 'ok' ? score(s.ans) : null; return h('tr', {}, h('td', {}, i + 1), h('td', {}, s.nama), h('td', { style: 'font-family:monospace;white-space:pre' }, s.ans || ''), h('td', {}, sc ? sc.b : ''), h('td', {}, sc ? sc.sal : ''), h('td', {}, sc ? sc.nilai : ''), h('td', {}, s.status)); }))),
    h('div', { class: 'row' }, dl, h('button', { class: 'sec', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(S)], { type: 'application/json' })), download: 'cadangan-ljk.json' }); a.click(); } }, 'Unduh cadangan (.json)'),
      h('button', { class: 'sec', onclick: () => file.click() }, 'Muat cadangan'), file,
      h('button', { class: 'sec', onclick: () => { if (confirm('Mulai sesi baru? Semua data hilang.')) { localStorage.removeItem(KEY); location.reload(); } } }, 'Sesi baru')),
    h('small', {}, 'Nilai di tabel adalah pratinjau; rumus Excel yang berlaku. Nama tersimpan hanya di browser ini.'));
}
show('setup');
