#!/usr/bin/env python3
"""
Bangun data lokasi SEMENTARA untuk prototipe JEJAK dari OpenStreetMap + kode Kemendagri.

Keluaran (semua titik berlabel CONTOH dan terverifikasi=false):
  wilayah.json    kode provinsi, kota, 31 kecamatan, 153 kelurahan (Kepmendagri 300.2.2-2138/2025)
  gazetteer.json  kelurahan (titik pusat batas OSM), jalan rawan (dipecah per segmen), landmark
  assets.json     rumah pompa (OSM), pompa, pos pantau, armada (posisi ilustrasi)

File ini hanya pengganti sementara. Ganti dengan gazetteer.json dan assets.json tim
setelah koordinatnya dicek manual di peta (lihat src/data/README.md).

Masukan (unduh dulu, lihat README):
  wilayah.sql  https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah.sql
  admin.json   Overpass: relation boundary=administrative admin_level 6|7, out center tags
  feat.json    Overpass: jalan, landmark, pos pemadam, out geom tags
  pompa.json   Overpass: man_made=pumping_station dan nama "rumah pompa", out center tags

Pemakaian:
  python3 -I scripts/build_data_osm.py wilayah.sql admin.json feat.json pompa.json src/data
Skrip memanggil Nominatim reverse (1 permintaan/detik) untuk menentukan kelurahan tiap titik.
"""
import difflib
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request

UA = "jejak-prototype/0.1 (Surabaya Innovathon prototype)"
BBOX = dict(latMin=-7.35, latMax=-7.15, lngMin=112.59, lngMax=112.85)
SUMBER_OSM = "OpenStreetMap (ODbL), diambil 2026-12-08; belum dicek visual"
TANGGAL = "2026-12-08"


def in_bbox(lat, lng):
    return BBOX["latMin"] <= lat <= BBOX["latMax"] and BBOX["lngMin"] <= lng <= BBOX["lngMax"]


def norm(s):
    s = s.lower().replace("oe", "u").replace("dj", "j").replace("tj", "c")
    return re.sub(r"[^a-z0-9]", "", s)


def jarak_m(a, b):
    r = 6371000.0
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def titik(e):
    if "center" in e:
        return e["center"]["lat"], e["center"]["lon"]
    if "lat" in e:
        return e["lat"], e["lon"]
    if "bounds" in e:
        b = e["bounds"]
        return (b["minlat"] + b["maxlat"]) / 2, (b["minlon"] + b["maxlon"]) / 2
    if "geometry" in e:
        g = e["geometry"]
        return sum(p["lat"] for p in g) / len(g), sum(p["lon"] for p in g) / len(g)
    return None


_terakhir = [0.0]


def reverse(lat, lng, coba=3):
    q = urllib.parse.urlencode(dict(lat=lat, lon=lng, format="jsonv2", zoom=17, addressdetails=1))
    req = urllib.request.Request("https://nominatim.openstreetmap.org/reverse?" + q, headers={"User-Agent": UA})
    for ke in range(coba):
        tunggu = 1.1 * (ke + 1) - (time.time() - _terakhir[0])
        if tunggu > 0:
            time.sleep(tunggu)
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                d = json.load(r)
            _terakhir[0] = time.time()
            return d.get("address", {})
        except Exception as exc:  # coba lagi; jika tetap gagal, kembali ke titik pusat terdekat
            _terakhir[0] = time.time()
            print(f"  reverse gagal (percobaan {ke + 1})", lat, lng, exc, file=sys.stderr)
    return {}


# ---------------------------------------------------------------- 1. wilayah
def baca_wilayah(path):
    sql = open(path, encoding="utf-8").read()
    kec = dict(re.findall(r"\('(35\.78\.\d\d)','([^']*)'\)", sql))
    kel = dict(re.findall(r"\('(35\.78\.\d\d\.\d{4})','([^']*)'\)", sql))
    return kec, kel


def cocokkan_nama(nama, pilihan):
    """Cari nama di daftar pilihan (dict norm->list) persis, lalu fuzzy."""
    n = norm(nama)
    if n in pilihan:
        return pilihan[n]
    dekat = difflib.get_close_matches(n, list(pilihan), n=1, cutoff=0.85)
    return pilihan[dekat[0]] if dekat else []


def main():
    wilayah_sql, admin_path, feat_path, pompa_path, out_dir = sys.argv[1:6]
    kec, kel = baca_wilayah(wilayah_sql)
    print(f"Kemendagri: {len(kec)} kecamatan, {len(kel)} kelurahan")

    admin = json.load(open(admin_path, encoding="utf-8"))["elements"]
    osm_kec, osm_kel = {}, {}
    for e in admin:
        t = e.get("tags", {})
        if "center" not in e or "name" not in t:
            continue
        rec = (t["name"], e["center"]["lat"], e["center"]["lon"])
        target = osm_kec if t.get("admin_level") == "6" else osm_kel
        target.setdefault(norm(t["name"]), []).append(rec)

    kec_pusat = {}
    for kode, nama in kec.items():
        c = [r for r in cocokkan_nama(nama, osm_kec) if in_bbox(r[1], r[2])]
        if c:
            kec_pusat[kode] = (c[0][1], c[0][2])
    print(f"Pusat kecamatan OSM cocok: {len(kec_pusat)}/{len(kec)}")

    # Kelurahan hasil penggabungan yang batasnya di OSM masih memakai nama lama.
    GABUNGAN = {"Tanjung Perak": ["Perak Utara", "Perak Timur"]}

    entri, tak_cocok = [], []
    kel_info = {}
    for kode, nama in sorted(kel.items()):
        kode_kec = kode[:8]
        c = [r for r in cocokkan_nama(nama, osm_kel) if in_bbox(r[1], r[2])]
        catatan = ""
        if not c and nama in GABUNGAN:
            lama = [r for n in GABUNGAN[nama] for r in osm_kel.get(norm(n), []) if in_bbox(r[1], r[2])]
            if lama:
                c = [(nama, sum(r[1] for r in lama) / len(lama), sum(r[2] for r in lama) / len(lama))]
                catatan = "; titik = rata-rata pusat kelurahan lama " + " + ".join(GABUNGAN[nama])
        if not c:
            tak_cocok.append(nama)
            continue
        if len(c) > 1 and kode_kec in kec_pusat:
            c.sort(key=lambda r: jarak_m((r[1], r[2]), kec_pusat[kode_kec]))
        lat, lng = round(c[0][1], 6), round(c[0][2], 6)
        kel_info[kode] = dict(nama=nama, kecamatan=kec[kode_kec], lat=lat, lng=lng)
        entri.append(dict(
            id="GZ-KEL-" + kode.replace(".", ""), nama=nama, alias=[], jenis="KELURAHAN",
            kelurahan_code=kode, kelurahan_nama=nama, kecamatan_nama=kec[kode_kec],
            lat=lat, lng=lng, label_data="CONTOH", terverifikasi=False,
            sumber="Kode: Kepmendagri 300.2.2-2138/2025; titik: pusat batas administratif " + SUMBER_OSM + catatan,
        ))
    print(f"Kelurahan dengan titik: {len(entri)}/{len(kel)}; tak cocok: {tak_cocok}")

    kel_by_norm = {}
    for kode, nama in kel.items():
        kel_by_norm.setdefault(norm(nama), []).append(kode)

    _cache_rev = {}

    def reverse_cache(lat, lng):
        kunci = (round(lat, 6), round(lng, 6))
        if kunci not in _cache_rev:
            _cache_rev[kunci] = reverse(lat, lng)
        return _cache_rev[kunci]

    def di_surabaya(lat, lng):
        """Nama jalan bisa sama di Gresik/Sidoarjo; pastikan titik ada di Kota Surabaya."""
        a = reverse_cache(lat, lng)
        return norm(a.get("city", "")) == "surabaya"

    def kelurahan_dari(lat, lng):
        """Nominatim reverse -> kode kelurahan Kemendagri; cadangan: pusat kelurahan terdekat."""
        a = reverse_cache(lat, lng)
        nama = a.get("village") or a.get("suburb") or a.get("quarter")
        kec_osm = a.get("municipality") or a.get("city_district") or ""
        if nama:
            kode_list = cocokkan_nama(nama, kel_by_norm)
            if len(kode_list) > 1 and kec_osm:
                kode_list = [k for k in kode_list if norm(kec[k[:8]]) == norm(kec_osm)] or kode_list
            if kode_list:
                return kode_list[0], "reverse"
        terdekat = min(kel_info, key=lambda k: jarak_m((lat, lng), (kel_info[k]["lat"], kel_info[k]["lng"])))
        return terdekat, "pusat-terdekat"

    def isi_wilayah(rec, lat, lng):
        kode, cara = kelurahan_dari(lat, lng)
        rec.update(kelurahan_code=kode, kelurahan_nama=kel[kode], kecamatan_nama=kec[kode[:8]])
        if cara != "reverse":
            rec["sumber"] += "; kelurahan dari pusat terdekat"
        return rec

    feat = json.load(open(feat_path, encoding="utf-8"))["elements"]

    # ------------------------------------------------------------ 2. landmark
    LANDMARK = [
        ("SD Negeri Kertajaya", ["sdn kertajaya", "sd kertajaya"], r"^SD Negeri Kertajaya$"),
        ("Rumah Sakit Darmo", ["rs darmo"], r"^Rumah Sakit Darmo$"),
        ("Royal Plaza", [], r"^Royal Plaza$"),
        ("Masjid Nasional Al-Akbar", ["masjid al akbar", "masjid agung surabaya"], r"^Masjid Nasional Al-Akbar$"),
        ("Masjid Agung Sunan Ampel", ["masjid ampel", "masjid sunan ampel"], r"^Masjid Agung Sunan Ampel$"),
        ("Masjid Muhammad Cheng Hoo", ["masjid cheng hoo", "masjid cheng ho"], r"^Masjid Muhammad Cheng Hoo"),
        ("Darmo Trade Center", ["dtc", "pasar wonokromo"], r"^Darmo Trade Center$"),
        ("Pasar Keputran", [], r"^Pasar Keputran$"),
        ("Pasar Pucang Anom", ["pasar pucang"], r"^Pasar Pucang Anom$"),
        ("Pasar Genteng Baru", ["pasar genteng"], r"^Pasar Genteng Baru"),
        ("Pasar Turi", [], r"^Pasar Turi$"),
        ("Pasar Kapasan", [], r"^Pasar Kapasan$"),
        ("Pasar Atom", [], r"^Pasar Atom$"),
        ("Kebun Binatang Surabaya", ["kbs", "bonbin", "kebun binatang"], r"^Kebun Binatang Surabaya$"),
        ("Taman Bungkul", ["bungkul"], r"^Taman Bungkul$"),
        ("Tugu Pahlawan", ["monumen tugu pahlawan"], r"^Tugu Pahlawan$"),
        ("Stasiun Gubeng", ["stasiun surabaya gubeng"], r"^Stasiun Surabaya Gubeng Baru$"),
        ("Institut Teknologi Sepuluh Nopember", ["its", "kampus its"], r"^Institut Teknologi Sepuluh Nopember$"),
        ("Terminal Joyoboyo", ["joyoboyo"], r"Terminal Joyoboyo"),
        ("Galaxy Mall", [], r"^Galaxy Mall$"),
        ("Tunjungan Plaza", [], r"^Tunjungan Plaza$"),
        ("Ciputra World", [], r"^Ciputra World$"),
        ("RSUD Dr. Soetomo", ["rs dr soetomo", "rs soetomo", "rumah sakit dr soetomo"], r"^RSUD Dr\. Soetomo$"),
        ("Universitas Airlangga Kampus C", ["unair kampus c", "kampus c unair"], r"^Kampus C Universitas Airlangga$"),
        ("Universitas Airlangga Kampus B", ["unair kampus b", "kampus b unair"], r"^Kampus B Universitas Airlangga$"),
    ]
    PRIORITAS = {"relation": 0, "way": 1, "node": 2}
    for i, (nama, alias, pola) in enumerate(LANDMARK, 1):
        cocok = [e for e in feat if re.search(pola, e.get("tags", {}).get("name", "")) and "highway" not in e.get("tags", {})]
        cocok = [e for e in cocok if titik(e) and in_bbox(*titik(e))]
        if not cocok:
            print("  landmark tidak ditemukan:", nama)
            continue
        cocok.sort(key=lambda e: PRIORITAS.get(e["type"], 3))
        e = cocok[0]
        lat, lng = (round(v, 6) for v in titik(e))
        rec = dict(id=f"GZ-LMK-{i:03d}", nama=nama, alias=alias, jenis="LANDMARK", lat=lat, lng=lng,
                   label_data="CONTOH", terverifikasi=False, osm_ref=f"{e['type']}/{e['id']}", sumber=SUMBER_OSM)
        entri.append(isi_wilayah(rec, lat, lng))
        print(f"  LANDMARK {nama} -> {rec['kelurahan_nama']}, {rec['kecamatan_nama']}")

    # --------------------------------------------------------------- 3. jalan
    JALAN = [
        ("Jalan Ahmad Yani", ["jalan a yani", "jalan achmad yani", "jalan jenderal ahmad yani", "jalan raya ahmad yani", "jalan frontage ahmad yani"],
         ["Jalan Ahmad Yani", "Jalan Jenderal Ahmad Yani", "Jalan Jenderal Achmad Yani", "Jalan A. Yani"]),
        ("Jalan Raya Darmo", ["jalan darmo"], ["Jalan Raya Darmo", "Jalan Darmo"]),
        ("Jalan Kertajaya", [], ["Jalan Kertajaya"]),
        ("Jalan Raya Kertajaya Indah", ["jalan kertajaya indah"], ["Jalan Raya Kertajaya Indah"]),
        ("Jalan Mayjen Sungkono", ["jalan mayjend sungkono", "jalan mayor jenderal sungkono", "jalan sungkono"], ["Jalan Mayjend Sungkono", "Jalan Mayor Jenderal Sungkono"]),
        ("Jalan Raya Diponegoro", ["jalan diponegoro"], ["Jalan Raya Diponegoro", "Jalan Diponegoro"]),
        ("Jalan Kapas Krampung", [], ["Jalan Kapas Krampung"]),
        ("Jalan Kenjeran", ["jalan raya kenjeran"], ["Jalan Kenjeran"]),
        ("Jalan Raya Gubeng", ["jalan gubeng"], ["Jalan Raya Gubeng"]),
        ("Jalan Dharmahusada", [], ["Jalan Dharmahusada"]),
        ("Jalan Raya Dharmahusada Indah", ["jalan dharmahusada indah"], ["Jalan Raya Dharmahusada Indah"]),
        ("Jalan Manyar Kertoarjo", [], ["Jalan Manyar Kertoarjo"]),
        ("Jalan Ngagel", [], ["Jalan Ngagel"]),
        ("Jalan Pucang Anom", [], ["Jalan Pucang Anom"]),
        ("Jalan Basuki Rahmat", [], ["Jalan Basuki Rahmat"]),
        ("Jalan Embong Malang", [], ["Jalan Embong Malang"]),
        ("Jalan Banyu Urip", [], ["Jalan Banyu Urip"]),
        ("Jalan Raya Jemursari", ["jalan jemursari"], ["Jalan Raya Jemursari", "Jalan Jemursari"]),
        ("Jalan Arief Rahman Hakim", ["jalan arif rahman hakim"], ["Jalan Arief Rahman Hakim"]),
        ("Jalan Tidar", [], ["Jalan Tidar"]),
        ("Jalan Kedungdoro", [], ["Jalan Kedungdoro"]),
        ("Jalan Wonokromo", [], ["Jalan Wonokromo"]),
        ("Jalan Ketintang", [], ["Jalan Ketintang"]),
        ("Jalan Raya Medokan Ayu", ["jalan medokan ayu"], ["Jalan Raya Medokan Ayu"]),
        ("Jalan Gayungsari", [], ["Jalan Gayungsari"]),
    ]
    SEGMEN_M, SEGMEN_MAKS = 1000.0, 5
    lat0 = -7.27
    kx, ky = 111320.0 * math.cos(math.radians(lat0)), 110540.0

    def ke_xy(lat, lng):
        return (lng - 112.75) * kx, (lat - lat0) * ky

    no_jalan = 0
    for nama, alias, nama_osm in JALAN:
        ways = [e for e in feat if e["type"] == "way" and e.get("tags", {}).get("name") in nama_osm and "geometry" in e]
        ways = [w for w in ways if any(in_bbox(p["lat"], p["lon"]) for p in w["geometry"])]
        if not ways:
            print("  jalan tidak ditemukan:", nama)
            continue
        # gugus ruas yang bersambung (jarak simpul < 150 m), ambil gugus terbesar
        induk = list(range(len(ways)))

        def akar(i):
            while induk[i] != i:
                induk[i] = induk[induk[i]]
                i = induk[i]
            return i

        pts = [[(p["lat"], p["lon"]) for p in w["geometry"]] for w in ways]
        for i in range(len(ways)):
            for j in range(i + 1, len(ways)):
                if akar(i) != akar(j) and any(jarak_m(a, b) < 150 for a in pts[i][:: max(1, len(pts[i]) // 8)] + [pts[i][-1]] for b in pts[j][:: max(1, len(pts[j]) // 8)] + [pts[j][-1]]):
                    induk[akar(i)] = akar(j)
        gugus = {}
        for i in range(len(ways)):
            gugus.setdefault(akar(i), []).append(i)
        terbesar = None
        for g in sorted(gugus.values(), key=lambda g: -sum(len(pts[i]) for i in g)):
            semua = sorted(p for i in g for p in pts[i])
            tengah = semua[len(semua) // 2]
            if di_surabaya(*tengah):
                terbesar = g
                break
        if terbesar is None:
            print("  jalan tidak ada di Kota Surabaya:", nama)
            continue
        simpul = sorted({p for i in terbesar for p in pts[i] if in_bbox(*p)})
        xy = [ke_xy(*p) for p in simpul]
        mx, my = sum(x for x, _ in xy) / len(xy), sum(y for _, y in xy) / len(xy)
        sxx = sum((x - mx) ** 2 for x, _ in xy)
        syy = sum((y - my) ** 2 for _, y in xy)
        sxy = sum((x - mx) * (y - my) for x, y in xy)
        sudut = 0.5 * math.atan2(2 * sxy, sxx - syy)
        ux, uy = math.cos(sudut), math.sin(sudut)
        t = [(x - mx) * ux + (y - my) * uy for x, y in xy]
        tmin, tmax = min(t), max(t)
        panjang = tmax - tmin
        k = max(1, min(SEGMEN_MAKS, round(panjang / SEGMEN_M)))
        segmen = []
        for s in range(k):
            pusat = tmin + (s + 0.5) * panjang / k
            idx = min(range(len(simpul)), key=lambda i: abs(t[i] - pusat))
            lat, lng = round(simpul[idx][0], 6), round(simpul[idx][1], 6)
            if not di_surabaya(lat, lng):
                print(f"  segmen {s + 1}/{k} {nama} di luar Surabaya, dibuang")
                continue
            segmen.append((lat, lng))
        for s, (lat, lng) in enumerate(segmen, 1):
            no_jalan += 1
            rec = dict(id=f"GZ-JLN-{no_jalan:03d}", nama=nama, alias=alias, jenis="JALAN", lat=lat, lng=lng,
                       label_data="CONTOH", terverifikasi=False, osm_ref="way/" + str(ways[terbesar[0]]["id"]),
                       panjang_ruas_m=round(panjang), sumber=SUMBER_OSM + f"; titik wakil segmen {s}/{len(segmen)}")
            isi_wilayah(rec, lat, lng)
            if len(segmen) > 1:
                rec["segmen"] = f"{s}/{len(segmen)} {rec['kelurahan_nama']}"
            entri.append(rec)
        print(f"  JALAN {nama}: {round(panjang)} m, {len(segmen)} segmen")

    # rapikan urutan field
    urutan = ["id", "nama", "segmen", "alias", "jenis", "kelurahan_code", "kelurahan_nama", "kecamatan_nama",
              "lat", "lng", "label_data", "terverifikasi", "osm_ref", "panjang_ruas_m", "sumber"]
    entri = [{k: e[k] for k in urutan if k in e} for e in entri]

    # -------------------------------------------------------------- 4. aset
    pompa = json.load(open(pompa_path, encoding="utf-8"))["elements"]
    RUMAH_POMPA = ["Rumah Pompa Kenari", "Rumah Pompa Tegalsari 1", "Rumah Pompa Bratang", "Rumah Pompa Kenjeran",
                   "Rumah Pompa Kali Kepiting", "Rumah Pompa Tambak Wedi", "Rumah Pompa Kalisari", "Rumah Pompa Pesapen",
                   "Rumah Pompa Medokan Semampir", "Rumah Pompa Jagir Kalimir", "Rumah Pompa Darmo Kali",
                   "Rumah Pompa Dinoyo", "Rumah Pompa Gadukan", "Rumah Pompa Kedung Asem", "Rumah Pompa Jemur Andayani"]
    STATUS_RP = {"Rumah Pompa Kenjeran": "RUSAK", "Rumah Pompa Darmo Kali": "DIPAKAI"}
    aset = []
    for i, nama in enumerate(RUMAH_POMPA, 1):
        e = next((e for e in pompa if e.get("tags", {}).get("name") == nama and titik(e)), None)
        if not e:
            print("  rumah pompa tidak ditemukan:", nama)
            continue
        lat, lng = (round(v, 6) for v in titik(e))
        rp_id = f"AST-RP{i:03d}"
        status = STATUS_RP.get(nama, "SIAP")
        aset.append(dict(asset_id=rp_id, jenis="RUMAH_POMPA", nama=nama, pd_pemilik="DSDABM", lat=lat, lng=lng,
                         status=status, label_data="CONTOH", terverifikasi=False, osm_ref=f"{e['type']}/{e['id']}",
                         sumber="Lokasi: " + SUMBER_OSM + "; status dan jumlah pompa: CONTOH"))
        for p in range(1, 2 + (i % 3) + 1):
            aset.append(dict(asset_id=f"{rp_id}-P{p:02d}", jenis="POMPA", induk_id=rp_id, nama=f"Pompa {p} {nama[12:]}",
                             pd_pemilik="DSDABM", lat=lat, lng=lng,
                             status="RUSAK" if status == "RUSAK" else ("DIPAKAI" if status == "DIPAKAI" and p == 1 else "SIAP"),
                             label_data="CONTOH", terverifikasi=False, sumber="CONTOH (pompa di dalam rumah pompa)"))

    # pos pantau: 22 posisi ilustrasi = pusat kelurahan tersebar (farthest-point sampling)
    pusat_kota = (-7.2575, 112.7521)
    kandidat = sorted(kel_info.items(), key=lambda kv: jarak_m(pusat_kota, (kv[1]["lat"], kv[1]["lng"])))
    terpilih = [kandidat[0]]
    while len(terpilih) < 22:
        terjauh = max((kv for kv in kandidat if kv not in terpilih),
                      key=lambda kv: min(jarak_m((kv[1]["lat"], kv[1]["lng"]), (t[1]["lat"], t[1]["lng"])) for t in terpilih))
        terpilih.append(terjauh)
    for i, (kode, info) in enumerate(sorted(terpilih, key=lambda kv: kv[0]), 1):
        aset.append(dict(asset_id=f"AST-POS{i:02d}", jenis="POS_PANTAU", nama=f"Pos Pantau {info['nama']}",
                         pd_pemilik="BPBD", lat=info["lat"], lng=info["lng"], status="SIAP", label_data="CONTOH",
                         terverifikasi=False, kelurahan_code=kode,
                         sumber="POSISI ILUSTRASI: pusat kelurahan, bukan lokasi pos sebenarnya"))

    # armada DPKP di pos pemadam (OSM); unit BPBD di pusat kecamatan (ilustrasi)
    POS_DPKP = ["Dinas Kebakaran Kota Surabaya", "Dinas Kebakaran UPTD II Surabaya Utara Tambak Rejo",
                "Dinas Pemadam Kebakaran Pos Kali Rungkut", "Pemadam Kebakaran Surabaya IV"]
    for i, nama_pos in enumerate(POS_DPKP, 1):
        e = next((e for e in feat if e.get("tags", {}).get("name") == nama_pos and titik(e)), None)
        if not e:
            print("  pos DPKP tidak ditemukan:", nama_pos)
            continue
        lat, lng = (round(v, 6) for v in titik(e))
        aset.append(dict(asset_id=f"AST-DPKP-TRK{i:02d}", jenis="ARMADA", nama=f"Truk sedot DPKP {i:02d}",
                         pd_pemilik="DPKP", lat=lat, lng=lng, status="SIAP", label_data="CONTOH", terverifikasi=False,
                         osm_ref=f"{e['type']}/{e['id']}", sumber=f"Posisi siaga: {nama_pos} ({SUMBER_OSM}); armada: CONTOH"))
    for i, kode_kec in enumerate(["35.78.07", "35.78.08", "35.78.02"], 1):  # Genteng, Gubeng, Wonocolo
        if kode_kec not in kec_pusat:
            continue
        lat, lng = (round(v, 6) for v in kec_pusat[kode_kec])
        aset.append(dict(asset_id=f"AST-BPBD-UNT{i:02d}", jenis="ARMADA", nama=f"Unit reaksi cepat BPBD {i:02d}",
                         pd_pemilik="BPBD", lat=lat, lng=lng, status="SIAP", label_data="CONTOH", terverifikasi=False,
                         sumber=f"POSISI ILUSTRASI: pusat Kec. {kec[kode_kec]} (kantor BPBD tidak ada di OSM)"))

    wilayah = dict(
        sumber="Kepmendagri No 300.2.2-2138 Tahun 2025, disalin dari github.com/cahyadsn/wilayah",
        label_data="AKTUAL",
        provinsi=dict(kode="35", nama="JAWA TIMUR"),
        kota=dict(kode="35.78", nama="KOTA SURABAYA"),
        kecamatan=[dict(kode=k, nama=v) for k, v in sorted(kec.items())],
        kelurahan=[dict(kode=k, nama=v, kecamatan_kode=k[:8]) for k, v in sorted(kel.items())],
    )

    def tulis(nama_file, data):
        with open(f"{out_dir}/{nama_file}", "w", encoding="utf-8") as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write("\n")

    tulis("wilayah.json", wilayah)
    tulis("gazetteer.json", entri)
    tulis("assets.json", aset)
    jumlah = {}
    for e in entri:
        jumlah[e["jenis"]] = jumlah.get(e["jenis"], 0) + 1
    print("gazetteer:", jumlah, "| aset:", len(aset))


if __name__ == "__main__":
    main()
