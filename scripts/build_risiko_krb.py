#!/usr/bin/env python3
"""
Indeks risiko per kelurahan dari Peta Risiko Bencana Kota Surabaya (JPG, BPBD/BNPB, dibuat Juli 2026).

Peta JPG tidak membawa koordinat, jadi:
  1. Garis grid geografis (cyan, tiap 5 menit) dideteksi otomatis, lalu dicocokkan ke bujur/lintang
     (112°35', 112°40', ... dan -7°15', -7°20', ...) dengan transformasi affine kuadrat terkecil.
  2. Warna tiap piksel diubah ke indeks 0..1 mengikuti legenda (hijau = rendah, kuning = sedang, merah = tinggi).
     Abu-abu (jalan, tidak ada potensi), biru (air), merah muda (arsir permukiman), teks: diabaikan.
  3. Untuk tiap kelurahan (batas_wilayah.json) dihitung rata-rata indeks piksel berwarna dan cakupannya
     (bagian luas kelurahan yang punya potensi bahaya).

Hasil = turunan otomatis dari peta resmi; perlu dicocokkan dengan tabel KRB bila BPBD punya versi angka/shapefile.

  python scripts/build_risiko_krb.py "<folder JPG>" src/data [cek.jpg]
"""
import glob
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

Image.MAX_IMAGE_PIXELS = None
SKALA = 2  # proses di resolusi setengah

BAHAYA = {
    "BANJIR": "Banjir",
    "CUACA EKSTREAM": "Cuaca ekstrem",
    "GEMPABUMI": "Gempa bumi",
    "LIKUEFAKSI": "Likuefaksi",
    "TSUNAMI": "Tsunami",
    "GELOMBANG EKSTRIM & ABRASI": "Gelombang ekstrem & abrasi",
    "KEKERINGAN": "Kekeringan",
    "KARHUTLA": "Kebakaran hutan & lahan",
    "KEGAGALAN TEKNOLOGI": "Kegagalan teknologi",
    "PENYAKIT BERPOTENSI KLB": "Penyakit berpotensi KLB",
    "MULTIBAHAYA": "Multibahaya",
}
KODE = {
    "BANJIR": "BANJIR", "CUACA EKSTREAM": "CUACA_EKSTREM", "GEMPABUMI": "GEMPA", "LIKUEFAKSI": "LIKUEFAKSI",
    "TSUNAMI": "TSUNAMI", "GELOMBANG EKSTRIM & ABRASI": "GELOMBANG", "KEKERINGAN": "KEKERINGAN", "KARHUTLA": "KARHUTLA",
    "KEGAGALAN TEKNOLOGI": "GAGAL_TEKNOLOGI", "PENYAKIT BERPOTENSI KLB": "KLB", "MULTIBAHAYA": "MULTIBAHAYA",
}


def puncak(profil, ambang, jarak_min=200):
    idx = np.where(profil > ambang)[0]
    hasil = []
    for i in idx:
        if hasil and i - hasil[-1][-1] <= 3:
            hasil[-1].append(i)
        else:
            hasil.append([i])
    pos = [float(np.average(g, weights=profil[g])) for g in hasil]
    akhir = []
    for p in pos:
        if not akhir or p - akhir[-1] > jarak_min:
            akhir.append(p)
    return akhir


def georef(rgb):
    """Kembalikan fungsi (lat, lng) -> (x, y) piksel penuh."""
    R, G, B = (rgb[..., i].astype(int) for i in range(3))
    cyan = (R < 170) & (G - R > 35) & (B - R > 30) & (np.abs(G - B) < 50)
    H, W = cyan.shape
    # bingkai peta kira-kira x 2%..98%, y 3%..80% (legenda di bawah)
    y0, y1 = int(H * 0.04), int(H * 0.78)
    x0, x1 = int(W * 0.03), int(W * 0.97)
    titik = []  # (lng, lat, x, y)
    # garis vertikal: ukur di beberapa pita horizontal untuk menangkap kemiringan
    pita_y = [(int(y0 + (y1 - y0) * f), int(y0 + (y1 - y0) * (f + 0.12))) for f in (0.0, 0.3, 0.6, 0.86)]
    pita_x = [(int(x0 + (x1 - x0) * f), int(x0 + (x1 - x0) * (f + 0.1))) for f in (0.0, 0.3, 0.6, 0.88)]
    vert = []  # per pita: daftar x
    for a, b in pita_y:
        prof = cyan[a:b, x0:x1].sum(axis=0)
        vert.append(((a + b) / 2, [x0 + p for p in puncak(prof, (b - a) * 0.25)]))
    hor = []
    for a, b in pita_x:
        prof = cyan[y0:y1, a:b].sum(axis=1)
        hor.append(((a + b) / 2, [y0 + p for p in puncak(prof, (b - a) * 0.25)]))
    # beri label: garis vertikal pertama di kiri ~ 112°35' (x ~ 7% lebar), jarak ~ 26% lebar per 5'
    def label_v(x):
        k = round((x - W * 0.0739) / (W * 0.2626))
        return 112 + 35 / 60 + k * 5 / 60
    def label_h(y):
        k = round((y - H * 0.3314) / (H * 0.3701))
        return -7.25 - k * 5 / 60
    for ytengah, xs in vert:
        for x in xs:
            titik.append(("v", label_v(x), x, ytengah))
    for xtengah, ys in hor:
        for y in ys:
            titik.append(("h", label_h(y), xtengah, y))
    # cocokkan: x = a0 + a1*lng + a2*lat ; y = b0 + b1*lng + b2*lat
    # garis vertikal memberi (lng diketahui, x, y) — lat belum; selesaikan bersama: iterasi 2 langkah
    vs = [(t[1], t[2], t[3]) for t in titik if t[0] == "v"]
    hs = [(t[1], t[2], t[3]) for t in titik if t[0] == "h"]
    # model linier terpisah dulu: x ~ lng (dengan koreksi y), y ~ lat (dengan koreksi x)
    A = np.array([[1, l, yy] for l, xx, yy in vs]); bx = np.array([xx for l, xx, yy in vs])
    cx = np.linalg.lstsq(A, bx, rcond=None)[0]  # x = c0 + c1*lng + c2*y
    A2 = np.array([[1, l, xx] for l, xx, yy in hs]); by = np.array([yy for l, xx, yy in hs])
    cy = np.linalg.lstsq(A2, by, rcond=None)[0]  # y = d0 + d1*lat + d2*x
    sisa_x = np.abs(A @ cx - bx).max()
    sisa_y = np.abs(A2 @ cy - by).max()
    print(f"  grid: {len(vs)} titik vertikal, {len(hs)} horizontal, sisa maks {sisa_x:.1f}px / {sisa_y:.1f}px")

    def ke_piksel(lat, lng):
        # selesaikan x = c0 + c1*lng + c2*y ; y = d0 + d1*lat + d2*x
        c0, c1, c2 = cx
        d0, d1, d2 = cy
        x = (c0 + c1 * lng + c2 * (d0 + d1 * lat)) / (1 - c2 * d2)
        y = d0 + d1 * lat + d2 * x
        return x, y
    return ke_piksel, max(sisa_x, sisa_y)


def indeks_warna(rgb_kecil):
    hsv = np.asarray(Image.fromarray(rgb_kecil).convert("HSV")).astype(int)
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    sah = (s > 110) & (v > 110) & ((h <= 100) | (h >= 248))
    hh = np.where(h >= 248, h - 256, h)
    idx = np.clip((85 - hh) / 85.0, 0, 1)
    return idx, sah


def main(folder, data_dir, cek=None):
    batas = json.load(open(os.path.join(data_dir, "batas_wilayah.json"), encoding="utf-8"))
    nilai = {}
    daftar = []
    for path in sorted(glob.glob(os.path.join(folder, "*.jpg"))):
        nama = os.path.basename(path).replace("PETA RISIKO ", "").replace(" KOTA SURABAYA.jpg", "")
        if nama not in KODE:
            continue
        kode = KODE[nama]
        print(nama)
        im = Image.open(path).convert("RGB")
        rgb = np.asarray(im)
        ke_piksel, sisa = georef(rgb)
        kecil = np.asarray(im.resize((im.width // SKALA, im.height // SKALA), Image.BILINEAR))
        idx, sah = indeks_warna(kecil)
        if cek and kode == "BANJIR":
            gb = Image.fromarray(kecil).copy()
            dr = ImageDraw.Draw(gb)
            for c in batas["kota"]:
                dr.line([tuple(v / SKALA for v in ke_piksel(lat, lng)) for lat, lng in c], fill=(0, 0, 255), width=3)
            for p in batas["kelurahan"].values():
                for c in p["luar"]:
                    dr.line([tuple(v / SKALA for v in ke_piksel(lat, lng)) for lat, lng in c], fill=(80, 0, 160), width=1)
            gb.thumbnail((2200, 2200))
            gb.save(cek, quality=85)
        daftar.append({"kode": kode, "nama": BAHAYA[nama], "sisa_grid_px": round(sisa, 1)})
        for kel, p in batas["kelurahan"].items():
            luar = [[tuple(v / SKALA for v in ke_piksel(lat, lng)) for lat, lng in c] for c in p["luar"]]
            dalam = [[tuple(v / SKALA for v in ke_piksel(lat, lng)) for lat, lng in c] for c in p["dalam"]]
            xs = [x for c in luar for x, _ in c]
            ys = [y for c in luar for _, y in c]
            bx0, by0 = max(0, int(min(xs))), max(0, int(min(ys)))
            bx1, by1 = min(kecil.shape[1], int(max(xs)) + 2), min(kecil.shape[0], int(max(ys)) + 2)
            if bx1 <= bx0 or by1 <= by0:
                continue
            mask = Image.new("L", (bx1 - bx0, by1 - by0), 0)
            dr = ImageDraw.Draw(mask)
            for c in luar:
                dr.polygon([(x - bx0, y - by0) for x, y in c], fill=1)
            for c in dalam:
                dr.polygon([(x - bx0, y - by0) for x, y in c], fill=0)
            m = np.asarray(mask).astype(bool)
            n = int(m.sum())
            if n == 0:
                continue
            hz = m & sah[by0:by1, bx0:bx1]
            idx_kel = idx[by0:by1, bx0:bx1]
            nh = int(hz.sum())
            rata = float(idx_kel[hz].mean()) if nh else 0.0
            tinggi = float((idx_kel[hz] >= 0.6).mean()) if nh else 0.0
            nilai.setdefault(kel, {})[kode] = [round(rata, 3), round(nh / n, 3), round(tinggi, 3)]
    out = {
        "sumber": "Peta Risiko Bencana Kota Surabaya (BPBD, metodologi BNPB, dibuat 24 Juli 2026), 11 berkas JPG; nilai per kelurahan diturunkan otomatis oleh scripts/build_risiko_krb.py",
        "label_data": "AKTUAL",
        "catatan": "Nilai per kelurahan per bahaya = [rata-rata indeks 0..1 pada area berwarna, cakupan area berpotensi 0..1, bagian area berindeks tinggi >= 0,6]. Turunan dari gambar peta, belum dicocokkan dengan tabel KRB.",
        "bahaya": daftar,
        "nilai": nilai,
    }
    json.dump(out, open(os.path.join(data_dir, "bpbd", "risiko_kelurahan.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print("kelurahan", len(nilai))


if __name__ == "__main__":
    main(*sys.argv[1:4])
