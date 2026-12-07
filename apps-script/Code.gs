/**
 * Penerima data hasil pemindaian LJK.
 * Simpan TOKEN melalui Project Settings > Script properties.
 */
function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    const props = PropertiesService.getScriptProperties();
    const expectedToken = props.getProperty("TOKEN");
    if (!expectedToken) throw new Error('Script Property "TOKEN" belum diatur.');
    if (body.token !== expectedToken) throw new Error("Token salah.");

    if (body.action === "ping") {
      return jsonOutput({ ok: true, message: "Koneksi OK." });
    }
    if (body.action !== "save") throw new Error("Action tidak dikenal.");

    const nama = String(body.nama || "").trim().toUpperCase();
    const kelas = String(body.kelas || "").trim().toUpperCase();
    const jawaban = String(body.jawaban || "").toUpperCase().replace(/[^A-E ]/g, "").slice(0, 40).padEnd(40, " ");
    const sumber = String(body.sumber || "").slice(0, 250);
    if (!nama) throw new Error("Nama siswa wajib diisi.");
    if (!kelas) throw new Error("Kelas wajib diisi.");

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss) throw new Error("Spreadsheet aktif tidak ditemukan.");
    let sheet = ss.getSheetByName("Hasil");
    if (!sheet) {
      sheet = ss.insertSheet("Hasil");
      sheet.getRange(1, 1, 1, 5).setValues([["Waktu", "Nama", "Kelas", "Jawaban", "Sumber"]]);
      sheet.setFrozenRows(1);
    } else if (sheet.getLastRow() === 0) {
      sheet.getRange(1, 1, 1, 5).setValues([["Waktu", "Nama", "Kelas", "Jawaban", "Sumber"]]);
      sheet.setFrozenRows(1);
    }

    const lastRow = sheet.getLastRow();
    let targetRow = -1;
    if (lastRow >= 2) {
      const existing = sheet.getRange(2, 2, lastRow - 1, 2).getDisplayValues();
      for (let i = 0; i < existing.length; i++) {
        if (String(existing[i][0]).trim().toUpperCase() === nama &&
            String(existing[i][1]).trim().toUpperCase() === kelas) {
          targetRow = i + 2;
          break;
        }
      }
    }
    if (targetRow < 0) targetRow = Math.max(2, lastRow + 1);

    sheet.getRange(targetRow, 4).setNumberFormat("@");
    sheet.getRange(targetRow, 1, 1, 5).setValues([[new Date(), nama, kelas, jawaban, sumber]]);
    return jsonOutput({ ok: true, message: "Data tersimpan.", row: targetRow });
  } catch (err) {
    return jsonOutput({ ok: false, error: err && err.message ? err.message : String(err) });
  }
}

function jsonOutput(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
