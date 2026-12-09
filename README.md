# Koreksi LJK (kamera HP → Excel)
1. Buat repo GitHub (publik), unggah semua file di folder ini. Hanya template **kosong** yang boleh masuk repo; data siswa tetap di browser.
2. Unduh sekali lalu commit ke `vendor/`: `opencv.js` (dari `https://cdn.jsdelivr.net/npm/@techstark/opencv-js@5.0.0-release.1/dist/opencv.js`) dan `exceljs.min.js` (`https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js`). Tanpa itu aplikasi memakai CDN.
3. Settings → Pages → Deploy from branch `main` / root. Buka URL-nya di HP (HTTPS wajib untuk kamera).
4. Persiapan: pakai template bawaan, isi kunci & nama siswa → Scan (arahkan hanya panel JAWABAN, terang merata, kamera tegak lurus di atas lembar) → Hasil → unduh Excel.

| Masalah | Solusi |
|---|---|
| Kamera diblokir | Izinkan kamera pada ikon gembok browser |
| Panel tidak ditemukan | Pastikan 4 sisi garis tepi panel masuk bingkai, kurangi bayangan |
| Kisi tidak terbaca | Dekatkan, hindari pantulan, nyalakan senter |
| Soal bersilang/ganda | Ditandai kuning; perbaiki manual di kolom jawaban |
| Excel menulis "Kurang" | Panjang jawaban ≠ kunci (spasi akhir jangan dihapus) |
| >41 siswa | Template hanya menampung 41 (Report mencetak 39) |
| Cache tidak berubah | Naikkan `CACHE` di `service-worker.js` |

Catatan: `ASPECT` di `ljk-answers.js` (0.40) adalah perkiraan dari foto; sesuaikan bila panel gagal terdeteksi.
