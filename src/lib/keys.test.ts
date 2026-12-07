import { describe, expect, it } from 'vitest';
import { buatEventId, buatLaporanId } from './keys';

const t = Date.parse('2026-12-08T16:42:00+07:00');

describe('penerbit kunci', () => {
  it('nomor pertama hari itu = 0001', () => {
    expect(buatEventId(t, [])).toBe('SBY-20261208-0001');
    expect(buatLaporanId(t, [])).toBe('LAP-20261208-0001');
  });

  it('memakai nomor tertinggi + 1, bukan jumlah + 1 (tidak bentrok dengan seed 0039–0048)', () => {
    const ada = ['SBY-20261208-0039', 'SBY-20261208-0042', 'SBY-20261208-0045', 'SBY-20261208-0047', 'SBY-20261208-0048'];
    expect(buatEventId(t, ada)).toBe('SBY-20261208-0049');
  });

  it('tanggal mengikuti WIB, bukan UTC', () => {
    const tengahMalamLewat = Date.parse('2026-12-09T00:30:00+07:00'); // masih 8 Des di UTC
    expect(buatEventId(tengahMalamLewat, ['SBY-20261208-0049'])).toBe('SBY-20261209-0001');
  });
});
