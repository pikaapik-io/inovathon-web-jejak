#!/usr/bin/env python3
"""
Olah berkas yang diserahkan BPBD Kota Surabaya (kunjungan Des 2026) menjadi data JEJAK.

Masukan (folder hasil ekstrak zip, dibaca saja):
  posko_dir   Lokasi Posko Terpadu Kedaruratan Kota Surabaya/   (shapefile Lokasi_Posko_Terpadu, WGS84)
  pompa_dir   Data Rumah Pompa Tahun 2025/                      (shapefile Lokasi_Rumah_Pompa, WGS84)
  patahan_dir PATAHAN AKTIF SURABAYA/                           (shapefile PATAHAN, UTM 49S)
  darlog      Peralatan Darlog.xlsx                             (daftar peralatan BPBD)
  wilayah_posko.json  transkripsi paparan "Command Center 112 Kota Surabaya 2026" hal. 35-53
                      (wilayah layanan dan jumlah personel tiap posko)
  tempat.json unduhan Overpass yang sama dengan build_gazetteer_luas.py (untuk faskes dan pos damkar)

Keluaran: src/data/bpbd/{posko,rumah_pompa,peralatan,patahan,faskes,damkar,mutu_sumber}.json

Butuh: pyshp, pyproj, openpyxl.
  python scripts/build_data_bpbd.py <posko_dir> <pompa_dir> <patahan_dir> <darlog.xlsx> <wilayah_posko.json> <tempat.json> src/data
"""
import difflib
import glob
import json
import os
import re
import sys
from collections import Counter

import openpyxl
import shapefile
from pyproj import Transformer

# Puskesmas rawat inap 24 jam, paparan CC112 2026 hal. 56 (FAKTA)
PKM_24JAM = [
    "Bulak Banteng", "Tanah Kali Kedinding", "Sidotopo Wetan", "Dupak", "Krembangan Selatan", "Sememi", "Balongsari",
    "Manukan Kulon", "Tanjung Sari", "Simomulyo", "Banyu Urip", "Dukuh Kupang", "Pakis", "Mulyorejo", "Keputih",
    "Jagir", "Wiyung", "Kedurus", "Kebonsari", "Tenggilis", "Medokan Ayu", "Siwalankerto", "Gunung Anyar",
]


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower().replace("dr.", "dr"))


def baca_shp(folder, nama):
    p = glob.glob(os.path.join(folder, "**", nama + ".shp"), recursive=True)[0]
    return shapefile.Reader(p[:-4], encoding="utf-8")


def muat_batas(data_dir):
    b = json.load(open(os.path.join(data_dir, "batas_wilayah.json"), encoding="utf-8"))
    return b


def dalam(lat, lng, cincin):
    di = False
    j = len(cincin) - 1
    for i in range(len(cincin)):
        yi, xi = cincin[i]
        yj, xj = cincin[j]
        if (yi > lat) != (yj > lat) and lng < (xj - xi) * (lat - yi) / (yj - yi) + xi:
            di = not di
        j = i
    return di


def kelurahan_titik(lat, lng, batas):
    for kode, p in batas["kelurahan"].items():
        if any(dalam(lat, lng, c) for c in p["luar"]) and not any(dalam(lat, lng, c) for c in p["dalam"]):
            return kode
    return None


def dalam_kota(lat, lng, batas):
    return any(dalam(lat, lng, c) for c in batas["kota"])


def main(posko_dir, pompa_dir, patahan_dir, darlog, wilayah_posko, tempat, data_dir):
    out_dir = os.path.join(data_dir, "bpbd")
    os.makedirs(out_dir, exist_ok=True)
    wil = json.load(open(os.path.join(data_dir, "wilayah.json"), encoding="utf-8"))
    batas = muat_batas(data_dir)
    kec_nama = {k["kode"]: k["nama"] for k in wil["kecamatan"]}
    kel = wil["kelurahan"]
    mutu = {}

    # ------------------------------------------------------------------ kelurahan: cocokkan nama transkripsi
    def cari_kel(nama):
        kec_paksa = None
        if "|" in nama:
            nama, kec_paksa = nama.split("|")
        cocok = [k for k in kel if norm(k["nama"]) == norm(nama)]
        if kec_paksa:
            cocok = [k for k in cocok if norm(kec_nama[k["kecamatan_kode"]]) == norm(kec_paksa)]
        if not cocok:
            nn = {norm(k["nama"]): k for k in kel}
            m = difflib.get_close_matches(norm(nama), list(nn), n=1, cutoff=0.8)
            if m:
                cocok = [nn[m[0]]]
        if len(cocok) != 1:
            raise SystemExit(f"kelurahan tidak cocok/ambigu: {nama} -> {[c['nama'] for c in cocok]}")
        return cocok[0]["kode"]

    # ------------------------------------------------------------------ posko terpadu
    wp = json.load(open(wilayah_posko, encoding="utf-8"))
    r = baca_shp(posko_dir, "Lokasi_Posko_Terpadu")
    flds = [f[0] for f in r.fields[1:]]
    posko = []
    for sr in r.iterShapeRecords():
        rec = dict(zip(flds, sr.record))
        nama = rec["Nama"].strip()
        info = wp[nama]
        lng, lat = sr.shape.points[0]
        posko.append({
            "id": f"PT-{int(rec['No']):02d}",
            "nama": nama,
            "alamat": rec["Alamat"].strip(),
            "keterangan": (rec["Keterangan"] or "").strip(),
            "lat": round(lat, 6),
            "lng": round(lng, 6),
            "kelurahan_code": kelurahan_titik(lat, lng, batas),
            "personel": info["personel"],
            "wilayah": {
                "seluruh": [cari_kel(n) for n in info["S"]],
                "sebagian": [cari_kel(n) for n in info["B"]],
                "kolaborasi": [cari_kel(n) for n in info["K"]],
            },
            "sumber": f"Lokasi: shapefile Lokasi_Posko_Terpadu (BPBD). Personel dan wilayah layanan: paparan CC112 2026 hal. {info['hal']}",
            "label_data": "AKTUAL",
        })
    tercakup = {k for p in posko for g in p["wilayah"].values() for k in g}
    tanpa = [k["nama"] for k in kel if k["kode"] not in tercakup]
    print("posko", len(posko), "kelurahan tercakup", len(tercakup), "tanpa posko:", tanpa)
    json.dump(posko, open(os.path.join(out_dir, "posko.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    # ------------------------------------------------------------------ rumah pompa
    r = baca_shp(pompa_dir, "Lokasi_Rumah_Pompa")
    flds = [f[0] for f in r.fields[1:]]
    pompa = []
    kosong = luar = tautan = 0
    koord = Counter()
    nama_c = Counter()
    for sr in r.iterShapeRecords():
        rec = dict(zip(flds, sr.record))
        nama = str(rec.get("RUMAH_POMP") or "").strip()
        if not sr.shape.points or not nama:
            kosong += 1
            continue
        lng, lat = sr.shape.points[0]
        if not (-7.40 < lat < -7.15 and 112.55 < lng < 112.86):
            luar += 1
            continue
        lok = str(rec.get("LOKASI_MAP") or "").strip()
        if lok.startswith("http"):
            tautan += 1
        koord[(round(lat, 5), round(lng, 5))] += 1
        nama_c[nama.upper()] += 1
        no = int(float(rec.get("NO_") or 0))
        kode = kelurahan_titik(lat, lng, batas)
        pompa.append([f"RP-{no:04d}", nama, str(rec.get("ALAMAT") or "").strip(), round(lat, 6), round(lng, 6), kode or ""])
    ganda_koord = sum(v - 1 for v in koord.values() if v > 1)
    ganda_nama = sum(v - 1 for v in nama_c.values() if v > 1)
    di_luar_kota = sum(1 for p in pompa if not p[5])
    print("rumah pompa", len(pompa), "kosong", kosong, "luar bbox", luar, "tautan", tautan, "koord ganda", ganda_koord, "nama ganda", ganda_nama, "di luar batas kota", di_luar_kota)
    json.dump({
        "sumber": "Data Rumah Pompa Tahun 2025 (BPBD/DSDABM), shapefile Lokasi_Rumah_Pompa",
        "label_data": "AKTUAL",
        "kolom": ["asset_id", "nama", "alamat", "lat", "lng", "kelurahan_code"],
        "baris": pompa,
    }, open(os.path.join(out_dir, "rumah_pompa.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    mutu["rumah_pompa"] = {
        "nama": "Data Rumah Pompa Tahun 2025",
        "baris": len(pompa) + kosong + luar,
        "temuan": [
            {"aturan": "Kelengkapan", "jumlah": kosong, "pesan": "baris tanpa nama atau tanpa titik"},
            {"aturan": "Konsistensi", "jumlah": tautan, "pesan": "kolom LOKASI_MAP berisi tautan Google Maps, sisanya teks nama tempat (dua format dalam satu kolom)"},
            {"aturan": "Keunikan", "jumlah": ganda_koord, "pesan": "titik dengan koordinat sama persis dengan rumah pompa lain"},
            {"aturan": "Keunikan", "jumlah": ganda_nama, "pesan": "nama rumah pompa dipakai lebih dari sekali"},
            {"aturan": "Akurasi", "jumlah": di_luar_kota, "pesan": "titik di luar batas Kota Surabaya"},
            {"aturan": "Keterlacakan", "jumlah": len(pompa), "pesan": "belum ada kapasitas (m3/detik), jumlah pompa, dan sensor muka air; muka air di JEJAK masih CONTOH"},
        ],
    }

    # ------------------------------------------------------------------ peralatan Darlog
    wb = openpyxl.load_workbook(darlog, data_only=True)
    ws = wb.worksheets[0]
    kategori = None
    alat = []
    format_jumlah = format_kondisi = 0
    for row in ws.iter_rows(min_row=4, values_only=True):
        no, nama, merk, jumlah, satuan, kondisi = (list(row) + [None] * 6)[:6]
        if nama is None and no is not None and not isinstance(no, (int, float)):
            kategori = str(no).strip()
            continue
        if nama is None:
            continue
        nama = str(nama).strip()
        jml_teks = str(jumlah).strip() if jumlah is not None else ""
        if re.fullmatch(r"\d+", jml_teks):
            total = int(jml_teks)
        else:
            angka = [int(x) for x in re.findall(r"\d+", jml_teks)]
            total = sum(angka)
            format_jumlah += 1
        k = str(kondisi or "").strip()
        baik = rusak = 0
        mb = re.search(r"baik\s*(\d+)", k, re.I)
        mr = re.search(r"rusak\s*(\d+)", k, re.I)
        if mb or mr:
            baik = int(mb.group(1)) if mb else 0
            rusak = int(mr.group(1)) if mr else 0
            if mb and not mr:
                rusak = total - baik
            if mr and not mb:
                baik = total - rusak
            format_kondisi += 1
        elif k.lower().startswith("rusak"):
            rusak = total
        else:
            baik = total
        alat.append({
            "id": f"ALT-{len(alat) + 1:03d}",
            "kategori": kategori,
            "nama": nama,
            "merk": (str(merk).strip() if merk not in (None, "-") else ""),
            "jumlah": total,
            "jumlah_teks": jml_teks,
            "satuan": str(satuan or "").strip(),
            "baik": baik,
            "rusak": rusak,
            "kondisi_teks": k,
        })
    print("peralatan", len(alat), "kategori", len({a['kategori'] for a in alat}), "format jumlah", format_jumlah, "format kondisi", format_kondisi)
    json.dump({
        "sumber": "Daftar Peralatan BPBD Kota Surabaya (Peralatan Darlog.xlsx)",
        "label_data": "AKTUAL",
        "catatan": "Jumlah dan kondisi dari daftar BPBD. Lokasi penyimpanan per posko belum ada di daftar; pembagian di JEJAK = CONTOH.",
        "alat": alat,
    }, open(os.path.join(out_dir, "peralatan.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    mutu["peralatan"] = {
        "nama": "Daftar Peralatan BPBD (Darlog)",
        "baris": len(alat),
        "temuan": [
            {"aturan": "Konsistensi", "jumlah": format_jumlah, "pesan": "kolom Jumlah berisi teks seperti \"50+50\", bukan angka"},
            {"aturan": "Konsistensi", "jumlah": format_kondisi, "pesan": "kolom Kondisi menggabungkan jumlah baik dan rusak dalam teks (\"Baik 2 Rusak 3\")"},
            {"aturan": "Keterlacakan", "jumlah": len(alat), "pesan": "tidak ada kolom lokasi penyimpanan (posko/gudang) dan kode aset"},
        ],
    }

    # ------------------------------------------------------------------ patahan aktif
    r = baca_shp(patahan_dir, "PATAHAN")
    flds = [f[0] for f in r.fields[1:]]
    tr = Transformer.from_crs("EPSG:32749", "EPSG:4326", always_xy=True)
    patahan = []
    for sr in r.iterShapeRecords():
        rec = dict(zip(flds, sr.record))
        pts = []
        for i, (x, y) in enumerate(sr.shape.points):
            if i % 3 and i != len(sr.shape.points) - 1:
                continue
            lng, lat = tr.transform(x, y)
            pts.append([round(lat, 5), round(lng, 5)])
        patahan.append({
            "id": str(rec["SIMOBJ"]).strip(),
            "nama": str(rec["NAMOBJ"]).strip(),
            "segmen": str(rec["SEGMEN"]).strip(),
            "panjang_m": round(float(rec["PJGPTHN"])),
            "mmax": float(str(rec["MCEPTHN"]).replace(",", ".")),
            "lokasi": str(rec["LOKASI"]).strip(),
            "geologi": str(rec["GEOLOGI"]).strip(),
            "garis": pts,
        })
    print("patahan", [(p["nama"], p["segmen"], len(p["garis"])) for p in patahan])
    json.dump({"sumber": "Shapefile PATAHAN AKTIF SURABAYA (BPBD), proyeksi UTM 49S diubah ke WGS84", "label_data": "AKTUAL", "patahan": patahan},
              open(os.path.join(out_dir, "patahan.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))

    # ------------------------------------------------------------------ faskes dan pos damkar (OSM)
    t = json.load(open(tempat, encoding="utf-8"))["elements"]
    def pusat(e):
        if "center" in e:
            return e["center"]["lat"], e["center"]["lon"]
        return e.get("lat"), e.get("lon")
    faskes, damkar = [], []
    dilihat = set()
    for e in t:
        tg = e.get("tags", {})
        nama = tg.get("name", "").strip()
        lat, lng = pusat(e)
        if lat is None or not dalam_kota(lat, lng, batas):
            continue
        am = tg.get("amenity")
        if am == "fire_station":
            damkar.append({"id": f"DK-{len(damkar) + 1:02d}", "nama": nama or "Pos Pemadam Kebakaran", "lat": round(lat, 6), "lng": round(lng, 6),
                           "kelurahan_code": kelurahan_titik(lat, lng, batas) or "", "osm_ref": f"{e['type']}/{e['id']}"})
            continue
        if am not in ("hospital", "clinic", "doctors"):
            continue
        n = nama.lower()
        if "pembantu" in n:
            continue
        if "puskesmas" in n:
            jenis = "PUSKESMAS"
        elif re.search(r"\b(rs|rsu|rsud|rsal|rsau|rumah sakit|hospital)\b", n) and not re.search(r"\b(rsia|ibu dan anak|bersalin|mata|gigi|rsgm|jiwa)\b", n):
            jenis = "RSUD" if "rsud" in n else "RS"
        else:
            continue
        kunci = norm(nama)
        if kunci in dilihat:
            continue
        dilihat.add(kunci)
        inti = re.sub(r"^(uptd\s+)?puskesmas\s+", "", nama, flags=re.I)
        buka24 = jenis != "PUSKESMAS" or any(norm(inti) == norm(x) for x in PKM_24JAM)
        faskes.append({"id": f"FK-{len(faskes) + 1:03d}", "nama": nama, "jenis": jenis, "buka_24jam": buka24, "lat": round(lat, 6), "lng": round(lng, 6),
                       "kelurahan_code": kelurahan_titik(lat, lng, batas) or "", "osm_ref": f"{e['type']}/{e['id']}"})
    pkm24 = [f["nama"] for f in faskes if f["jenis"] == "PUSKESMAS" and f["buka_24jam"]]
    print("faskes", len(faskes), Counter(f["jenis"] for f in faskes), "pkm 24 jam cocok", len(pkm24), "damkar", len(damkar))
    json.dump({"sumber": "Lokasi: OpenStreetMap (ODbL) diunduh 2026-12-10. Status 24 jam puskesmas: paparan CC112 2026 hal. 56",
               "label_data": "CONTOH", "faskes": faskes}, open(os.path.join(out_dir, "faskes.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump({"sumber": "Lokasi pos pemadam: OpenStreetMap (ODbL) diunduh 2026-12-10, belum dicek DPKP", "label_data": "CONTOH", "pos": damkar},
              open(os.path.join(out_dir, "damkar.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    json.dump(mutu, open(os.path.join(out_dir, "mutu_sumber.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main(*sys.argv[1:8])
