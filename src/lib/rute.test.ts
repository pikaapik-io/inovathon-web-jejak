import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { POSKO } from '../data/bpbd';
import { bangunGraf, pohonRute, simpulTerdekat } from './rute';

const g = bangunGraf(JSON.parse(readFileSync('src/data/jaringan_jalan.json', 'utf8')));
const luas = JSON.parse(readFileSync('src/data/gazetteer_luas.json', 'utf8')) as { entri: [string, string, number, number, number][] };

describe('jaringan jalan', () => {
  test('semua alamat Surabaya bisa didatangi dan ditinggalkan dari posko', () => {
    const p = POSKO[0];
    const ke = pohonRute(g, p.lat, p.lng, 'TERCEPAT', 7, 'DARI_TITIK').detik;
    const dari = pohonRute(g, p.lat, p.lng, 'TERCEPAT', 7, 'KE_TITIK').detik;
    const putus = luas.entri.filter((e) => {
      const { simpul } = simpulTerdekat(g, e[3], e[4]);
      return !Number.isFinite(ke[simpul]) || !Number.isFinite(dari[simpul]);
    });
    expect(putus.map((e) => e[0])).toEqual([]);
  });
});
