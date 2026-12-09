/* Baca & tulis template Excel (global XLSXIO). Butuh ExcelJS. */
(function (root) {
  const R0 = 20, RMAX = 60, MAXSISWA = 41;
  const val = v => (v && typeof v === 'object' && 'result' in v) ? v.result : (v && v.richText ? v.richText.map(t => t.text).join('') : v);
  const str = v => { v = val(v); return v == null ? '' : String(v); };

  async function readTemplate(buf) {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
    const d = wb.getWorksheet('Data'); if (!d) throw new Error('Sheet "Data" tidak ada di template.');
    const f = { sekolah: str(d.getCell('D5').value), mapel: str(d.getCell('D6').value), kelas: str(d.getCell('D7').value),
      tes: str(d.getCell('D8').value), materi: str(d.getCell('D9').value), pengajar: str(d.getCell('D10').value), nbm: str(d.getCell('H10').value),
      semester: str(d.getCell('H5').value), tahun: str(d.getCell('H6').value), tglTes: val(d.getCell('H7').value), tglPeriksa: val(d.getCell('H8').value) };
    const num = (c, def) => { const v = Number(val(d.getCell(c).value)); return isFinite(v) && val(d.getCell(c).value) !== null ? v : def; };
    const scoring = { opsi: num('F14', 5), benar: num('G14', 2.5), salah: num('H14', 0), skala: num('I14', 100) };
    const students = [];
    for (let r = R0; r <= RMAX; r++) { const n = str(d.getCell('B' + r).value); if (!n) break; students.push({ nama: n, jk: str(d.getCell('C' + r).value) }); }
    return { fields: f, key: str(d.getCell('D14').value), scoring, students };
  }

  // cek kolom Report selain B/C: selisih baris rujukan harus konstan
  function verifyReport(rep) {
    const bad = [];
    for (const col of ['D', 'F', 'G', 'H', 'I', 'J', 'K']) {
      let delta = null;
      for (let i = 0; i < 39; i++) {
        const v = rep.getCell(col + (12 + i)).value, t = v && v.formula ? v.formula : (typeof v === 'string' ? v : '');
        const m = /[A-Za-z]+!?\$?[A-Z]+\$?(\d+)/.exec(t); if (!m) continue;
        const dd = Number(m[1]) - i; if (delta === null) delta = dd; else if (dd !== delta) { bad.push(col + (12 + i)); break; }
      }
    }
    return bad;
  }

  async function buildWorkbook(buf, s) {
    const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf);
    const d = wb.getWorksheet('Data'), f = s.fields, N = s.key.length;
    if (s.students.length > MAXSISWA) throw new Error('Maksimal ' + MAXSISWA + ' siswa.');
    const set = (a, v) => { if (v !== '' && v != null) d.getCell(a).value = v; };
    set('D6', f.mapel); set('D7', f.kelas); set('D8', f.tes); set('D9', f.materi); set('D10', f.pengajar); set('H10', f.nbm);
    set('H5', f.semester); set('H6', f.tahun);
    if (f.tglTes) d.getCell('H7').value = new Date(f.tglTes + 'T00:00:00Z');
    if (f.tglPeriksa) d.getCell('H8').value = new Date(f.tglPeriksa + 'T00:00:00Z');
    d.getCell('D14').value = s.key; d.getCell('D14').numFmt = '@';
    d.getCell('F14').value = s.scoring.opsi; d.getCell('G14').value = s.scoring.benar;
    d.getCell('H14').value = s.scoring.salah; d.getCell('I14').value = s.scoring.skala;
    for (let r = R0; r <= RMAX; r++) { // bersihkan input lama (hanya B, C, D)
      for (const c of ['B', 'C', 'D']) d.getCell(c + r).value = null;
    }
    s.students.forEach((st, i) => {
      const r = R0 + i; d.getCell('B' + r).value = st.nama;
      if (st.jk) d.getCell('C' + r).value = st.jk;
      if (st.status === 'ok') { const c = d.getCell('D' + r); c.numFmt = '@'; c.value = String(st.ans || '').padEnd(N, ' ').slice(0, N); } // jangan di-trim
    });
    const rep = wb.getWorksheet('Report');
    if (rep) for (let i = 0; i < 39; i++) {
      const r = 12 + i, b = rep.getCell('B' + r), c = rep.getCell('C' + r);
      b.value = { formula: `IF(Data!B${R0 + i}="","", " "&Data!B${R0 + i})` };
      if (!(c.isMerged && c.master !== c)) c.value = { formula: `IF(Data!C${R0 + i}="","",Data!C${R0 + i})` };
    }
    wb.calcProperties = wb.calcProperties || {}; wb.calcProperties.fullCalcOnLoad = true;
    const out = await wb.xlsx.writeBuffer();
    return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  root.XLSXIO = { readTemplate, buildWorkbook, verifyReport, MAXSISWA };
})(globalThis);
