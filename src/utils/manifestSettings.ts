import { ManifestSettings } from '../types';

export const DEFAULT_MANIFEST_APP_NAME = 'My Telaga';
export const DEFAULT_MANIFEST_THEME_COLOR = '#EA580B';

function buildPresetIconDataUrl(bgTop: string, bgBottom: string, accentHex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${bgTop}"/><stop offset="100%" stop-color="${bgBottom}"/></linearGradient></defs><rect width="512" height="512" rx="112" fill="url(#g)"/><rect x="34" y="34" width="444" height="444" rx="88" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="10"/><path d="M188 112c-16 26-16 46 0 72M256 96c-18 30-18 52 0 82M324 112c-16 26-16 46 0 72" fill="none" stroke="#FFFFFF" stroke-width="18" stroke-linecap="round" opacity="0.9"/><path d="M108 242h296c0 92-62 152-148 152s-148-60-148-152z" fill="#FFFFFF"/><path d="M126 242h260c-10-32-52-52-130-52s-120 20-130 52z" fill="${accentHex}"/><circle cx="198" cy="226" r="16" fill="#FFFFFF" opacity="0.9"/><circle cx="256" cy="218" r="18" fill="#FFFFFF" opacity="0.95"/><circle cx="314" cy="226" r="16" fill="#FFFFFF" opacity="0.9"/><rect x="178" y="388" width="156" height="24" rx="12" fill="#FFFFFF" opacity="0.95"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function buildSolidColorIconDataUrl(bgHex: string): string {
  const cleanHex = isValidHexColor(bgHex) ? bgHex.trim().toUpperCase() : DEFAULT_MANIFEST_THEME_COLOR;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" fill="${cleanHex}"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function isSolidColorIconSvg(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean) return true;
  if (!clean.startsWith('data:image/svg+xml')) return false;
  try {
    const decoded = decodeURIComponent(clean);
    return /<rect width="512" height="512" fill="#[0-9a-fA-F]{6}"\s*\/>/.test(decoded);
  } catch {
    return false;
  }
}

export const DEFAULT_SPLASH_ICON_URL = '/splash-empty.png';

export function isEmptyOrTransparentSplashIcon(url?: string): boolean {
  const clean = (url || '').trim();
  if (!clean || clean === DEFAULT_SPLASH_ICON_URL) return true;
  return isSolidColorIconSvg(clean);
}

export interface ManifestIconPreset {
  id: string;
  label: string;
  colorHex: string;
  iconUrl: string;
}

export const MANIFEST_ICON_PRESETS: ManifestIconPreset[] = [
  {
    id: 'merah',
    label: 'Merah',
    colorHex: '#D92D20',
    iconUrl: buildPresetIconDataUrl('#EF4444', '#B91C1C', '#FDE68A'),
  },
  {
    id: 'oranye',
    label: 'Oranye',
    colorHex: '#EA580C',
    iconUrl: buildPresetIconDataUrl('#F97316', '#C2410C', '#FEF3C7'),
  },
  {
    id: 'hitam',
    label: 'Hitam',
    colorHex: '#0F172A',
    iconUrl: buildPresetIconDataUrl('#1E293B', '#020617', '#F59E0B'),
  },
  {
    id: 'hijau',
    label: 'Hijau',
    colorHex: '#059669',
    iconUrl: buildPresetIconDataUrl('#10B981', '#047857', '#FEF08A'),
  },
  {
    id: 'biru',
    label: 'Biru',
    colorHex: '#0284C7',
    iconUrl: buildPresetIconDataUrl('#38BDF8', '#0369A1', '#FDE68A'),
  },
  {
    id: 'ungu',
    label: 'Ungu',
    colorHex: '#7C3AED',
    iconUrl: buildPresetIconDataUrl('#8B5CF6', '#5B21B6', '#FDE68A'),
  },
];

export const MANIFEST_THEME_COLOR_PRESETS: { label: string; hex: string }[] = [
  { label: 'Oranye Polos', hex: '#EA580B' },
  { label: 'Merah', hex: '#D92D20' },
  { label: 'Oranye', hex: '#EA580C' },
  { label: 'Hitam', hex: '#0F172A' },
  { label: 'Hijau', hex: '#059669' },
  { label: 'Biru', hex: '#0284C7' },
  { label: 'Ungu', hex: '#7C3AED' },
];

export const DEFAULT_MANIFEST_SETTINGS: ManifestSettings = {
  appName: DEFAULT_MANIFEST_APP_NAME,
  iconUrl: MANIFEST_ICON_PRESETS[0].iconUrl,
  splashIconUrl: DEFAULT_SPLASH_ICON_URL,
  themeColor: DEFAULT_MANIFEST_THEME_COLOR,
  updatedAt: '',
};

export function isValidHexColor(value?: string): boolean {
  if (!value) return false;
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeManifestSettings(
  raw?: Partial<ManifestSettings> | null
): ManifestSettings {
  const cleanName = (raw?.appName || DEFAULT_MANIFEST_APP_NAME).trim() || DEFAULT_MANIFEST_APP_NAME;
  const cleanIcon = (raw?.iconUrl || DEFAULT_MANIFEST_SETTINGS.iconUrl).trim() || DEFAULT_MANIFEST_SETTINGS.iconUrl;
  const rawSplash = (raw?.splashIconUrl || '').trim();
  const cleanSplashIcon =
    !rawSplash || rawSplash === DEFAULT_SPLASH_ICON_URL || isSolidColorIconSvg(rawSplash)
      ? DEFAULT_SPLASH_ICON_URL
      : rawSplash;
  const rawColor = (raw?.themeColor || DEFAULT_MANIFEST_THEME_COLOR).trim().toUpperCase();
  const cleanColor = isValidHexColor(rawColor) ? rawColor : DEFAULT_MANIFEST_THEME_COLOR;

  return {
    appName: cleanName,
    iconUrl: cleanIcon,
    splashIconUrl: cleanSplashIcon,
    themeColor: cleanColor,
    updatedAt: raw?.updatedAt || '',
  };
}

export async function rasterizeSvgDataUrlToPng(svgUrl: string, size: number): Promise<string | null> {
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('SVG load error'));
      el.src = svgUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, size, size);
    ctx.drawImage(img, 0, 0, size, size);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export function isDefaultMerahManifestIcon(iconUrl?: string): boolean {
  const clean = (iconUrl || '').trim();
  if (!clean) return true;
  if (clean === DEFAULT_MANIFEST_SETTINGS.iconUrl) return true;
  if (clean.startsWith('/pwa-')) return true;
  return false;
}

/**
 * Menjaga tag <link rel="manifest"> selalu mengarah ke API dinamis /api/manifest
 * serta memisahkan icon Home Screen (role=home) dan icon Splash Screen (role=splash).
 */
export function syncManifestSettingsToDocument(
  settings: ManifestSettings,
  splashBranchId?: string | null,
  skipThemeMetaUpdate = false
): void {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const normalized = normalizeManifestSettings(settings);

  // 1. Meta theme-color & iOS install metadata
  if (!skipThemeMetaUpdate) {
    let themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.name = 'theme-color';
      document.head.appendChild(themeMeta);
    }
    themeMeta.content = normalized.themeColor || DEFAULT_MANIFEST_THEME_COLOR;
  }

  const appleTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
  if (appleTitle) appleTitle.content = normalized.appName;

  const versionQuery = normalized.updatedAt ? `&v=${encodeURIComponent(normalized.updatedAt)}` : '';
  const homeIconHref = `/api/manifest-icon?role=home&size=512${versionQuery}`;
  const splashStartupHref = isEmptyOrTransparentSplashIcon(normalized.splashIconUrl)
    ? DEFAULT_SPLASH_ICON_URL
    : `/api/manifest-icon?role=splash&size=512${versionQuery}`;

  const appleIconLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (appleIconLink && appleIconLink.getAttribute('href') !== homeIconHref) {
    appleIconLink.setAttribute('href', homeIconHref);
  }

  const faviconLink = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (faviconLink && faviconLink.getAttribute('href') !== homeIconHref) {
    faviconLink.setAttribute('href', homeIconHref);
  }

  let appleStartupLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-startup-image"]');
  if (!appleStartupLink) {
    appleStartupLink = document.createElement('link');
    appleStartupLink.rel = 'apple-touch-startup-image';
    appleStartupLink.href = splashStartupHref;
    document.head.appendChild(appleStartupLink);
  } else if (appleStartupLink.getAttribute('href') !== splashStartupHref) {
    appleStartupLink.setAttribute('href', splashStartupHref);
  }

  // 2. Pastikan <link rel="manifest"> selalu menunjuk ke /api/manifest (dengan ?branch jika cabang spesifik)
  const cleanBranch = (splashBranchId || '').trim();
  const targetHref =
    cleanBranch && cleanBranch !== 'global'
      ? `/api/manifest?branch=${encodeURIComponent(cleanBranch)}`
      : '/api/manifest';
  let manifestLink = document.querySelector<HTMLLinkElement>('link[rel="manifest"]');
  if (!manifestLink) {
    manifestLink = document.createElement('link');
    manifestLink.rel = 'manifest';
    manifestLink.href = targetHref;
    document.head.appendChild(manifestLink);
  } else if (manifestLink.getAttribute('href') !== targetHref) {
    manifestLink.setAttribute('href', targetHref);
  }
}
