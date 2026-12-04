import { SplashSettings } from '../types';

export function createEmptySplashSettings(branchId = 'global'): SplashSettings {
  return {
    logo: '',
    judul: '',
    subJudul: '',
    copyright: '',
    warnaBackgroundLoading: '',
    durasi: 0,
    branchId,
    updatedAt: '',
  };
}

export function isValidSplashHexColor(value?: string): boolean {
  if (!value) return false;
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function parseSplashSettingsDoc(
  raw?: Record<string, unknown> | Partial<SplashSettings> | null,
  branchId?: string
): SplashSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;

  const logo = typeof record.logo === 'string' ? record.logo.trim() : '';
  const judul = typeof record.judul === 'string' ? record.judul : '';
  const subJudul =
    typeof record.subJudul === 'string'
      ? record.subJudul
      : typeof record.sub_judul === 'string'
      ? record.sub_judul
      : '';
  const copyright = typeof record.copyright === 'string' ? record.copyright : '';

  const rawBg =
    typeof record.warnaBackgroundLoading === 'string'
      ? record.warnaBackgroundLoading
      : typeof record.warna_background_loading === 'string'
      ? record.warna_background_loading
      : typeof record.backgroundColor === 'string'
      ? record.backgroundColor
      : '';
  const warnaBackgroundLoading = rawBg.trim();

  const rawDurasi = Number(record.durasi);
  const durasi = Number.isFinite(rawDurasi) && rawDurasi >= 0 ? rawDurasi : 0;

  const resolvedBranchId =
    typeof record.branchId === 'string' && record.branchId.trim()
      ? record.branchId.trim()
      : branchId || 'global';
  const updatedAt = typeof record.updatedAt === 'string' ? record.updatedAt : '';

  return {
    logo,
    judul,
    subJudul,
    copyright,
    warnaBackgroundLoading,
    durasi,
    branchId: resolvedBranchId,
    updatedAt,
  };
}

export function resolveSplashDurationMs(durasi?: number): number {
  const num = Number(durasi);
  if (!Number.isFinite(num) || num <= 0) return 0;
  // Support both seconds (e.g. 2.5) and milliseconds (e.g. 2500)
  return num > 30 ? Math.min(num, 15000) : Math.min(num * 1000, 15000);
}

export function getSplashBranchIdFromUrl(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const params = new URLSearchParams(window.location.search);
    const branchParam = (params.get('branch') || params.get('cabang') || '').trim();
    return branchParam || null;
  } catch {
    return null;
  }
}

export function getContrastingSplashTextColor(hexColor?: string): string {
  if (!isValidSplashHexColor(hexColor)) return '#0F172A';
  const clean = hexColor!.trim().slice(1);
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.55 ? '#FFFFFF' : '#0F172A';
}
