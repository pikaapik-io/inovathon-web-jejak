# JEJAK Surabaya — prototipe web

Prototipe Surabaya Innovathon 2026 (BPBD-01). Satu laporan genangan berupa teks alamat menjadi satu kejadian dengan `event_id`, sel H3, dan linimasa penanganan lintas PD. Gerbang Mutu menilai dataset Satu Data. Spesifikasi: *Brief Pengembangan Web JEJAK Surabaya* (8 Des 2026).

## Menjalankan

```bash
npm install          # butuh internet: SheetJS diambil dari cdn.sheetjs.com (versi npm 0.18.5 punya celah keamanan)
npm run dev          # http://localhost:5173
npm test             # unit test fungsi inti (src/lib) + 11 uji kasus validasi
npm run build        # cek tipe + bundle produksi ke dist/
```

Deploy Vercel: impor repo, preset Vite. `vercel.json` sudah mengarahkan semua rute ke `index.html`.

**API key TomTom** (rute dengan lalu lintas langsung + lapisan macet): salin `.env.example` ke `.env` lalu isi `VITE_TOMTOM_KEY`. Di Vercel: *Settings → Environment Variables* → `VITE_TOMTOM_KEY`, lalu redeploy. Jangan commit `.env`. Key ikut terkirim ke browser (sifat aplikasi web), jadi batasi domainnya di dasbor TomTom. Tanpa key, aplikasi tetap jalan: waktu tempuh dari OSRM / perkiraan + pola macet per jam.

## Pusat Komando CC112 (`/`)

Hasil survei BPBD: keputusan "siapa berangkat, bawa apa, lewat mana" masih bergantung pada operator. Halaman ini memberi rekomendasi itu dalam satu layar.

- **Tema terang (bawaan) dan gelap** (tombol bulan/matahari di kanan atas). **Peta** MapLibre (WebGL): terang (peta jalan asli diredam), jalan warna penuh, satelit HD (Esri), gelap (TomTom night); gedung 3D (OpenFreeMap); lalu lintas langsung TomTom; 11 peta risiko BPBD sebagai overlay; rumah pompa, posko, patahan.
- **Tab Kejadian**: tiket aktif urut SLA. Klik → laci kanan: tiket, unit yang sudah jalan, **rekomendasi pengerahan** per kebutuhan (unit terdekat yang siap, ETA dengan macet, jarak, kapasitas, personel), sarpras yang dibawa (stok Darlog BPBD), pesan siap tempel untuk WA/HT berisi tautan rute.
- **Tab Unit**: 56 unit lintas PD (BPBD, DPKP, DSDABM, Dinkes, Dinsos, Dishub) dengan status siap / menuju / di lokasi / siaga / perawatan. Unit bergerak di sepanjang rute; tiba otomatis mencatat langkah TIBA di Buku Jejak.
- **Tab Prediksi**: prakiraan BMKG per kecamatan (cadangan Open-Meteo) × kerawanan genangan per kelurahan (riwayat musim hujan + indeks peta risiko banjir BPBD) → status SIAGA / WASPADA, alarm, dan tombol "siagakan unit" ke kelurahan rawan sebelum hujan. Tombol simulasi hujan lebat untuk demo.
- **Tab Pos Pantau**: optimasi letak posko / pos pantau (MCLP) dengan batas tempuh default 7 menit (standar respons CC112).

Logika ada di `src/komando/` (`rekomendasi.ts`, `rute.ts`, `cuaca.ts`, `data.ts`), dengan uji di `komando.test.ts`. Dasbor lama pindah ke `/ringkasan`.

Data baru (lihat label di layar): posko terpadu + personel, 83 rumah pompa, 3 segmen patahan, daftar peralatan BPBD, dan 11 peta risiko (diolah dari JPG resmi; overlay di `public/risiko/`, indeks per kelurahan di `src/data/risiko_kelurahan.json`) = **FAKTA**. Unit armada, lokasi pos Damkar/PKM/Dinsos, dan riwayat genangan per kelurahan = **DATA CONTOH**, ganti dengan data asli bila tersedia (format di `src/komando/data.ts`).

## Isi

| Rute | Halaman | Status |
| --- | --- | --- |
| `/` | Pusat Komando CC112: peta, dispatch, status unit, prediksi + peringatan BMKG, pos pantau | baru |
| `/ringkasan` | Dasbor lama: 4 kartu, peta sel H3, kejadian aktif urut SLA, linimasa, peringatan | P0 selesai |
| `/lapor` | Lapor Kejadian: penerjemah lokasi, pita keyakinan, kandidat, klik peta, laporan ganda, terbitkan `event_id` | P0 selesai |
| `/jejak`, `/jejak/:eventId` | Buku Jejak: linimasa, SLA, catat langkah, tanda "tidak urut", padanan ID | P0 selesai |
| `/pd/dpkp`, `/pd/dsdabm`, `/pd/dinsos` | Mode PD (HP 390 px): satu ketukan per langkah | P0 selesai |
| `/mutu` | Gerbang Mutu: unggah CSV/XLSX, skor 5 dimensi, karantina, temuan, konfirmasi/bantah + riwayat | P0 selesai, menunggu CSV asli |
| `/registri` | Registri Kunci: 4 tab, PD terpetakan x/5, simulasi webhook, tabel parameter | P0 selesai |
| `/analisis` | Peta Risiko dan Pos Pantau: analisis pos pantau dengan titik contoh | tambahan |
| `/validasi` | Bahan Bimtek: lembar satu halaman, asumsi + konfirmasi PIC, 5 pertanyaan, kebutuhan data, sistem tiap dinas, 11 uji kasus biasa/sulit | untuk validasi 11 Des |

Belum dikerjakan: rekap otomatis per kejadian dan bulanan (P1), Supabase Realtime (P1).

## Perbedaan dari brief (sudah dibahas, tercatat di parameter)

1. **`event_id` = nomor tertinggi hari itu + 1**, bukan jumlah + 1. Dengan "jumlah + 1", kejadian baru setelah seed 0039–0048 akan mendapat nomor 0006.
2. **Penerjemah lokasi** (`src/lib/geocode.ts`). Fuse.js cocok untuk kotak pencarian (dipakai di "cari tempat di gazetteer"), tetapi tidak cocok untuk kalimat laporan: "jaya" dianggap cocok sempurna dengan "kertajaya". Maka kecocokan dihitung per kata dengan jarak edit (ambang `FUSE_THRESHOLD`), lalu `keyakinan = (1 − fuseScore) × BOBOT_JENIS` tetap seperti brief. Aturan tambahan:
   - Kata umum (jalan, pasar, masjid, sd) berbobot kecil dan tidak cukup sendirian.
   - Kosakata kejadian (genangan, banjir, air, cm) tidak dipakai sebagai bukti, karena "genangan" mirip ejaan dengan "Menanggal".
   - Salah ketik hanya ditoleransi untuk kata ≥ 5 huruf dengan huruf awal sama.
   - Cocokan terpanjang menang: "dukuh pakis" → Kel. Dukuh Pakis, bukan Kel. Pakis.
   - Arah mata angin sesudah nama tempat ikut dihitung sebagai bagian nama ("Krembangan Utara").
   - **Aturan ambigu**: kandidat berjauhan (> 300 m) dengan keyakinan mirip dikali 0,8. Tanpa aturan ini, nama jalan yang cocok persis langsung bernilai 0,85 (TINGGI), sehingga contoh no. 3 (Ahmad Yani) tidak akan pernah SEDANG.
   - **Lokasi berlapis di Catat Laporan** (`geocodeBerlapis`, `src/lib/koordinat.ts`):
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
3. **Gerbang Mutu disamakan dengan proposal (Gambar 10: 73 = 71/89/95/91/20)**:
   - "57 dari 198 sel" ternyata grid bulan × jenis kejadian, jadi kelengkapan data panel dihitung dari grid itu.
   - Ketepatan waktu = porsi bulan berisi data valid × faktor kesegaran dari tabel brief.
   - Poin keterlacakan diubah menjadi 40/20/20/20.
   - Ditambah aturan MT-12 "taksonomi bergeser".
   - **Wajib dikalibrasi** dengan CSV asli dan skrip audit lama.
4. **Basemap**. Tile CARTO Positron kini hanya berisi tulisan "API KEY REQUIRED" (dicek 8 Des 2026). Diganti tile OSM standar + filter abu-abu. Untuk produksi, pakai server tile sendiri atau penyedia ber-API key.
5. **Mode PD menampilkan semua kejadian aktif** (Dinsos tidak punya aset). Yang menunggu tindakan PD itu dan yang terbaru ada di atas.
6. Versi: React 18 + react-leaflet 4.2 (react-leaflet 5 butuh React 19), Vite 7, TypeScript 5.9, Vitest 3, Tailwind 4. Recharts tidak dipakai karena batang skor cukup dengan CSS.

Parameter yang berasal dari brief, disesuaikan, atau tambahan ditandai di halaman Registri (tabel parameter, label ASUMSI).

## Data

Lihat `src/data/README.md`. Ringkasnya:

- Kode wilayah berlabel AKTUAL (Kepmendagri 2025).
- Gazetteer dan aset berlabel CONTOH, dari OpenStreetMap, dan **belum dicek visual**.
- Tidak ada koordinat yang dikarang. Asal-usulnya bisa diulang dengan `scripts/build_data_osm.py` dan `scripts/build_gazetteer_luas.py` (gazetteer seluruh kota + batas kelurahan).

## Catatan demo

- Tekan **Reset data demo** tepat sebelum tampil. Seed dihitung mundur dari jam reset: 0047 merah, 0045 kuning. 0045 menjadi merah ±6 menit setelah reset.
- **HP dan laptop belum sinkron** (localStorage, P0). Sebelum Supabase (P1), pakai tombol *Mode PD* di sidebar: jendela seukuran HP terbuka di laptop yang sama dan sinkron otomatis antar-tab.
- **Tanpa internet**: build produksi memasang service worker. Buka situs sekali saat online, lalu geser peta ke area demo (Kertajaya, Darmo, Ahmad Yani) agar tile tersimpan. Setelah itu aplikasi bisa dimuat ulang tanpa internet.
- Gerbang Mutu: tombol "Muat dataset BPBD 2026 (AKTUAL)" aktif setelah `src/data/bpbd_kejadian_2026.csv` ada. Sebelum itu tersedia "contoh sintetis (CONTOH)", yang sengaja dibuat berbeda angkanya.
