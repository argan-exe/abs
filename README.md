# Scan LJK → Google Sheet

Aplikasi statis untuk membaca lembar jawaban pilihan ganda berbentuk bubble, memeriksa hasilnya, lalu menyimpan ke Google Sheet. Tidak memerlukan Node.js, bundler, atau server sendiri. OpenCV.js dimuat dari CDN.

## Isi folder

- `index.html` — tampilan, panel pengaturan, unggah, dan daftar hasil.
- `app.js` — antrean file, review, dan penyimpanan.
- `ljk-core.js` — mesin pembacaan bubble (UMD: browser `LJK` dan Node.js).
- `apps-script/Code.gs` — endpoint penerima Google Apps Script.

## 1. Siapkan Google Sheet dan Apps Script

1. Buat Google Spreadsheet baru.
2. Buka **Extensions → Apps Script**.
3. Hapus kode awal, lalu salin seluruh isi `apps-script/Code.gs` ke editor Apps Script.
4. Buka **Project Settings** (ikon roda gigi) → **Script Properties** → **Add script property**.
5. Isi:
   - Property: `TOKEN`
   - Value: buat token rahasia sendiri, misalnya rangkaian huruf dan angka yang sulit ditebak.
6. Simpan proyek Apps Script.
7. Klik **Deploy → New deployment**.
8. Pilih jenis **Web app**.
9. Atur **Execute as: Me** dan **Who has access: Anyone**.
10. Klik **Deploy**, berikan otorisasi bila diminta, lalu salin URL Web App yang berakhiran `/exec`.
11. Buka aplikasi, klik **Pengaturan**, masukkan URL `/exec` dan token yang sama, lalu klik **Tes koneksi**. Pesan `Koneksi OK.` menandakan endpoint dapat dijangkau.

> Jika kode Apps Script diubah, lakukan **Deploy → Manage deployments → Edit → New version → Deploy**. Deployment yang sama mempertahankan URL `/exec` yang sudah dipakai aplikasi.

## 2. Publikasikan di GitHub Pages

1. Buat repository baru di GitHub.
2. Unggah `index.html`, `app.js`, `ljk-core.js`, dan folder `apps-script` (README boleh ikut diunggah).
3. Buka **Settings → Pages**.
4. Pada **Build and deployment**, pilih **Deploy from a branch**.
5. Pilih branch `main` dan folder `/ (root)`, lalu klik **Save**.
6. Tunggu proses selesai dan buka URL GitHub Pages yang ditampilkan.
7. Isi URL Apps Script dan token di panel **Pengaturan** pada aplikasi.

Tidak ada build step. Pastikan nama file dan lokasi relatifnya tidak diubah.

## 3. Cara menggunakan

1. Siapkan hasil scan/foto LJK dalam JPG atau PNG.
2. Foto harus menampilkan seluruh halaman, tegak/rata, tidak terpotong, dan tidak terlalu perspektif. Target pemindaian yang disarankan adalah 200 dpi.
3. Seret beberapa file ke area unggah atau klik **Pilih file**.
4. Tunggu antrean selesai. Setiap kartu menampilkan pratinjau dan penanda: hijau untuk jawaban, biru untuk huruf nama, ungu untuk kelas.
5. Periksa dan koreksi Nama, Kelas, serta Jawaban. Chip amber menunjukkan nomor yang terdeteksi memiliki tanda ganda.
6. Klik **Simpan ke Sheet** pada kartu, atau **Simpan semua yang sudah dicek** untuk menyimpan kartu siap satu per satu.

## 4. Catatan format LJK

Mesin pembaca ini mengikuti kisi yang dispesifikasikan: area jawaban 5 blok × 5 kolom, 10 soal per blok, kisi nama 20 × 26, serta tiga kelompok pilihan kelas. Posisi dan ukuran bubble harus konsisten dengan template tersebut. Jika template LJK berbeda, koordinat/parameter pembacaan di `ljk-core.js` perlu disesuaikan dan diuji menggunakan sampel scan yang representatif.

## Troubleshooting

| Masalah | Penyebab umum | Solusi |
|---|---|---|
| OpenCV belum siap | CDN terblokir atau koneksi lambat | Periksa internet, izinkan `cdn.jsdelivr.net`, lalu muat ulang |
| Kisi jawaban tidak ditemukan | LJK terpotong, miring, terlalu kecil, atau template berbeda | Pindai rata, seluruh halaman terlihat, dan 200 dpi |
| Nama tidak terbaca | Area nama tidak sesuai kisi yang diharapkan | Pastikan template dan posisi foto sesuai format |
| Pilihan kelas tidak terbaca | Tiga kelompok kelas tidak terdeteksi | Pastikan area kanan atas tidak terpotong atau tertutup |
| Tes koneksi gagal | URL bukan `/exec`, token salah, atau deployment belum publik | Periksa URL, Script Property `TOKEN`, dan akses deployment |
| Respons bukan JSON | URL salah atau Google mengembalikan halaman login/error | Deploy sebagai Web app dengan akses Anyone dan gunakan URL `/exec` |
| Data tidak masuk ke tab Hasil | Spreadsheet tidak menjadi container Apps Script | Buka Apps Script dari spreadsheet yang dituju, lalu deploy ulang |
| Jawaban berubah menjadi angka/tanggal | Format kolom tidak plain text | Kode mengatur kolom D menjadi format teks; periksa format sheet bila pernah diubah manual |

## Privasi dan keamanan

Token disimpan di `localStorage` browser dan dikirim ke endpoint Apps Script saat permintaan. Jangan bagikan token atau gunakan komputer publik tanpa membersihkan data browser. Deployment dengan akses `Anyone` memang dapat dijangkau publik; token menjadi pemeriksaan akses sederhana, bukan sistem autentikasi tingkat tinggi.
