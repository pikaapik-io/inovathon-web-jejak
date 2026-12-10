import { describe, expect, it } from 'vitest';
import { PARAMS } from '../config/params';
import { CONTOH_LAPORAN } from '../data/contohLaporan';
import { geocode, hasilDariKandidat, hasilManual } from './geocode';
import { jarakM } from './geo';
import { tokenisasi } from './teks';

describe('normalisasi teks', () => {
  it('memperluas singkatan dan memisahkan angka-satuan', () => {
    expect(tokenisasi('Banjir 30cm di Jl. A. Yani, gg 3 dkt RS')).toEqual([
      'banjir', '30', 'cm', 'di', 'jalan', 'a', 'yani', 'gang', '3', 'dekat', 'rumah', 'sakit',
    ]);
  });
});

describe('lima contoh laporan brief', () => {
  it('1. SD Negeri Kertajaya → LANDMARK, pita TINGGI', () => {
    const a = geocode(CONTOH_LAPORAN[0].teks);
    expect(a.pita).toBe('TINGGI');
    expect(a.hasil?.jenis_cocok).toBe('LANDMARK');
    expect(a.hasil?.cocok_dengan).toBe('SD Negeri Kertajaya');
    expect(a.hasil?.kelurahan_nama).toBe('Kertajaya');
    expect(a.kata_arah).toContain('depan');
  });

  it('2. Jl Raya Darmo depan RS Darmo → LANDMARK RS Darmo, pita TINGGI', () => {
    const a = geocode(CONTOH_LAPORAN[1].teks);
    expect(a.pita).toBe('TINGGI');
    expect(a.hasil?.jenis_cocok).toBe('LANDMARK');
    expect(a.hasil?.cocok_dengan).toBe('Rumah Sakit Darmo');
  });

  it('3. jl ahmad yani dekat royal → JALAN, pita SEDANG, 3 kandidat', () => {
    const a = geocode(CONTOH_LAPORAN[2].teks);
    expect(a.pita).toBe('SEDANG');
    expect(a.kandidat).toHaveLength(3);
    expect(a.kandidat.every((k) => k.jenis === 'JALAN')).toBe(true);
    expect(a.ambigu).toBe(true);
    expect(a.hasil).toBeNull();
    // petunjuk "royal" mengurutkan segmen terdekat Royal Plaza ke atas
    expect(a.kandidat[0].nama).toContain('Jagir');
    const pilih = hasilDariKandidat(a, a.kandidat[0].entri_id!);
    expect(pilih?.metode).toBe('PILIH_KANDIDAT');
  });

  it('4. gang belakang masjid deket pasar → pita RENDAH, wajib klik peta', () => {
    const a = geocode(CONTOH_LAPORAN[3].teks);
    expect(a.pita).toBe('RENDAH');
    expect(a.hasil).toBeNull();
    expect(a.kandidat).toHaveLength(0); // "gang" tidak boleh cocok dengan Kel. Gading
    const m = hasilManual(-7.2655, 112.7461);
    expect('galat' in m).toBe(false);
    if (!('galat' in m)) {
      expect(m.jenis_cocok).toBe('MANUAL');
      expect(m.keyakinan).toBe(1);
      expect(m.kelurahan_code).toMatch(/^35\.78\.\d\d\.\d{4}$/);
    }
  });

  it('5. Darmo dekat RS → sel H3 sama dengan laporan no. 2 (untuk saran gabung)', () => {
    const a2 = geocode(CONTOH_LAPORAN[1].teks);
    const a5 = geocode(CONTOH_LAPORAN[4].teks);
    expect(a5.pita).toBe('TINGGI');
    expect(a5.hasil?.h3_cell).toBe(a2.hasil?.h3_cell);
  });
});

describe('aturan tambahan', () => {
  it('menyebut kelurahan memilih segmen jalan yang benar', () => {
    const a = geocode('genangan jl ahmad yani gayungan');
    expect(a.hasil?.cocok_dengan).toContain('Gayungan');
    expect(a.pita).toBe('TINGGI');
  });

  it('kosakata kejadian ("genangan") tidak dianggap nama kelurahan (regresi Menanggal)', () => {
    const a = geocode('genangan di jl ahmad yani');
    expect(a.pita).toBe('SEDANG');
    expect(a.catatan.join(' ')).not.toContain('Kelurahan disebut');
  });

  it('cocokan terpanjang menang (Dukuh Pakis bukan Pakis; Kertajaya Indah bukan Kertajaya)', () => {
    const a = geocode('banjir di dukuh pakis');
    expect(a.kandidat[0].nama).toBe('Dukuh Pakis');
    expect(a.kandidat.some((k) => k.nama === 'Pakis')).toBe(false);
    const b = geocode('genangan di jl kertajaya indah');
    expect(b.kandidat.every((k) => k.nama.startsWith('Jalan Raya Kertajaya Indah'))).toBe(true);
  });

  it('arah mata angin sesudah nama tempat adalah bagian nama (Krembangan Utara ≠ Selatan)', () => {
    const a = geocode('banjir di krembangan utara');
    expect(a.kandidat[0].nama).toBe('Krembangan Utara');
    expect(a.kandidat.some((k) => k.nama === 'Krembangan Selatan')).toBe(false);
    expect(geocode('banjir sebelah utara pasar turi').hasil?.cocok_dengan).toBe('Pasar Turi');
  });

  it('salah ketik ringan tetap dikenali', () => {
    const a = geocode('banjir depan sdn kertajya');
    expect(a.hasil?.cocok_dengan).toBe('SD Negeri Kertajaya');
  });

  it('kata umum saja tidak cukup', () => {
    expect(geocode('banjir di pasar').pita).toBe('RENDAH');
    expect(geocode('genangan depan masjid').pita).toBe('RENDAH');
  });

  it('titik di luar BBOX ditolak', () => {
    const m = hasilManual(-7.45, 112.7);
    expect('galat' in m).toBe(true);
  });

  it('hasil TINGGI berada di dekat entri gazetteer', () => {
    const a = geocode('genangan depan rs darmo');
    expect(a.hasil).not.toBeNull();
    expect(jarakM(a.hasil!, { lat: a.kandidat[0].lat, lng: a.kandidat[0].lng })).toBeLessThan(PARAMS.GEOCODE_BENAR_M);
  });
});

describe('gazetteer seluruh kota (OSM, CONTOH)', async () => {
  const { muatGazetteerLuas } = await import('../data/gazetteerLuas');
  const { cariTempat, geocodeBerlapis, indeksSeluruhKota } = await import('./geocode');
  const luas = indeksSeluruhKota(await muatGazetteerLuas());

  it('lima contoh brief tetap memakai gazetteer kurasi', () => {
    for (const c of CONTOH_LAPORAN) expect(geocodeBerlapis(c.teks, luas).lapis).toBe('KURASI');
    expect(geocodeBerlapis(CONTOH_LAPORAN[0].teks, luas).hasil?.cocok_dengan).toBe('SD Negeri Kertajaya');
  });

  it('jalan kampung di luar daftar kurasi ditemukan, tetapi wajib dikonfirmasi operator', () => {
    const a = geocodeBerlapis('pohon tumbang jl manukan lor 4 tandes', luas);
    expect(a.lapis).toBe('SELURUH_KOTA');
    expect(a.kandidat[0].nama).toBe('Jalan Manukan Lor IV');
    expect(a.kandidat[0].kecamatan_nama).toBe('Tandes');
    expect(a.hasil).toBeNull();
  });

  it('angka biasa dibaca sebagai angka romawi nama gang, hanya bila dekat nama jalannya', () => {
    expect(geocodeBerlapis('genangan di jl dukuh kupang 25', luas).kandidat[0].nama).toBe('Jalan Dukuh Kupang XXV');
    expect(geocodeBerlapis('kebakaran rumah di gang kenjeran 2', luas).kandidat[0].kelurahan_nama).toBe('Simokerto');
  });

  it('kosakata kejadian dan kata umum tidak menjadi nama tempat lewat salah ketik', () => {
    const a = geocodeBerlapis('kebakaran di jalan kenjeran', luas);
    expect(a.kandidat.some((k) => k.nama.includes('Kemayoran') || k.nama.includes('Jagalan'))).toBe(false);
  });

  it('sekolah bernomor dan pencarian ketik-langsung', () => {
    expect(geocodeBerlapis('banjir dekat smpn 12 surabaya', luas).kandidat[0].nama).toMatch(/^SMP negeri 12 Surabaya$/i);
    expect(cariTempat('smpn 12', luas)[0].nama).toMatch(/^SMP negeri 12 Surabaya$/i);
    expect(cariTempat('tunjungan pl', luas)[0].nama).toContain('Tunjungan Plaza');
  });
});
