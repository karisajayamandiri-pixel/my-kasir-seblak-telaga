import { ManifestSettings } from '../types';

export const DEFAULT_MANIFEST_APP_NAME = 'My Telaga';
export const DEFAULT_MANIFEST_THEME_COLOR = '#D92D20';

function buildPresetIconDataUrl(bgTop: string, bgBottom: string, accentHex: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${bgTop}"/><stop offset="100%" stop-color="${bgBottom}"/></linearGradient></defs><rect width="512" height="512" rx="112" fill="url(#g)"/><rect x="34" y="34" width="444" height="444" rx="88" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="10"/><path d="M188 112c-16 26-16 46 0 72M256 96c-18 30-18 52 0 82M324 112c-16 26-16 46 0 72" fill="none" stroke="#FFFFFF" stroke-width="18" stroke-linecap="round" opacity="0.9"/><path d="M108 242h296c0 92-62 152-148 152s-148-60-148-152z" fill="#FFFFFF"/><path d="M126 242h260c-10-32-52-52-130-52s-120 20-130 52z" fill="${accentHex}"/><circle cx="198" cy="226" r="16" fill="#FFFFFF" opacity="0.9"/><circle cx="256" cy="218" r="18" fill="#FFFFFF" opacity="0.95"/><circle cx="314" cy="226" r="16" fill="#FFFFFF" opacity="0.9"/><rect x="178" y="388" width="156" height="24" rx="12" fill="#FFFFFF" opacity="0.95"/></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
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
  const rawColor = (raw?.themeColor || DEFAULT_MANIFEST_THEME_COLOR).trim().toUpperCase();
  const cleanColor = isValidHexColor(rawColor) ? rawColor : DEFAULT_MANIFEST_THEME_COLOR;

  return {
    appName: cleanName,
    iconUrl: cleanIcon,
    themeColor: cleanColor,
    updatedAt: raw?.updatedAt || '',
  };
}

let activeManifestBlobUrl: string | null = null;
let manifestSyncVersion = 0;

async function renderIconToPngDataUrl(iconSourceUrl: string, size: number): Promise<string | null> {
  const loadImage = (src: string, crossOrigin?: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const el = new Image();
      if (crossOrigin) {
        el.crossOrigin = crossOrigin;
      }
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load error'));
      el.src = src;
    });

  const drawPng = (img: HTMLImageElement): string | null => {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, size, size);
    return canvas.toDataURL('image/png');
  };

  try {
    if (iconSourceUrl.startsWith('data:')) {
      const img = await loadImage(iconSourceUrl);
      return drawPng(img);
    }

    // For external URLs (e.g. Firebase Storage), try same-origin proxy first to avoid tainted canvas
    const sameOriginProxy = `/manifest-icon-512.png?t=${Date.now()}`;
    try {
      const proxyImg = await loadImage(sameOriginProxy);
      const png = drawPng(proxyImg);
      if (png) return png;
    } catch {
      // Fallback to direct CORS fetch
    }

    const directImg = await loadImage(iconSourceUrl, 'anonymous');
    return drawPng(directImg);
  } catch {
    return null;
  }
}

export async function rasterizeSvgDataUrlToPng(svgUrl: string, size: number): Promise<string | null> {
  return renderIconToPngDataUrl(svgUrl, size);
}

/**
 * Membuat Dynamic Web App Manifest dari data Setting Manifest (appName, iconUrl dataURL/Storage, themeColor),
 * membuat Blob URL, dan mengganti <link rel="manifest"> di <head> dengan Blob URL tersebut.
 * TIDAK pernah fallback ke icon mangkok lama di public/icons/ atau /pwa-*.png,
 * dan TIDAK mengubah header atau tema di dalam aplikasi.
 */
export async function syncManifestSettingsToDocument(settings: ManifestSettings): Promise<void> {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;

  const currentVersion = ++manifestSyncVersion;
  const normalized = normalizeManifestSettings(settings);
  const origin = window.location.origin;

  // 1. Meta theme-color & iOS install metadata (di luar UI aplikasi)
  let themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (!themeMeta) {
    themeMeta = document.createElement('meta');
    themeMeta.name = 'theme-color';
    document.head.appendChild(themeMeta);
  }
  themeMeta.content = normalized.themeColor;

  const appleTitle = document.querySelector<HTMLMetaElement>('meta[name="apple-mobile-web-app-title"]');
  if (appleTitle) appleTitle.content = normalized.appName;

  // 2. Konversi icon dari Setting Manifest ke PNG dataURL (192x192 & 512x512) — tanpa fallback ke icon lama
  const sourceIcon = normalized.iconUrl || DEFAULT_MANIFEST_SETTINGS.iconUrl;
  const [png192, png512] = await Promise.all([
    renderIconToPngDataUrl(sourceIcon, 192),
    renderIconToPngDataUrl(sourceIcon, 512),
  ]);

  if (currentVersion !== manifestSyncVersion) return;

  const resolved192 = png192 || sourceIcon;
  const resolved512 = png512 || png192 || sourceIcon;
  const iconMime = resolved192.startsWith('data:image/svg+xml')
    ? 'image/svg+xml'
    : resolved192.startsWith('data:image/webp')
    ? 'image/webp'
    : resolved192.startsWith('data:image/jpeg')
    ? 'image/jpeg'
    : 'image/png';

  const appleIconLink = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (appleIconLink) {
    appleIconLink.href = resolved192;
  }

  // 3. Bangun JSON manifest dinamis & buat Blob URL baru
  const dynamicManifest = {
    id: `${origin}/`,
    name: normalized.appName,
    short_name: normalized.appName.slice(0, 24),
    description: 'Aplikasi System Kasir POS & Manajemen Multi Cabang',
    start_url: `${origin}/`,
    scope: `${origin}/`,
    display: 'standalone',
    orientation: 'portrait',
    theme_color: normalized.themeColor,
    background_color: '#FFF5F0',
    lang: 'id',
    icons: [
      {
        src: resolved192,
        sizes: '192x192',
        type: iconMime,
        purpose: 'any',
      },
      {
        src: resolved512,
        sizes: '512x512',
        type: iconMime,
        purpose: 'any',
      },
      {
        src: resolved512,
        sizes: '512x512',
        type: iconMime,
        purpose: 'maskable',
      },
    ],
  };

  const manifestBlob = new Blob([JSON.stringify(dynamicManifest)], {
    type: 'application/manifest+json',
  });
  const nextBlobUrl = URL.createObjectURL(manifestBlob);

  // 4. Ganti tag <link rel="manifest"> dengan Blob URL baru agar Chrome langsung membaca icon & nama baru
  const existingManifestLinks = document.querySelectorAll<HTMLLinkElement>('link[rel="manifest"]');
  existingManifestLinks.forEach((el) => el.remove());

  const newManifestLink = document.createElement('link');
  newManifestLink.rel = 'manifest';
  newManifestLink.href = nextBlobUrl;
  document.head.appendChild(newManifestLink);

  if (activeManifestBlobUrl) {
    const previousBlobUrl = activeManifestBlobUrl;
    window.setTimeout(() => {
      URL.revokeObjectURL(previousBlobUrl);
    }, 15000);
  }
  activeManifestBlobUrl = nextBlobUrl;
}
