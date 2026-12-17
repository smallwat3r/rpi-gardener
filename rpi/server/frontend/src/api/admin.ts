import type { AdminSettings } from '@/types';
import { requestJson } from './client';

const SETTINGS_URL = '/api/admin/settings';

export function getAdminSettings(signal?: AbortSignal): Promise<AdminSettings> {
  return requestJson<AdminSettings>(SETTINGS_URL, { signal });
}

export function updateAdminSettings(settings: AdminSettings): Promise<AdminSettings> {
  return requestJson<AdminSettings>(SETTINGS_URL, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
}
