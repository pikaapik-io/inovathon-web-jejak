# Data JEJAK

Semua data di folder ini dibaca saat build, tanpa server. Label AKTUAL tampil di layar sebagai "Data resmi", ASUMSI "Perkiraan", CONTOH "Contoh".

| Berkas | Isi | Label | Asal |
| --- | --- | --- | --- |
| `wilayah.json` | Kode provinsi, kota, 31 kecamatan, 153 kelurahan | AKTUAL | Kepmendagri No. 300.2.2-2138 Tahun 2025, disalin dari github.com/cahyadsn/wilayah |
| `gazetteer.json` | 153 kelurahan, 25 landmark, 45 segmen dari 24 jalan rawan genangan | CONTOH | OpenStreetMap, diambil 8 Des 2026, **belum dicek visual** (`terverifikasi: false`) |
| `gazetteer_luas.json` | Seluruh kota: 14.294 titik ruas jalan bernama (jalan > 1,2 km dipecah per ±1 km) dan 6.777 tempat (sekolah, tempat ibadah, kantor, pasar, RS, perumahan/kampung, dll.) di 153 kelurahan | CONTOH | OpenStreetMap, diambil 10 Des 2026, **belum dicek visual**. Dimuat belakangan (±474 KB gzip) hanya saat operator mencari lokasi |
| `batas_wilayah.json` | Batas Kota Surabaya dan 153 kelurahan, disederhanakan ±25 m | CONTOH | Batas administratif OpenStreetMap. Dipakai untuk menentukan kelurahan dari titik dan menolak titik di luar kota |
| `assets.json` | 15 rumah pompa + pompa, 22 pos pantau, 4 truk DPKP, 3 unit BPBD | CONTOH | Rumah pompa dan pos pemadam dari OSM; jumlah pompa, status, pos pantau, unit BPBD = ilustrasi |
| `jaringan_jalan.json` | Graf jalan kota: 38.157 simpul, 48.737 ruas (kelas, nama, satu arah, geometri), komponen terhubung terbesar | CONTOH | OpenStreetMap (Overpass), `scripts/build_jaringan_jalan.py`. Dimuat belakangan (±604 KB gzip) di Layar 112 |
| `bpbd/posko.json` | 10 Posko Terpadu Kedaruratan: titik, personel, wilayah tanggung jawab (seluruh/sebagian/kolaborasi) per kode kelurahan | AKTUAL | Shapefile "Lokasi Posko Terpadu Kedaruratan Kota Surabaya" (BPBD) |
| `bpbd/rumah_pompa.json` | 83 rumah pompa berkoordinat, kode `RP-xxxx` | AKTUAL | "Data Rumah Pompa Tahun 2025" (996 baris, 913 kosong; lihat `mutu_sumber.json`) |
| `bpbd/peralatan.json` | 132 jenis alat, kode `ALT-xxx`, jumlah baik/rusak | AKTUAL | "Peralatan Darlog.xlsx". Pembagian ke posko di `src/lib/sarana.ts` = CONTOH sampai BPBD mengisi `PEMBAGIAN_NYATA` |
| `bpbd/patahan.json` | 3 segmen patahan aktif (UTM 49S → WGS84) | AKTUAL | Shapefile "PATAHAN AKTIF SURABAYA" |
| `bpbd/risiko_kelurahan.json` | Indeks 11 bahaya × 153 kelurahan (rata-rata, cakupan, porsi tinggi) | AKTUAL (turunan) | Diturunkan dari warna piksel peta JPG "Peta Risiko Bencana" BPBD, `scripts/build_risiko_krb.py` (georeferensi dari garis grid, sisa ≤ 0,2 px) |
| `bpbd/faskes.json`, `bpbd/damkar.json` | 113 faskes (RS/RSUD/puskesmas, tanda buka 24 jam), 13 pos pemadam | CONTOH | OpenStreetMap; 23 puskesmas 24 jam dicocokkan dengan paparan Command Center 112 |
| `bpbd/mutu_sumber.json` | Temuan mutu berkas BPBD (kelengkapan, konsistensi, keunikan, akurasi, keterlacakan) | AKTUAL | Dihitung `scripts/build_data_bpbd.py`; tampil di `/mutu` |
| `bpbd_kejadian_2026.csv` | Rekap jumlah kejadian per bulan dan jenis, Jan–Okt 2026 (November masih nol) | AKTUAL | Satu Data Surabaya (BPBD), berkas asli tanpa data pribadi. Dipakai untuk tren bulanan di `/analitik` |
| `analitik_dasar.json` | Waktu tiba dari 10 posko dan 153 calon letak ke tiap kelurahan, kepadatan kegiatan, porsi ruas rawan | ASUMSI (turunan) | Dihitung `scripts/build_analitik_dasar.ts` dari jaringan jalan OSM dan paparan CC112 |

`gazetteer.json`, `assets.json`, dan `wilayah.json` dibuat oleh `scripts/build_data_osm.py` (lihat docstring di skrip untuk cara mengunduh masukannya).

`gazetteer_luas.json` dan `batas_wilayah.json` dibuat oleh `scripts/build_gazetteer_luas.py` dari tiga unduhan Overpass API (bbox `-7.36,112.58,-7.14,112.86`; query tertulis di docstring skrip). Nama yang sudah ada di `gazetteer.json` dilewati agar tidak ganda. Nama tanpa kata khas ("Jalan Masjid", "Gang Buntu") dibuang karena tidak bisa menunjuk satu tempat. Untuk produksi, ganti dengan gazetteer resmi Pemkot (nama jalan dan kampung dari DSDABM/Bappedalitbang, POI dari Satu Data) dengan format yang sama.

Statistik Command Center 112 (standar respons 7 menit, kecelakaan per jam, 10 ruas rawan) disalin ke konstanta `CC112` di `src/data/bpbd.ts` dari paparan "Command Center 2026 (Inovasi)". Kecelakaan per jam dipakai sebagai pendekatan kepadatan lalu lintas; kecepatan per kelas jalan dan bobot skor = ASUMSI (`PARAMS_RUTE`, `PARAMS_KEPUTUSAN`, `PARAMS_SIAGA`).

## Mengganti dengan file tim

File pengganti cukup memakai format yang sama. Field bertanda * wajib ada.

**`gazetteer.json`**: array `EntriGazetteer`

```jsonc
{
  "id": "GZ-LMK-001",            // * unik
  "nama": "SD Negeri Kertajaya",  // * nama baku
  "segmen": "2/5 Gayungan",       //   hanya untuk jalan panjang yang dipecah per segmen
  "alias": ["sdn kertajaya"],     // * boleh kosong; tulis sebutan warga (huruf kecil)
  "jenis": "LANDMARK",            // * LANDMARK | JALAN | KELURAHAN
  "kelurahan_code": "35.78.08.1004", // * kode Kemendagri (lihat wilayah.json)
  "kelurahan_nama": "Kertajaya",  // *
  "kecamatan_nama": "Gubeng",     // *
  "lat": -7.28344, "lng": 112.75988, // * WGS84, wajib di dalam BBOX Surabaya
  "label_data": "CONTOH",         // * AKTUAL bila dari sumber resmi
  "terverifikasi": true,          //   isi true setelah dicek di peta
  "sumber": "OSM, dicek Himawan 9 Des"
}
```

Entri `JALAN` memakai satu titik wakil per segmen. Jalan lebih dari ±1 km sebaiknya dipecah agar penerjemah lokasi memberi pita SEDANG dan menampilkan pilihan segmen.

**`assets.json`**: array `Aset`. `h3_cell` boleh dikosongkan karena dihitung otomatis saat dimuat.

```jsonc
{ "asset_id": "AST-RP012", "jenis": "RUMAH_POMPA", "nama": "Rumah Pompa ...", "pd_pemilik": "DSDABM",
  "lat": -7.29, "lng": 112.74, "status": "SIAP", "label_data": "CONTOH" }
{ "asset_id": "AST-RP012-P03", "jenis": "POMPA", "induk_id": "AST-RP012", ... }
```
