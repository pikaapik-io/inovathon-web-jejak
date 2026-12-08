// Pemeriksaan kiriman status dari sistem dinas (webhook). Dipakai simulator di Registri dan uji kasus.
// Kiriman yang tidak lolos ditolak dengan alasan yang bisa dibaca petugas, tidak diam-diam dibuang.

import { PARAMS, SEMUA_PD } from '../config/params';
import type { KodePD, Langkah } from '../types';

export interface KirimanWebhook {
  event_id?: string;
  pd?: string;
  id_internal?: string;
  langkah?: string;
  waktu?: string;
  asset_id?: string;
  petugas?: string;
}

export interface DaftarDikenal {
  eventId: (id: string) => boolean;
  asetId: (id: string) => boolean;
}

/** Kembalikan alasan penolakan, atau null bila kiriman bisa dicatat. */
export function periksaWebhook(d: KirimanWebhook, kenal: DaftarDikenal): string | null {
  if (!d.event_id || !kenal.eventId(d.event_id)) return `event_id ${d.event_id ?? '(kosong)'} tidak dikenal di Registri`;
  if (!SEMUA_PD.includes(d.pd as KodePD)) return `pd ${d.pd ?? '(kosong)'} tidak dikenal`;
  if (!PARAMS.URUTAN_LANGKAH.includes(d.langkah as Langkah)) return `langkah ${d.langkah ?? '(kosong)'} tidak dikenal`;
  if (d.waktu && !Number.isFinite(Date.parse(d.waktu))) return 'waktu tidak valid (pakai ISO 8601, contoh 2026-12-08T16:42:00+07:00)';
  if (d.asset_id && !kenal.asetId(d.asset_id)) return `asset_id ${d.asset_id} tidak dikenal`;
  return null;
}
