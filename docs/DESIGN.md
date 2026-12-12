# Sistem desain Pusat Komando

Disusun dengan panduan skill `frontend-design` (Anthropic) dan `ui-ux-pro-max` (gaya "Accessible & Ethical",
cocok untuk layanan pemerintah). Referensi visual: dasbor kota bernuansa sage dengan panel kaca.

## Arah
Ruang kendali sipil yang tenang: peta adalah panggung, panel kaca mengambang di atasnya, dan warna hanya
dipakai untuk status (SLA, status unit, tingkat siaga). Operator membaca layar ini berjam-jam, jadi
keterbacaan lebih penting daripada efek.

## Token
| Peran | Terang (bawaan) | Gelap |
|---|---|---|
| Latar peta | `#dfe6e3` sage | `#070b14` |
| Panel | putih 86% + blur | `#0b1324` 80% + blur |
| Teks utama / kedua / ketiga | `#1d2b29` / `#3c4d49` / `#4f605b` | slate-100 / 300 / 400 |
| Aksen aksi | teal `#2a7a70` | cyan `#22d3ee` |
| Bahaya (lewat SLA, siaga) | rose `#e11d48` | rose `#f43f5e` |
| Peringatan | amber `#b45309` | amber `#f59e0b` |
| Cincin fokus | teal `#1f6f66` | cyan `#22d3ee` |

## Tipografi
- Judul: **Source Serif 4** (judul panel, nomor tiket, merek). Memberi kesan dokumen resmi.
- Isi: **Public Sans**, huruf yang dirancang untuk antarmuka pemerintahan. Ukuran dasar 14px, tidak ada teks di bawah 12px.
- Angka memakai `tabular-nums` agar jam, ETA, dan hitungan tidak bergoyang.
- Label ditulis kalimat biasa (bukan HURUF KAPITAL berjarak), tanpa pemisah titik tengah.

## Aturan aksesibilitas
- Ikon memakai Material Symbols Rounded terisi (`src/komando/ikon.ts`), sama di peta, daftar, dan menu samping. Tidak memakai emoji atau glyph.
- Pin kejadian menampilkan keterangan melayang saat disorot kursor atau fokus papan ketik.
- Tombol ikon punya `aria-label`; tab rel memakai `aria-pressed`; sakelar memakai `role="switch"`.
- Fokus papan ketik terlihat (garis 3px), tinggi tombol minimal 36px.
- `prefers-reduced-motion` mematikan denyut, alarm berkedip, dan animasi panel.
- Status tidak hanya dibedakan warna: selalu ada teks ("Lewat SLA", "Siaga", "Menuju").
