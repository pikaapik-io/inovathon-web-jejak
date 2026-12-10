# Data JEJAK

Semua data di folder ini dibaca saat build, tanpa server. Setiap record membawa `label_data`.

| Berkas | Isi | Label | Asal |
| --- | --- | --- | --- |
| `wilayah.json` | Kode provinsi, kota, 31 kecamatan, 153 kelurahan | AKTUAL | Kepmendagri No. 300.2.2-2138 Tahun 2025, disalin dari github.com/cahyadsn/wilayah |
| `gazetteer.json` | 153 kelurahan, 25 landmark, 45 segmen dari 24 jalan rawan genangan | CONTOH | OpenStreetMap, diambil 8 Des 2026, **belum dicek visual** (`terverifikasi: false`) |
| `gazetteer_luas.json` | Seluruh kota: 14.294 titik ruas jalan bernama (jalan > 1,2 km dipecah per ±1 km) dan 6.777 tempat (sekolah, tempat ibadah, kantor, pasar, RS, perumahan/kampung, dll.) di 153 kelurahan | CONTOH | OpenStreetMap, diambil 10 Des 2026, **belum dicek visual**. Dimuat belakangan (±474 KB gzip) hanya di Catat Laporan |
| `batas_wilayah.json` | Batas Kota Surabaya dan 153 kelurahan, disederhanakan ±25 m | CONTOH | Batas administratif OpenStreetMap. Dipakai untuk menentukan kelurahan dari titik dan menolak titik di luar kota |
| `assets.json` | 15 rumah pompa + pompa, 22 pos pantau, 4 truk DPKP, 3 unit BPBD | CONTOH | Rumah pompa dan pos pemadam dari OSM; jumlah pompa, status, pos pantau, unit BPBD = ilustrasi |
| `bpbd_kejadian_2026.csv` | **Belum ada.** Unduhan Satu Data asli, 141 baris, tanpa dibersihkan | AKTUAL | Taruh di sini; tombol "Muat dataset BPBD 2026 (AKTUAL)" dan uji kalibrasi aktif otomatis |

`gazetteer.json`, `assets.json`, dan `wilayah.json` dibuat oleh `scripts/build_data_osm.py` (lihat docstring di skrip untuk cara mengunduh masukannya).

`gazetteer_luas.json` dan `batas_wilayah.json` dibuat oleh `scripts/build_gazetteer_luas.py` dari tiga unduhan Overpass API (bbox `-7.36,112.58,-7.14,112.86`; query tertulis di docstring skrip). Nama yang sudah ada di `gazetteer.json` dilewati agar tidak ganda. Nama tanpa kata khas ("Jalan Masjid", "Gang Buntu") dibuang karena tidak bisa menunjuk satu tempat. Untuk produksi, ganti dengan gazetteer resmi Pemkot (nama jalan dan kampung dari DSDABM/Bappedalitbang, POI dari Satu Data) dengan format yang sama.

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

Seed demo (`seed.ts`) mencari lokasi lewat nama jalan di gazetteer, misalnya "Jalan Kenjeran" segmen 2. Bila nama itu tidak ada di file pengganti, seed memakai kelurahan cadangan, jadi demo tetap jalan.
