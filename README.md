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

## Isi

| Rute | Halaman | Status |
| --- | --- | --- |
| `/keputusan` | **Pusat Keputusan** (dashboard 2 BPBD): tiket SIPPHONE masuk → animasi pencarian bantuan (10 posko, rute jalan pada jam itu, personel, alat Darlog, damkar, faskes 24 jam, rumah pompa) → 2–3 opsi pengerahan (tercepat / jalan sepi / posko wilayah / gabungan) dengan skor terbuka → tiket dibuka ke semua OPD dengan satu `event_id`; penugasan berjalan dan riwayat kesesuaian saran | hasil kunjungan BPBD |
| `/siaga` | **Siaga Prabencana**: prakiraan BMKG langsung (31 kecamatan, 3 hari per 3 jam) atau skenario latihan × indeks risiko KRB → kelurahan Waspada/Siaga/Awas, muka air rumah pompa, usulan pra-posisi posko, kirim peringatan dini; lapisan patahan aktif + likuefaksi | hasil kunjungan BPBD |
| `/` | Dasbor Komando: 4 kartu, peta sel H3, kejadian aktif urut SLA, linimasa, peringatan | P0 selesai |
| `/lapor` | Lapor Kejadian: penerjemah lokasi, pita keyakinan, kandidat, klik peta, laporan ganda, terbitkan `event_id` | P0 selesai |
| `/jejak`, `/jejak/:eventId` | Buku Jejak: linimasa, SLA, catat langkah, tanda "tidak urut", padanan ID | P0 selesai |
| `/pd/dpkp`, `/pd/dsdabm`, `/pd/dinsos` | Mode PD (HP 390 px): satu ketukan per langkah | P0 selesai |
| `/mutu` | Gerbang Mutu: unggah CSV/XLSX, skor 5 dimensi, karantina, temuan, konfirmasi/bantah + riwayat; temuan mutu berkas BPBD (rumah pompa, peralatan, KRB) | P0 selesai, menunggu CSV asli |
| `/registri` | Registri Kunci: 5 tab (termasuk kode aset BPBD PT-xx, RP-xxxx, ALT-xxx), PD terpetakan x/5, simulasi webhook, tabel parameter | P0 selesai |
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
- Berkas BPBD (posko terpadu, rumah pompa 2025, peralatan Darlog, patahan aktif, peta risiko KRB) diolah ke `src/data/bpbd/` dengan `scripts/build_data_bpbd.py` dan `scripts/build_risiko_krb.py`; jaringan jalan untuk rute dengan `scripts/build_jaringan_jalan.py`.
- Prakiraan cuaca diambil langsung dari API publik BMKG di peramban (tanpa server); sumber selalu ditulis "BMKG".

## Catatan demo

- Tekan **Reset data demo** tepat sebelum tampil. Seed dihitung mundur dari jam reset: 0047 merah, 0045 kuning. 0045 menjadi merah ±6 menit setelah reset.
- **HP dan laptop belum sinkron** (localStorage, P0). Sebelum Supabase (P1), pakai tombol *Mode PD* di sidebar: jendela seukuran HP terbuka di laptop yang sama dan sinkron otomatis antar-tab.
- **Tanpa internet**: build produksi memasang service worker. Buka situs sekali saat online, lalu geser peta ke area demo (Kertajaya, Darmo, Ahmad Yani) agar tile tersimpan. Setelah itu aplikasi bisa dimuat ulang tanpa internet.
- Pusat Keputusan: menu Operator Pusdalops. Empat tiket contoh muncul saat pertama dibuka; centang "Simulasi panggilan masuk" agar tiket baru datang tiap 25–60 detik. Animasi pencarian bisa dimatikan (centang Animasi) untuk kerja nyata.
- Siaga Prabencana: bila BMKG sedang cerah, pilih skenario "Hujan lebat" lalu "Lihat puncak" untuk peragaan. Label berubah menjadi DATA CONTOH saat skenario dipakai.
- Gerbang Mutu: tombol "Muat dataset BPBD 2026 (AKTUAL)" aktif setelah `src/data/bpbd_kejadian_2026.csv` ada. Sebelum itu tersedia "contoh sintetis (CONTOH)", yang sengaja dibuat berbeda angkanya.
