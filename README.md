# Website undangan Rizqi & Vina

Website statis (HTML, CSS, JavaScript). Tidak perlu server khusus. Semua halaman ada di satu file `index.html`, jadi musik tetap berputar saat tamu pindah halaman.

| Alamat | Halaman |
|---|---|
| `#/` | Amplop pembuka (ketuk segel) |
| `#/kartu` | Kartu undangan |
| `#/undangan` | Detail acara, galeri, cerita, lokasi |
| `#/hadiah` | Wedding gift |
| `#/rsvp` | Konfirmasi kehadiran dan ucapan |

## Coba di komputer

Jalankan perintah ini di folder `website`, lalu buka http://localhost:8090

```powershell
python -m http.server 8090
```

## Data yang wajib diganti sebelum dibagikan

1. **Nomor rekening**: sekarang masih contoh (`1234 5678 90` dan `1370 0123 4567`). Ganti di `invite/project/Gift.dc.html`.
2. **Alamat kirim kado**: sekarang masih `[Alamat lengkap pengiriman kado]`. Ganti di file yang sama.
3. **Musik**: sudah terpasang di `assets/music.mp3`. Untuk mengganti lagu, timpa file itu. Jika file tidak ada, tombol musik disembunyikan.

Setelah mengubah file mockup, jalankan build lagi (lihat di bawah).

## Simpan RSVP ke Google Sheets

1. Buat Google Sheet baru, misalnya "RSVP Rizqi & Vina".
2. Buka **Extensions > Apps Script**.
3. Hapus isi editor. Tempel isi file `apps-script.gs`. Klik **Save**.
4. Klik **Deploy > New deployment**. Pilih tipe **Web app**.
5. Atur **Execute as: Me** dan **Who has access: Anyone**. Klik **Deploy**, lalu izinkan akses.
6. Salin **Web app URL** (berakhiran `/exec`).
7. Buka `js/config.js`. Tempel URL itu ke `RSVP_URL`.

Setiap konfirmasi masuk sebagai 1 baris di tab `RSVP`.

**Merapikan tampilan Sheet:** di editor Apps Script, pilih fungsi `rapikanSheet` di menu di sebelah tombol **Debug**, lalu klik **Run**. Fungsi ini memberi warna undangan dan border pada tab `RSVP`, menambah kolom **No** yang bernomor otomatis, dan membuat tab `Ringkasan`. Data tamu tidak berubah. Kalau Sheet sudah pernah dirapikan, font, ukuran font, dan lebar kolom Anda tetap dipakai. Setiap baris baru otomatis mengikuti format baris di atasnya.

Jika `RSVP_URL` kosong, website berjalan dalam mode demo. Formulir tidak menyimpan data, dan ucapan contoh yang tampil.

> Penting: setiap kali kode `apps-script.gs` diubah, buat versi deployment baru (**Deploy > Manage deployments > Edit > New version**). Jika tidak, perubahan tidak aktif.

## Build ulang dari mockup

Desain asli ada di `invite/project/*.dc.html`. Skrip build mengubah mockup menjadi `index.html` dan `js/pages.js`:

```powershell
python tools/build.py
```

Jangan edit `index.html` atau `js/pages.js` langsung, karena build berikutnya menimpanya. Edit mockup, `tools/build.py`, atau `tools/index.template.html`.

## Isi folder

- `index.html`: hasil build (kerangka + 5 template halaman)
- `css/site.css`: tata letak luar (kolom HP di tengah layar desktop)
- `js/dc.js`: mesin render kecil untuk template
- `js/pages.js`: logika tiap halaman (hasil build)
- `js/app.js`: perpindahan halaman, skala layar, musik, dan RSVP
- `js/config.js`: pengaturan (URL Google Apps Script)
- `assets/img/`: gambar WebP (total sekitar 950 KB)
- `apps-script.gs`: kode untuk Google Sheets

## Hosting

Belum dipilih. Folder ini bisa diunggah apa adanya ke GitHub Pages, Netlify, Vercel, atau Cloudflare Pages.
