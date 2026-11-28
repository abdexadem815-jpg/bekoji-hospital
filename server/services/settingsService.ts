import { getDb } from '../db/adapter.ts';
import type { SystemSettings } from '../../shared/types.ts';

const DEFAULT_SETTINGS: SystemSettings = {
  hospital_name: 'Bekoji Primary Hospital',
  hospital_location: 'Bekoji, Arsi Zone, Oromia, Ethiopia',
  clinic_open_time: '08:00',
  clinic_close_time: '17:00',
  lunch_break_start: '12:30',
  lunch_break_end: '13:30',
  default_slot_minutes: '20',
  allow_past_appointments: 'false',
  date_format: 'YYYY-MM-DD',
  time_format: '12h',
  calendar_system: 'gregorian',
};

export async function getSystemSettings(): Promise<SystemSettings> {
  const db = getDb();
  const rows = await db.query<{ setting_key: string; setting_value: string }>(
    'SELECT setting_key, setting_value FROM system_settings'
  );

  const merged: Record<string, string> = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    merged[row.setting_key] = row.setting_value;
  }
  return merged as unknown as SystemSettings;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-');
}

export function getNowIsoDateTime(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}
