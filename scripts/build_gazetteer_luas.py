#!/usr/bin/env python3
"""
Perluas daftar tempat (gazetteer) JEJAK ke SELURUH Kota Surabaya, dari OpenStreetMap.

Keluaran (semua berlabel CONTOH, belum dicek visual):
  src/data/gazetteer_luas.json   semua jalan bernama (dipecah per segmen ±1 km) dan tempat penting
                                 (sekolah, ibadah, pasar, RS, perumahan, kampung, kantor, dll.)
  src/data/batas_wilayah.json    batas 153 kelurahan (disederhanakan) + batas kota, untuk
                                 menentukan kelurahan dari titik/koordinat dan menolak titik di luar kota

gazetteer.json (daftar kurasi lama: 153 kelurahan, 25 landmark, 24 jalan rawan) TIDAK diubah.
Nama yang sudah ada di daftar kurasi dilewati supaya tidak ganda.

Masukan: tiga unduhan Overpass API (POST ke https://overpass-api.de/api/interpreter, data=<query>):
  batas.json
    [out:json][timeout:180][bbox:-7.37,112.57,-7.13,112.87];
    relation["boundary"="administrative"]["admin_level"~"^(5|6|7)$"];
    out geom;
  jalan.json
    [out:json][timeout:240][bbox:-7.36,112.58,-7.14,112.86];
    way["highway"]["name"]["highway"!~"^(platform|bus_stop|proposed|construction|elevator)$"];
    out tags geom qt;
  tempat.json
    [out:json][timeout:240][bbox:-7.36,112.58,-7.14,112.86];
    ( nwr["amenity"~"^(school|kindergarten|college|university|place_of_worship|hospital|clinic|doctors|marketplace|
                       police|fire_station|townhall|community_centre|bus_station|library|social_facility|courthouse|
                       post_office|prison|fuel|bank)$"]["name"];
      nwr["shop"~"^(mall|supermarket|department_store)$"]["name"];
      nwr["leisure"~"^(park|stadium|sports_centre|pitch)$"]["name"];
      nwr["tourism"~"^(attraction|museum|hotel)$"]["name"];
      nwr["railway"~"^(station|halt)$"]["name"];
      nwr["office"="government"]["name"];
      nwr["landuse"="residential"]["name"];
      nwr["place"~"^(neighbourhood|quarter|hamlet|suburb|village|isolated_dwelling|city_block)$"]["name"];
      nwr["man_made"~"^(bridge|pumping_station|water_tower)$"]["name"];
      nwr["building"]["name"]; );
    out tags center qt;
  (Bila server sibuk, ulangi beberapa saat lagi; patuhi kebijakan pemakaian Overpass.)

Pemakaian:
  python -I scripts/build_gazetteer_luas.py batas.json jalan.json tempat.json src/data
"""
import difflib
import json
import math
import re
import sys
import unicodedata
from collections import defaultdict

TANGGAL = "2026-12-10"
SUMBER = f"OpenStreetMap (ODbL), diambil {TANGGAL}; belum dicek visual"

# ------------------------------------------------------------- teks (cermin src/lib/teks.ts)
SINGKATAN = {
    "jl": "jalan", "jln": "jalan", "gg": "gang", "kel": "kelurahan", "kec": "kecamatan", "rs": "rumah sakit",
    "psr": "pasar", "mesjid": "masjid", "sdn": "sd negeri", "smpn": "smp negeri", "sman": "sma negeri",
    "smkn": "smk negeri", "deket": "dekat", "dkt": "dekat", "dpn": "depan", "blkg": "belakang", "sblh": "sebelah",
    "sbrg": "seberang", "smpg": "samping", "achmad": "ahmad", "mayjend": "mayjen", "jend": "jenderal",
    "perum": "perumahan", "tmn": "taman",
}
KATA_UMUM = set("""
jalan gang raya masjid musholla mushola langgar gereja pura vihara klenteng pasar sd smp sma smk mi mts ma negeri
swasta sekolah rumah sakit rsud rsia puskesmas klinik kantor kelurahan kecamatan balai perumahan taman jembatan pintu
air kali sungai saluran terminal stasiun kampus universitas institut gedung pos blok no nomor rt rw kota surabaya
jenderal mayjen mayor letjen dr dokter kh haji hj ir prof mall hotel toko depo gudang apartemen lapangan makam
kampung desa nasional agung baru lama
""".split())
# Kata yang tidak cukup khas untuk menunjuk tempat (selain kata umum): angka, angka romawi, arah, huruf tunggal.
ROMAWI = {
    "i": 1, "ii": 2, "iii": 3, "iv": 4, "v": 5, "vi": 6, "vii": 7, "viii": 8, "ix": 9, "x": 10, "xi": 11, "xii": 12,
    "xiii": 13, "xiv": 14, "xv": 15, "xvi": 16, "xvii": 17, "xviii": 18, "xix": 19, "xx": 20, "xxi": 21, "xxii": 22,
    "xxiii": 23, "xxiv": 24, "xxv": 25, "xxvi": 26, "xxvii": 27, "xxviii": 28, "xxix": 29, "xxx": 30,
}
TIDAK_KHAS = {"utara", "selatan", "timur", "barat", "dalam", "luar", "indah", "permai", "asri", "gg", "blok",
              "tengah", "lor", "kidul", "wetan", "kulon", "a", "b", "c", "d", "e", "f"}


def tokenisasi(teks):
    s = unicodedata.normalize("NFKD", teks.lower())
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = re.sub(r"(\d)([a-z])", r"\1 \2", s)
    s = re.sub(r"([a-z])(\d)", r"\1 \2", s)
    s = re.sub(r"[^a-z0-9]+", " ", s).strip()
    if not s:
        return []
    keluar = []
    for w in s.split():
        baku = SINGKATAN.get(w) or w.replace("tj", "c").replace("dj", "j").replace("oe", "u")  # ejaan lama
        keluar.extend(baku.split(" "))
    return keluar


def kata_khas(token):
    return [t for t in token if t not in KATA_UMUM and t not in ROMAWI and t not in TIDAK_KHAS and not t.isdigit() and len(t) >= 3]


def kunci_nama(teks):
    return " ".join(tokenisasi(teks))


def alias_angka(nama):
    """'Jalan Dukuh Kupang XXV' → 'jalan dukuh kupang 25' (warga sering menulis angka biasa)."""
    token = tokenisasi(nama)
    if not any(t in ROMAWI for t in token):
        return None
    return " ".join(str(ROMAWI[t]) if t in ROMAWI else t for t in token)


# ------------------------------------------------------------- geometri
def jarak_m(a, b):
    r = 6371000.0
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def kunci_titik(p):
    return (round(p[0], 7), round(p[1], 7))


def rakit_cincin(potongan):
    """Gabungkan potongan garis (way anggota relation) menjadi cincin tertutup."""
    sisa = [list(map(kunci_titik, p)) for p in potongan if len(p) >= 2]
    cincin = []
    while sisa:
        cur = sisa.pop(0)
        maju = True
        while maju and cur[0] != cur[-1]:
            maju = False
            for i, s in enumerate(sisa):
                if s[0] == cur[-1]:
                    cur += s[1:]
                elif s[-1] == cur[-1]:
                    cur += s[::-1][1:]
                elif s[-1] == cur[0]:
                    cur = s[:-1] + cur
                elif s[0] == cur[0]:
                    cur = s[::-1][:-1] + cur
                else:
                    continue
                sisa.pop(i)
                maju = True
                break
        if len(cur) >= 4 and cur[0] == cur[-1]:
            cincin.append(cur)
    return cincin


def poligon_relation(rel):
    luar, dalam = [], []
    for m in rel.get("members", []):
        if m.get("type") != "way" or "geometry" not in m:
            continue
        g = [(p["lat"], p["lon"]) for p in m["geometry"] if p]
        (dalam if m.get("role") == "inner" else luar).append(g)
    return rakit_cincin(luar), rakit_cincin(dalam)


def dalam_cincin(p, cincin):
    lat, lng = p
    di = False
    n = len(cincin)
    j = n - 1
    for i in range(n):
        yi, xi = cincin[i]
        yj, xj = cincin[j]
        if (yi > lat) != (yj > lat) and lng < (xj - xi) * (lat - yi) / (yj - yi + 1e-15) + xi:
            di = not di
        j = i
    return di


class Wilayah:
    def __init__(self, luar, dalam):
        self.luar, self.dalam = luar, dalam
        semua = [q for c in luar for q in c]
        self.kotak = (min(q[0] for q in semua), max(q[0] for q in semua), min(q[1] for q in semua), max(q[1] for q in semua))

    def memuat(self, p):
        a, b, c, d = self.kotak
        if not (a <= p[0] <= b and c <= p[1] <= d):
            return False
        return any(dalam_cincin(p, c) for c in self.luar) and not any(dalam_cincin(p, c) for c in self.dalam)

    def pusat(self):
        c = max(self.luar, key=len)
        return sum(q[0] for q in c) / len(c), sum(q[1] for q in c) / len(c)


def sederhanakan(titik, toleransi):
    """Douglas-Peucker pada derajat (cukup untuk wilayah sekecil kota)."""
    if len(titik) < 4:
        return titik

    def jarak_garis(p, a, b):
        if a == b:
            return math.hypot(p[0] - a[0], p[1] - a[1])
        t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2)
        t = max(0, min(1, t))
        return math.hypot(p[0] - (a[0] + t * (b[0] - a[0])), p[1] - (a[1] + t * (b[1] - a[1])))

    simpan = [False] * len(titik)
    simpan[0] = simpan[-1] = True
    tumpuk = [(0, len(titik) - 1)]
    while tumpuk:
        a, b = tumpuk.pop()
        maks, idx = 0, -1
        for i in range(a + 1, b):
            d = jarak_garis(titik[i], titik[a], titik[b])
            if d > maks:
                maks, idx = d, i
        if maks > toleransi:
            simpan[idx] = True
            tumpuk += [(a, idx), (idx, b)]
    return [p for p, s in zip(titik, simpan) if s]


# ------------------------------------------------------------- utama
def main():
    batas_path, jalan_path, tempat_path, out_dir = sys.argv[1:5]
    wilayah = json.load(open(f"{out_dir}/wilayah.json", encoding="utf-8"))
    kurasi = json.load(open(f"{out_dir}/gazetteer.json", encoding="utf-8"))
    kel_kurasi = [e for e in kurasi if e["jenis"] == "KELURAHAN"]
    kec_nama = {k["kode"]: k["nama"] for k in wilayah["kecamatan"]}

    # 1. batas kelurahan dan kota
    rel = json.load(open(batas_path, encoding="utf-8"))["elements"]
    kota = None
    level7 = []
    for r in rel:
        t = r.get("tags", {})
        luar, dalam = poligon_relation(r)
        if not luar:
            continue
        w = Wilayah(luar, dalam)
        if t.get("admin_level") == "5" and re.fullmatch(r"(kota )?surabaya", t.get("name", "").lower()):
            kota = w
        elif t.get("admin_level") == "7":
            level7.append((t.get("name", ""), w))
    if not kota:
        sys.exit("Batas Kota Surabaya (admin_level 5) tidak ditemukan")
    print(f"batas kota: {sum(len(c) for c in kota.luar)} titik; relation kelurahan/desa: {len(level7)}")

    # Pasangkan 153 kelurahan Kemendagri ke poligon: nama sama (dinormalkan) dan pusat di dalam kota;
    # bila ada beberapa, pilih yang memuat / paling dekat dengan titik kelurahan di daftar kurasi.
    def norm(s):
        return re.sub(r"[^a-z0-9]", "", s.lower().replace("oe", "u").replace("dj", "j"))

    poligon_kel = {}
    for e in kel_kurasi:
        calon = [w for n, w in level7 if norm(n) == norm(e["nama"]) and kota.memuat(w.pusat())]
        if not calon:  # ejaan berbeda, mis. "Tambak Oso Wilangun" vs "Tambakoso Wilangon"
            calon = [w for n, w in level7 if difflib.SequenceMatcher(None, norm(n), norm(e["nama"])).ratio() >= 0.85 and kota.memuat(w.pusat())]
        if not calon:
            calon = [w for n, w in level7 if w.memuat((e["lat"], e["lng"])) and kota.memuat(w.pusat())]
        if not calon:
            print("  tanpa poligon:", e["nama"])
            continue
        calon.sort(key=lambda w: (not w.memuat((e["lat"], e["lng"])), jarak_m(w.pusat(), (e["lat"], e["lng"]))))
        poligon_kel[e["kelurahan_code"]] = (e, calon[0])
    print(f"kelurahan berpoligon: {len(poligon_kel)} / {len(kel_kurasi)}")

    def kelurahan_untuk(p):
        if not kota.memuat(p):
            return None
        for kode, (e, w) in poligon_kel.items():
            if w.memuat(p):
                return e
        return min(kel_kurasi, key=lambda e: jarak_m(p, (e["lat"], e["lng"])))  # celah antar-poligon

    nama_kurasi = set()
    for e in kurasi:
        if e["jenis"] == "KELURAHAN":
            continue
        for n in [e["nama"], *e.get("alias", [])]:
            nama_kurasi.add(kunci_nama(n))

    # 2. jalan bernama → klaster per tempat → segmen ±1 km
    ways = json.load(open(jalan_path, encoding="utf-8"))["elements"]
    per_nama = defaultdict(list)
    lewat_umum = 0
    for w in ways:
        nama = w["tags"]["name"].strip()
        g = [(p["lat"], p["lon"]) for p in w.get("geometry", []) if p]
        if len(g) < 2:
            continue
        tok = tokenisasi(nama)
        if not kata_khas(tok):
            lewat_umum += 1
            continue
        if kunci_nama(nama) in nama_kurasi:
            continue
        per_nama[kunci_nama(nama)].append((nama, w["id"], g))
    print(f"jalan: {len(per_nama)} nama khas; {lewat_umum} ruas dilewati karena namanya terlalu umum")

    entri = []

    def tambah(nama, jenis, p, osm_ref, segmen=None, kategori=None, panjang=None):
        kel = kelurahan_untuk(p)
        if not kel:
            return False
        e = {
            "nama": nama, "jenis": jenis, "kel": kel["kelurahan_code"], "lat": round(p[0], 6), "lng": round(p[1], 6),
            "osm": osm_ref,
        }
        if segmen:
            e["segmen"] = segmen.replace("{kel}", kel["kelurahan_nama"])
        if kategori:
            e["kat"] = kategori
        if panjang:
            e["panjang"] = panjang
        a = alias_angka(nama) if jenis == "JALAN" else None
        if a:
            e["alias"] = [a]
        entri.append(e)
        return True

    for kunci, daftar in per_nama.items():
        # Satukan ruas yang bersambung / berdekatan (≤ 150 m) menjadi satu klaster.
        induk = list(range(len(daftar)))

        def cari(i):
            while induk[i] != i:
                induk[i] = induk[induk[i]]
                i = induk[i]
            return i

        ujung = [[g[0], g[-1], g[len(g) // 2]] for _, _, g in daftar]
        for i in range(len(daftar)):
            for j in range(i + 1, len(daftar)):
                if cari(i) != cari(j) and min(jarak_m(a, b) for a in ujung[i] for b in ujung[j]) <= 150:
                    induk[cari(i)] = cari(j)
        klaster = defaultdict(list)
        for i in range(len(daftar)):
            klaster[cari(i)].append(daftar[i])
        for anggota in klaster.values():
            nama = max((n for n, _, _ in anggota), key=lambda n: sum(1 for x, _, _ in anggota if x == n))
            titik = [q for _, _, g in anggota for q in g]
            panjang = round(sum(jarak_m(g[k], g[k + 1]) for _, _, g in anggota for k in range(len(g) - 1)))
            lat0 = sum(q[0] for q in titik) / len(titik)
            lng0 = sum(q[1] for q in titik) / len(titik)
            kx = math.cos(math.radians(lat0)) * 111320
            xy = [((q[1] - lng0) * kx, (q[0] - lat0) * 110540) for q in titik]
            # arah sebaran terbesar (PCA 2×2)
            sxx = sum(x * x for x, _ in xy)
            syy = sum(y * y for _, y in xy)
            sxy = sum(x * y for x, y in xy)
            sudut = 0.5 * math.atan2(2 * sxy, sxx - syy)
            proj = [x * math.cos(sudut) + y * math.sin(sudut) for x, y in xy]
            bentang = max(proj) - min(proj)
            n = max(1, math.ceil(bentang / 1000)) if bentang > 1200 else 1
            ref = f"way/{anggota[0][1]}"
            if n == 1:
                p = min(titik, key=lambda q: jarak_m(q, (lat0, lng0)))
                tambah(nama, "JALAN", p, ref, panjang=panjang)
                continue
            lo = min(proj)
            for s in range(n):
                bagian = [q for q, v in zip(titik, proj) if lo + s * bentang / n <= v <= lo + (s + 1) * bentang / n]
                if not bagian:
                    continue
                cl = sum(q[0] for q in bagian) / len(bagian)
                cg = sum(q[1] for q in bagian) / len(bagian)
                p = min(bagian, key=lambda q: jarak_m(q, (cl, cg)))
                tambah(nama, "JALAN", p, ref, segmen=f"{s + 1}/{n} {{kel}}", panjang=panjang)
    n_jalan = len(entri)
    print(f"entri jalan: {n_jalan}")

    # 3. tempat penting
    KATEGORI = [
        ("amenity", {"school": "sekolah", "kindergarten": "TK/PAUD", "college": "kampus", "university": "kampus",
                     "place_of_worship": "tempat ibadah", "hospital": "rumah sakit", "clinic": "klinik",
                     "doctors": "klinik", "marketplace": "pasar", "police": "polisi", "fire_station": "pos damkar",
                     "townhall": "kantor pemerintah", "community_centre": "balai warga", "bus_station": "terminal",
                     "library": "perpustakaan", "social_facility": "fasilitas sosial", "courthouse": "pengadilan",
                     "post_office": "kantor pos", "prison": "lapas", "fuel": "SPBU", "bank": "bank"}),
        ("shop", {"mall": "mal", "supermarket": "swalayan", "department_store": "mal"}),
        ("leisure", {"park": "taman", "stadium": "stadion", "sports_centre": "gelanggang olahraga", "pitch": "lapangan"}),
        ("tourism", {"attraction": "tempat wisata", "museum": "museum", "hotel": "hotel"}),
        ("railway", {"station": "stasiun", "halt": "stasiun"}),
        ("office", {"government": "kantor pemerintah"}),
        ("landuse", {"residential": "perumahan/kampung"}),
        ("place", {"neighbourhood": "kampung", "quarter": "kampung", "hamlet": "kampung", "suburb": "kawasan",
                   "village": "kampung", "isolated_dwelling": "kampung", "city_block": "blok"}),
        ("man_made", {"bridge": "jembatan", "pumping_station": "rumah pompa", "water_tower": "menara air"}),
        ("building", {"university": "kampus", "school": "sekolah", "hospital": "rumah sakit", "train_station": "stasiun",
                      "government": "kantor pemerintah", "government_office": "kantor pemerintah", "mosque": "tempat ibadah",
                      "church": "tempat ibadah", "temple": "tempat ibadah", "apartments": "apartemen", "public": "gedung umum",
                      "civic": "gedung umum", "college": "kampus", "kindergarten": "TK/PAUD", "stadium": "stadion",
                      "hotel": "hotel", "dormitory": "asrama"}),
    ]
    tempat = json.load(open(tempat_path, encoding="utf-8"))["elements"]
    terpakai = []  # (kunci, titik) untuk membuang ganda
    lewat = 0
    for el in tempat:
        t = el.get("tags", {})
        nama = t.get("name", "").strip()
        p = (el["center"]["lat"], el["center"]["lon"]) if "center" in el else (el.get("lat"), el.get("lon"))
        if not nama or p[0] is None:
            continue
        kat = None
        for k, peta in KATEGORI:
            if k in t and t[k] in peta:
                kat = peta[t[k]]
                break
        tok = tokenisasi(nama)
        # Nama tanpa kata khas tetap dipakai bila bernomor, mis. "SMP Negeri 12 Surabaya", "SD Negeri Wonokromo 1".
        bernomor = any(t.isdigit() for t in tok) and any(t in KATA_UMUM for t in tok)
        if not kat or not (kata_khas(tok) or bernomor) or (tok and tok[0] in {"jalan", "gang"}) or re.match(r"^(kost|kos|blok)\b", nama.lower()):
            lewat += 1
            continue
        kunci = kunci_nama(nama)
        if kunci in nama_kurasi:
            continue
        if any(k == kunci and jarak_m(q, p) < 250 for k, q in terpakai):
            continue
        if tambah(nama, "LANDMARK", p, f"{el['type']}/{el['id']}", kategori=kat):
            terpakai.append((kunci, p))
    print(f"entri tempat: {len(entri) - n_jalan} ({lewat} dilewati: kategori tidak dipakai / nama umum)")

    # 4. tulis keluaran (ringkas: kelurahan sebagai indeks ke daftar wilayah)
    kode_list = sorted({e["kel"] for e in entri} | set(poligon_kel))
    idx = {k: i for i, k in enumerate(kode_list)}
    keluar = {
        "sumber": SUMBER,
        "label_data": "CONTOH",
        "kolom": ["nama", "jenis(J/L)", "kelurahan(indeks)", "lat", "lng", "segmen", "alias", "kategori", "osm_ref", "panjang_m"],
        "kelurahan": kode_list,
        "entri": [
            [e["nama"], "J" if e["jenis"] == "JALAN" else "L", idx[e["kel"]], e["lat"], e["lng"], e.get("segmen", ""),
             e.get("alias", []), e.get("kat", ""), e["osm"], e.get("panjang", 0)]
            for e in entri
        ],
    }
    with open(f"{out_dir}/gazetteer_luas.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(keluar, f, ensure_ascii=False, separators=(",", ":"))

    def ring_out(c, tol):
        s = sederhanakan(c, tol)
        return [[round(q[0], 5), round(q[1], 5)] for q in s]

    batas = {
        "sumber": f"Batas administratif {SUMBER}; disederhanakan ±25 m",
        "label_data": "CONTOH",
        "kota": [ring_out(c, 0.0002) for c in kota.luar if len(c) > 20],
        "kelurahan": {
            kode: {"luar": [ring_out(c, 0.00025) for c in w.luar], "dalam": [ring_out(c, 0.00025) for c in w.dalam]}
            for kode, (e, w) in sorted(poligon_kel.items())
        },
    }
    with open(f"{out_dir}/batas_wilayah.json", "w", encoding="utf-8", newline="\n") as f:
        json.dump(batas, f, ensure_ascii=False, separators=(",", ":"))
    print("selesai:", len(entri), "entri")


if __name__ == "__main__":
    main()
