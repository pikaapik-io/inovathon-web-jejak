#!/usr/bin/env python3
"""
Jaringan jalan Kota Surabaya untuk menghitung rute petugas di browser (tanpa server).

Masukan: unduhan Overpass yang sama dengan build_gazetteer_luas.py (jalan.json, `out tags geom qt`).
Keluaran: src/data/jaringan_jalan.json, dimuat belakangan hanya oleh halaman Pusat Keputusan.

Cara kerja:
  1. Ambil ruas yang bisa dilewati kendaraan (motorway s.d. living_street/service). Footway, path, steps dibuang.
  2. Overpass `out geom` tidak memberi id node, jadi persimpangan dikenali dari koordinat yang sama persis
     (node OSM yang dipakai bersama dua ruas punya koordinat identik).
  3. Ruas dipotong di setiap persimpangan menjadi sisi graf. Geometri disederhanakan (Douglas-Peucker ±4 m).
  4. Hanya komponen terhubung terbesar yang disimpan, supaya semua titik bisa saling dijangkau.

Format keluaran (bilangan bulat, koordinat x 1e5, geometri berupa selisih dari titik sebelumnya):
  { versi, sumber, kelas[], nama[], simpul:[lat,lng,...], sisi: { a[], b[], panjang_m[], kelas[], nama[], satu_arah[], geom_mulai[] }, geom[] }

Pemakaian:
  python -I scripts/build_jaringan_jalan.py jalan.json src/data/batas_wilayah.json src/data
"""
import json
import math
import sys
from collections import defaultdict

KELAS = [
    "motorway", "trunk", "primary", "secondary", "tertiary",
    "unclassified", "residential", "living_street", "service",
]
PETA_KELAS = {
    "motorway": "motorway", "motorway_link": "motorway",
    "trunk": "trunk", "trunk_link": "trunk",
    "primary": "primary", "primary_link": "primary",
    "secondary": "secondary", "secondary_link": "secondary",
    "tertiary": "tertiary", "tertiary_link": "tertiary",
    "unclassified": "unclassified", "road": "unclassified",
    "residential": "residential", "living_street": "living_street", "service": "service",
}
SKALA = 1e5


def jarak_m(a, b):
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    d = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 6371008.8 * 2 * math.asin(math.sqrt(d))


def dp(titik, tol_m=4.0):
    """Douglas-Peucker sederhana dalam meter (proyeksi lokal datar)."""
    if len(titik) <= 2:
        return titik
    lat0 = math.radians(titik[0][0])
    kx = 111320 * math.cos(lat0)
    ky = 110540
    xy = [((p[1]) * kx, p[0] * ky) for p in titik]
    simpan = [False] * len(titik)
    simpan[0] = simpan[-1] = True
    tumpuk = [(0, len(titik) - 1)]
    while tumpuk:
        i, j = tumpuk.pop()
        ax, ay = xy[i]
        bx, by = xy[j]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy) or 1e-9
        terjauh, idx = -1.0, -1
        for k in range(i + 1, j):
            px, py = xy[k]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / L
            if d > terjauh:
                terjauh, idx = d, k
        if terjauh > tol_m:
            simpan[idx] = True
            tumpuk.append((i, idx))
            tumpuk.append((idx, j))
    return [p for p, s in zip(titik, simpan) if s]


def main(jalan_path, batas_path, keluar_dir):
    data = json.load(open(jalan_path, encoding="utf-8"))
    ruas = []
    for e in data["elements"]:
        t = e.get("tags", {})
        kelas = PETA_KELAS.get(t.get("highway", ""))
        if not kelas or not e.get("geometry"):
            continue
        g = [(round(p["lat"], 7), round(p["lon"], 7)) for p in e["geometry"]]
        if len(g) < 2:
            continue
        ow = t.get("oneway", "no")
        satu = 1 if ow in ("yes", "true", "1") else (-1 if ow == "-1" else 0)
        if t.get("junction") == "roundabout" and satu == 0:
            satu = 1
        ruas.append((g, kelas, t.get("name", ""), satu))

    hit = defaultdict(int)
    for g, *_ in ruas:
        for i, p in enumerate(g):
            hit[p] += 2 if i in (0, len(g) - 1) else 1
    def simpul(p):
        return hit[p] >= 2

    id_simpul = {}
    koord = []
    def sid(p):
        if p not in id_simpul:
            id_simpul[p] = len(koord)
            koord.append(p)
        return id_simpul[p]

    sisi = []  # (a, b, panjang, kelas, nama, satu, geom_antara)
    for g, kelas, nama, satu in ruas:
        mulai = 0
        for i in range(1, len(g)):
            if simpul(g[i]) or i == len(g) - 1:
                pot = g[mulai:i + 1]
                a, b = sid(pot[0]), sid(pot[-1])
                if a != b:
                    panjang = sum(jarak_m(pot[k], pot[k + 1]) for k in range(len(pot) - 1))
                    sisi.append((a, b, panjang, kelas, nama, satu, dp(pot)[1:-1]))
                mulai = i

    # komponen terhubung terbesar
    tetangga = defaultdict(list)
    for k, s in enumerate(sisi):
        tetangga[s[0]].append(s[1])
        tetangga[s[1]].append(s[0])
    komp = [-1] * len(koord)
    ukuran = []
    for v in range(len(koord)):
        if komp[v] != -1 or v not in tetangga:
            continue
        c = len(ukuran)
        tumpuk = [v]
        komp[v] = c
        n = 0
        while tumpuk:
            x = tumpuk.pop()
            n += 1
            for y in tetangga[x]:
                if komp[y] == -1:
                    komp[y] = c
                    tumpuk.append(y)
        ukuran.append(n)
    besar = max(range(len(ukuran)), key=lambda c: ukuran[c])
    print(f"ruas {len(ruas)}, simpul {len(koord)}, sisi {len(sisi)}, komponen {len(ukuran)}, terbesar {ukuran[besar]} ({ukuran[besar] / len(koord):.1%})")

    baru = {}
    simpul_out = []
    for v, p in enumerate(koord):
        if komp[v] == besar:
            baru[v] = len(simpul_out) // 2
            simpul_out += [round(p[0] * SKALA), round(p[1] * SKALA)]
    nama_idx = {"": 0}
    nama_list = [""]
    keluar = {"a": [], "b": [], "panjang_m": [], "kelas": [], "nama": [], "satu_arah": [], "geom_mulai": []}
    geom = []
    for a, b, panjang, kelas, nama, satu, antara in sisi:
        if komp[a] != besar:
            continue
        if nama not in nama_idx:
            nama_idx[nama] = len(nama_list)
            nama_list.append(nama)
        keluar["a"].append(baru[a])
        keluar["b"].append(baru[b])
        keluar["panjang_m"].append(round(panjang))
        keluar["kelas"].append(KELAS.index(kelas))
        keluar["nama"].append(nama_idx[nama])
        keluar["satu_arah"].append(satu)
        keluar["geom_mulai"].append(len(geom) // 2)
        sebelum = (koord[a][0], koord[a][1])
        for p in antara:
            geom += [round((p[0] - sebelum[0]) * SKALA), round((p[1] - sebelum[1]) * SKALA)]
            sebelum = p
    keluar["geom_mulai"].append(len(geom) // 2)

    out = {
        "versi": 1,
        "sumber": "OpenStreetMap (ODbL) lewat Overpass API, diunduh 2026-12-10; diolah scripts/build_jaringan_jalan.py",
        "label_data": "CONTOH",
        "catatan": "Koordinat x 1e5. geom = titik antara tiap sisi, selisih dari titik sebelumnya (dimulai dari simpul a).",
        "kelas": KELAS,
        "nama": nama_list,
        "simpul": simpul_out,
        "sisi": keluar,
        "geom": geom,
    }
    p = f"{keluar_dir}/jaringan_jalan.json"
    with open(p, "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print("tulis", p, "simpul", len(simpul_out) // 2, "sisi", len(keluar["a"]), "titik geom", len(geom) // 2)


if __name__ == "__main__":
    main(*sys.argv[1:4])
