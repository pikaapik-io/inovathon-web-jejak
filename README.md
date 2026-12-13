# JEJAK CC112 Surabaya, prototipe web

Prototipe Surabaya Innovathon 2026 (BPBD-01). Operator Command Center 112 menerima telepon, sistem menemukan titik lokasi, menilai tingkat bahaya, dan menyarankan bantuan. Satu kejadian lalu dikirim ke beberapa OPD sekaligus dengan satu `event_id`.

Tiga akar masalah yang dijawab:

| Akar masalah | Di aplikasi |
| --- | --- |
| Tiap dinas punya nomor tiket sendiri | Satu `event_id` memadankan nomor CC112, BPBD, Damkar, PSC 119, DSDABM, Dinsos (`/kunci`) |
| Data berhenti jadi laporan | Saran pengerahan, prediksi 24 jam (BMKG × peta risiko), kesiapan patahan (`/`), titik rawan dan usulan letak posko (`/analitik`) |
| Mutu data rendah | Setiap tiket dinilai otomatis pada 5 dimensi; pemeriksa CSV di browser (`/mutu`) |

## Menjalankan

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # unit test fungsi inti (src/lib)
npm run build        # cek tipe + bundle produksi ke dist/
```

Deploy Vercel: impor repo, preset Vite. `vercel.json` sudah mengarahkan semua rute ke `index.html`.

## Halaman

| Rute | Isi |
| --- | --- |
| `/` | **Layar 112** (layar ≥ 1024 px): peta 3D, daftar kejadian, telepon simulasi, alur terima telepon → lokasi → pertanyaan → bantuan → kirim, tab Prediksi, Kinerja, Pos & sarana. Jalur unit mengalir ke lokasi dengan status menuju / tiba / selesai; klik kartu unit untuk melihat satu pos saja; kejadian selesai bisa dihapus dari peta |
| `/petugas` | **HP petugas**: pilih unit (10 posko BPBD, Damkar, Dinkes, DSDABM, Dinsos), terima tiket, lalu satu tombol per langkah |
| `/mutu` | **Mutu Data**: nilai tiket hari ini, pemeriksa CSV, temuan di berkas BPBD |
| `/kunci` | **Kunci Bersama**: cari kejadian dari nomor dinas mana pun, daftar kode posko, rumah pompa, peralatan, kelurahan |
| `/analitik` | **Analitik**: titik rawan per kelurahan, tren bulanan, dan usulan memindah atau menambah posko dengan dampak sebelum dan sesudah |

## Yang perlu diketahui

- **Armada tidak dilacak GPS.** Tidak ada kendaraan bergerak di peta. Status hanya berubah dari tombol di HP petugas atau laporan HT yang dicatat operator.
- **Label asal data** ada di samping setiap angka: "Data resmi" (FAKTA), "Perkiraan" (ASUMSI), "Contoh" (CONTOH). Bobot dan ambang ada di konstanta `PARAMS_*` dan perlu disepakati dengan BPBD serta Diskominfo.
- **Gempa tidak diramal.** Bagian patahan hanya menunjukkan kelurahan dan sarana dalam 2 km yang perlu disiapkan.
- **Pola panggilan per jam** memakai pola kecelakaan per jam sebagai pendekatan, karena data per jam belum tersedia.
- **Pemeriksa CSV** berjalan di browser. Isi berkas tidak dikirim, tidak disimpan, dan tidak ditampilkan; hanya nomor baris dan alasannya. Jangan memasukkan berkas berisi nama asli atau NIK ke repo ini.

## Titik rawan dan usulan letak posko

Kode: `src/lib/analitikPos.ts`, data dasar dari `scripts/build_analitik_dasar.ts` (`npx vite-node scripts/build_analitik_dasar.ts`).

- **Jumlah kejadian resmi, pembagian ke kelurahan perkiraan.** Log terbuka tidak memuat kelurahan. Jumlah per jenis dan per wilayah kota diambil dari paparan CC112, lalu dibagi menurut kepadatan kegiatan (OpenStreetMap), ruas rawan kecelakaan, dan peta risiko. Total per wilayah tetap sama dengan angka resmi.
- **Log sendiri**: CSV dengan `lat`,`lng` atau `kode_kelurahan` menggantikan perkiraan itu. Hanya kolom lokasi yang dibaca, di browser, tidak disimpan.
- **Waktu tiba** dihitung dengan mesin rute yang sama dengan Layar 112, pukul 07.00, ke delapan alamat per kelurahan, termasuk 3 menit persiapan.
- **Usulan** dicari langkah demi langkah: semua kelurahan dicoba untuk tiap posko, dipilih yang paling mengurangi rata-rata waktu tiba. Perbaikan di bawah 0,05 menit tidak diusulkan.
- **Belum dihitung**: lahan, biaya, posko yang sedang sibuk, dan pembagian wilayah tanggung jawab.

## Penerjemah lokasi

Kode: `src/lib/geocode.ts`, `src/lib/koordinat.ts`.

Kecocokan dihitung per kata dengan jarak edit (ambang `FUSE_THRESHOLD`), lalu `keyakinan = (1 − fuseScore) × BOBOT_JENIS`. Aturan tambahan:

- Kata umum (jalan, pasar, masjid, sd) berbobot kecil dan tidak cukup sendirian.
- Kosakata kejadian (genangan, banjir, air, cm) tidak dipakai sebagai bukti, karena "genangan" mirip ejaan dengan "Menanggal".
- Salah ketik hanya ditoleransi untuk kata ≥ 5 huruf dengan huruf awal sama.
- Cocokan terpanjang menang: "dukuh pakis" → Kel. Dukuh Pakis, bukan Kel. Pakis.
- Arah mata angin sesudah nama tempat ikut dihitung sebagai bagian nama ("Krembangan Utara").
- **Aturan ambigu**: kandidat berjauhan (> 300 m) dengan keyakinan mirip dikali 0,8. Tanpa aturan ini, nama jalan yang cocok persis langsung bernilai 0,85 (TINGGI), sehingga contoh no. 3 (Ahmad Yani) tidak akan pernah SEDANG.
- **Lokasi berlapis di langkah Lokasi** (`geocodeBerlapis`, `src/lib/koordinat.ts`):
  1. Koordinat dari pelapor (share-lokasi WhatsApp, tautan Google Maps/OSM, angka desimal, derajat-menit-detik, plus code) dipakai langsung, keyakinan 1,0.
  2. Gazetteer kurasi seperti di atas.
  3. Bila belum TINGGI, cari juga di gazetteer seluruh kota (±21 ribu jalan dan tempat dari OSM). Hasil lapis ini tidak pernah diterima otomatis; operator memilih kandidat.
  4. Klik peta atau kotak cari di peta, kapan saja.
  - Kelurahan untuk titik bebas diambil dari poligon batas kelurahan; titik di luar batas kota ditolak.
- Aturan tambahan untuk daftar seluruh kota:
  - Angka/angka romawi/huruf tunggal ("Gang II", "XXV") hanya dihitung bila berdekatan dengan nama jalannya, sehingga "rt 2" tidak menunjuk "Gang II".
  - Kata umum di laporan ("jalan") tidak boleh cocok lewat salah ketik dengan nama khas ("Jagalan").
  - Ejaan lama disamakan ("Kendjeran" = "Kenjeran").
  - Kata nama yang ditemukan tidak berurutan dikali `FAKTOR_TIDAK_URUT`.
  - Nama yang juga nama kecamatan ("Tandes") hanya mengurangi sedikit (`PENALTI_KECAMATAN_SAMA`).

## Data

Lihat `src/data/README.md`. Peta dasar dari OpenFreeMap (data OpenStreetMap), prakiraan cuaca langsung dari API publik BMKG; keduanya diambil browser tanpa server.

## Catatan demo

- Lima kejadian contoh muncul saat pertama dibuka, termasuk satu kebakaran yang ditangani beberapa OPD. Contoh yang sudah lewat 90 menit diganti baru saat halaman dibuka lagi.
- **HP dan laptop belum sinkron.** Data disimpan di `localStorage`, jadi buka HP petugas di tab atau jendela lain pada browser yang sama.
- **Tanpa internet**: build produksi memasang service worker. Buka Layar 112 sekali saat online dan geser peta ke area demo, setelah itu aplikasi bisa dimuat ulang tanpa internet. Prakiraan BMKG tetap butuh internet; pakai skenario latihan di tab Prediksi.
