// Ikon SVG per jenis kejadian (grid 24px, garis 2px). Dipakai di penanda peta (string HTML)
// dan di panel React, supaya simbol di peta dan di daftar selalu sama.

export const IKON_JENIS: Record<string, string> = {
  // gelombang air
  GENANGAN: 'M2 12c2-2 4-2 6 0s4 2 6 0 4-2 6 0M2 17c2-2 4-2 6 0s4 2 6 0 4-2 6 0',
  // rumah terendam
  BANJIR: 'M4 11 12 4l8 7M6 9.5V14M18 9.5V14M2 18c2-1.6 4-1.6 6 0s4 1.6 6 0 4-1.6 6 0',
  // api
  KEBAKARAN: 'M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2.2-4.6.2 1.6 1 2.6 2 3 0-3.2-.6-5.6.8-8.4z',
  // api di rumput
  KEBAKARAN_LAHAN: 'M12 4c.8 2.8 4 4.4 4 8a4 4 0 0 1-8 0c0-1.8.8-2.9 1.8-3.7.2 1.3.8 2.1 1.6 2.4 0-2.6-.5-4.5.6-6.7zM3 20l2-3 2 3 2-3 2 3 2-3 2 3 2-3 2 3 2-3',
  // pohon miring
  POHON_TUMBANG: 'M5 19 19 9M14 5.5a4 4 0 0 1 5.5 5.5L17 13.5 10.5 7zM3 21h18',
  // rumah retak
  RUMAH_RUSAK: 'M3 11 12 3l9 8M5 9.5V20h14V9.5M12 9l-2 4 3 2-2 5',
  // mobil benturan
  KECELAKAAN: 'M5 16V12l2-4h7l2 4v4zM5 16h11M7.5 18.5h.01M13.5 18.5h.01M18 4l1.5 2.5M21 8.5l-2.6.4M19.5 12l-1.6-1',
  // salib medis
  DARURAT_MEDIS: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
};

const CADANGAN = 'M12 7v6M12 17h.01M10.3 3.9 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z';

export function jalurIkon(jenis: string): string {
  return IKON_JENIS[jenis] ?? CADANGAN;
}

/** SVG sebagai string HTML untuk penanda MapLibre. */
export function svgIkon(jenis: string, ukuran = 14, tebal = 2.2): string {
  return `<svg width="${ukuran}" height="${ukuran}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${tebal}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${jalurIkon(jenis)}"/></svg>`;
}
