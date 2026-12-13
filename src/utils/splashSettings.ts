import { SplashSettings } from '../types';
import firebaseConfig from '../../firebase-applet-config.json';

export const BOOT_SPLASH_BG_DEFAULT = '#FFFFFF';
export const BOOT_SPLASH_MAX_MS = 2500;
const SPLASH_BG_CACHE_KEY = 'seblak_splash_bg_cache';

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

export function getCachedBootSplashBg(branchId?: string | null): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(SPLASH_BG_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    const cleanBranch = (branchId || '').trim() || 'global';
    if (isValidSplashHexColor(map[cleanBranch])) {
      return map[cleanBranch].trim().toUpperCase();
    }
    if (cleanBranch !== 'global' && isValidSplashHexColor(map.global)) {
      return map.global.trim().toUpperCase();
    }
    return null;
  } catch {
    return null;
  }
}

export function setCachedBootSplashBg(
  branchId?: string | null,
  hexColor?: string | null
): void {
  if (typeof window === 'undefined') return;
  try {
    const cleanBranch = (branchId || '').trim() || 'global';
    const raw = window.localStorage.getItem(SPLASH_BG_CACHE_KEY);
    const map: Record<string, string> = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    if (isValidSplashHexColor(hexColor || '')) {
      map[cleanBranch] = hexColor!.trim().toUpperCase();
    } else {
      delete map[cleanBranch];
    }
    window.localStorage.setItem(SPLASH_BG_CACHE_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export function getInitialBootSplashBg(
  branchId?: string | null,
  manifestThemeColor?: string | null
): string {
  if (typeof window !== 'undefined') {
    const serverInjected = (window as Window & { __SERVER_BOOT_SPLASH_BG__?: string })
      .__SERVER_BOOT_SPLASH_BG__;
    if (isValidSplashHexColor(serverInjected)) {
      return serverInjected!.trim().toUpperCase();
    }
  }
  const cached = getCachedBootSplashBg(branchId);
  if (cached) return cached;
  if (isValidSplashHexColor(manifestThemeColor || '')) {
    return manifestThemeColor!.trim().toUpperCase();
  }
  return BOOT_SPLASH_BG_DEFAULT;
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

interface FirestoreRestValue {
  stringValue?: string;
  integerValue?: string | number;
  doubleValue?: number;
}

interface FirestoreRestDocument {
  fields?: Record<string, FirestoreRestValue>;
}

function parseFirestoreRestSplashDoc(
  docJson: FirestoreRestDocument | null | undefined,
  branchId: string
): SplashSettings | null {
  const f = docJson?.fields;
  if (!f) return null;

  const str = (key: string) => f[key]?.stringValue;
  const durField = f.durasi;
  const parsedDurasi =
    durField?.doubleValue !== undefined
      ? Number(durField.doubleValue)
      : durField?.integerValue !== undefined
      ? Number(durField.integerValue)
      : durField?.stringValue !== undefined
      ? Number(durField.stringValue)
      : 0;

  return parseSplashSettingsDoc(
    {
      logo: str('logo') || '',
      judul: str('judul') || '',
      subJudul: str('subJudul') ?? str('sub_judul') ?? '',
      copyright: str('copyright') || '',
      warnaBackgroundLoading:
        str('warnaBackgroundLoading') ?? str('warna_background_loading') ?? str('backgroundColor') ?? '',
      durasi: Number.isFinite(parsedDurasi) ? parsedDurasi : 0,
      branchId: str('branchId') || branchId,
      updatedAt: str('updatedAt') || '',
    },
    branchId
  );
}

/**
 * Reads splash settings directly over Firestore REST (~100-250ms) so the boot
 * splash screen renders live Firestore content immediately without queueing
 * behind Firestore SDK long-polling startup streams.
 */
export async function fetchEffectiveSplashViaRest(
  branchId?: string | null,
  timeoutMs = 1500
): Promise<SplashSettings | null> {
  if (typeof fetch === 'undefined' || !firebaseConfig?.projectId || !firebaseConfig?.apiKey) {
    return null;
  }

  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;
  const keyParam = `?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

  const fetchDoc = async (docPath: string, targetBranchId: string): Promise<SplashSettings | null> => {
    try {
      const resp = await fetch(`${baseUrl}/${docPath}${keyParam}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal:
          typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal
            ? AbortSignal.timeout(timeoutMs)
            : undefined,
      });
      if (!resp.ok) return null;
      const json = (await resp.json()) as FirestoreRestDocument;
      return parseFirestoreRestSplashDoc(json, targetBranchId);
    } catch {
      return null;
    }
  };

  const cleanBranch = (branchId || '').trim();
  const isSpecificBranch = Boolean(cleanBranch && cleanBranch !== 'global');

  if (!isSpecificBranch) {
    return fetchDoc('settings/splash', 'global');
  }

  const [branchDoc, globalDoc] = await Promise.all([
    fetchDoc(`settings/${encodeURIComponent(cleanBranch)}/splash/default`, cleanBranch),
    fetchDoc('settings/splash', 'global'),
  ]);
  return branchDoc || globalDoc;
}
