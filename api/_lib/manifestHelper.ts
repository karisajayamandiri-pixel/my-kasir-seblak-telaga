import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

export interface ManifestSettingsDoc {
  appName: string;
  iconUrl: string;
  splashIconUrl: string;
  themeColor: string;
  updatedAt: string;
}

export interface MinimalRequest {
  query?: Record<string, string | string[] | undefined>;
  path?: string;
  url?: string;
}

export interface MinimalResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => MinimalResponse;
  send: (body: string | Buffer) => void;
  json?: (body: unknown) => void;
  end: () => void;
}

const DEFAULT_MANIFEST_APP_NAME = 'My Telaga';
const DEFAULT_MANIFEST_THEME_COLOR = '#EA580B';
const DEFAULT_MERAH_SVG_MARKER = 'stop-color="#EF4444"';
const DEFAULT_EMPTY_SPLASH_ICON_URL = '/splash-empty.png';

function resolveProjectRootFile(relativePath: string): string | null {
  const candidates = [
    path.join(process.cwd(), relativePath),
    path.resolve(__dirname, '..', '..', relativePath),
    path.resolve(__dirname, '..', relativePath),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function loadFirebaseConfig(): FirebaseClientConfig {
  const configPath = resolveProjectRootFile('firebase-applet-config.json');
  if (!configPath) {
    throw new Error('firebase-applet-config.json tidak ditemukan');
  }
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw) as FirebaseClientConfig;
}

let cachedFirebaseConfig: FirebaseClientConfig | null = null;
function getFirebaseConfig(): FirebaseClientConfig {
  if (!cachedFirebaseConfig) {
    cachedFirebaseConfig = loadFirebaseConfig();
  }
  return cachedFirebaseConfig;
}

function isValidHexColor(value?: string): boolean {
  if (!value) return false;
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeManifestDoc(raw?: Partial<ManifestSettingsDoc> | null): ManifestSettingsDoc {
  const appName = (raw?.appName || DEFAULT_MANIFEST_APP_NAME).trim() || DEFAULT_MANIFEST_APP_NAME;
  const iconUrl = (raw?.iconUrl || '').trim();
  const rawSplash = (raw?.splashIconUrl || '').trim();
  const splashIconUrl =
    !rawSplash || rawSplash === DEFAULT_EMPTY_SPLASH_ICON_URL || extractSolidColorHexFromSvg(rawSplash)
      ? DEFAULT_EMPTY_SPLASH_ICON_URL
      : rawSplash;
  const rawColor = (raw?.themeColor || DEFAULT_MANIFEST_THEME_COLOR).trim().toUpperCase();
  const themeColor = isValidHexColor(rawColor) ? rawColor : DEFAULT_MANIFEST_THEME_COLOR;
  const updatedAt = (raw?.updatedAt || '').trim();
  return { appName, iconUrl, splashIconUrl, themeColor, updatedAt };
}

function computeShortHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function isDefaultPresetSvgOrEmpty(iconUrl: string): boolean {
  if (!iconUrl) return true;
  if (iconUrl.startsWith('/pwa-') || iconUrl.startsWith('/manifest-icon-')) return true;
  if (iconUrl.startsWith('data:image/svg+xml')) {
    try {
      const decoded = decodeURIComponent(iconUrl);
      return decoded.includes(DEFAULT_MERAH_SVG_MARKER) && decoded.includes('#B91C1C');
    } catch {
      return false;
    }
  }
  return false;
}

function extractSolidColorHexFromSvg(iconUrl: string): string | null {
  if (!iconUrl) return DEFAULT_MANIFEST_THEME_COLOR;
  if (iconUrl.startsWith('data:image/svg+xml')) {
    try {
      const decoded = decodeURIComponent(iconUrl);
      const match = decoded.match(/<rect width="512" height="512" fill="(#[0-9a-fA-F]{6})"\s*\/>/);
      return match ? match[1].toUpperCase() : null;
    } catch {
      return null;
    }
  }
  return null;
}

function isEmptySplashIcon(splashUrl?: string): boolean {
  const clean = (splashUrl || '').trim();
  if (!clean || clean === DEFAULT_EMPTY_SPLASH_ICON_URL) return true;
  return Boolean(extractSolidColorHexFromSvg(clean));
}

interface FirestoreRestDoc {
  fields?: {
    appName?: { stringValue?: string };
    iconUrl?: { stringValue?: string };
    splashIconUrl?: { stringValue?: string };
    themeColor?: { stringValue?: string };
    updatedAt?: { stringValue?: string };
  };
}

interface FirestoreSplashRestDoc {
  fields?: {
    warnaBackgroundLoading?: { stringValue?: string };
    warna_background_loading?: { stringValue?: string };
    backgroundColor?: { stringValue?: string };
  };
}

let cachedManifest: { data: ManifestSettingsDoc; fetchedAt: number } | null = null;
const cachedSplashBgMap = new Map<string, { color: string | null; fetchedAt: number }>();
const iconPngCache = new Map<string, Buffer>();
const solidIconPngCache = new Map<string, Buffer>();
const emptyIconPngCache = new Map<number, Buffer>();
const CACHE_TTL_MS = 1000;

export function clearManifestCache() {
  cachedManifest = null;
  cachedSplashBgMap.clear();
  iconPngCache.clear();
  solidIconPngCache.clear();
  emptyIconPngCache.clear();
}

export async function getLiveManifestSettings(forceRefresh = false): Promise<ManifestSettingsDoc> {
  const now = Date.now();
  if (!forceRefresh && cachedManifest && now - cachedManifest.fetchedAt < CACHE_TTL_MS) {
    return cachedManifest.data;
  }

  const firebaseConfig = getFirebaseConfig();
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(
    databaseId
  )}/documents/settings/manifest?key=${encodeURIComponent(firebaseConfig.apiKey)}`;

  try {
    const resp = await fetch(url, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    });

    if (resp.status === 404) {
      const defaults = normalizeManifestDoc(null);
      cachedManifest = { data: defaults, fetchedAt: now };
      return defaults;
    }

    if (!resp.ok) {
      throw new Error(`Firestore HTTP ${resp.status}`);
    }

    const doc = (await resp.json()) as FirestoreRestDoc;
    const normalized = normalizeManifestDoc({
      appName: doc.fields?.appName?.stringValue,
      iconUrl: doc.fields?.iconUrl?.stringValue,
      splashIconUrl: doc.fields?.splashIconUrl?.stringValue,
      themeColor: doc.fields?.themeColor?.stringValue,
      updatedAt: doc.fields?.updatedAt?.stringValue,
    });
    cachedManifest = { data: normalized, fetchedAt: now };
    return normalized;
  } catch (err) {
    if (cachedManifest) {
      return cachedManifest.data;
    }
    console.warn('Fallback manifest settings digunakan karena gagal membaca Firestore:', err);
    return normalizeManifestDoc(null);
  }
}

function extractSplashBgFromDoc(doc?: FirestoreSplashRestDoc | null): string | null {
  const raw =
    doc?.fields?.warnaBackgroundLoading?.stringValue ||
    doc?.fields?.warna_background_loading?.stringValue ||
    doc?.fields?.backgroundColor?.stringValue ||
    '';
  const normalized = raw.trim().toUpperCase();
  return isValidHexColor(normalized) ? normalized : null;
}

export async function getLiveSplashBackgroundColor(
  branchId?: string | null,
  forceRefresh = false
): Promise<string | null> {
  const cleanBranch = (branchId || '').trim();
  const cacheKey = cleanBranch && cleanBranch !== 'global' ? cleanBranch : 'global';
  const now = Date.now();
  const cached = cachedSplashBgMap.get(cacheKey);
  if (!forceRefresh && cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.color;
  }

  const firebaseConfig = getFirebaseConfig();
  const databaseId = firebaseConfig.firestoreDatabaseId || '(default)';
  const baseDocUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(databaseId)}/documents`;

  const fetchDocColor = async (docPath: string): Promise<string | null> => {
    const resp = await fetch(`${baseDocUrl}/${docPath}?key=${encodeURIComponent(firebaseConfig.apiKey)}`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4000),
    });
    if (!resp.ok) return null;
    const doc = (await resp.json()) as FirestoreSplashRestDoc;
    return extractSplashBgFromDoc(doc);
  };

  try {
    let color: string | null = null;
    if (cleanBranch && cleanBranch !== 'global') {
      color = await fetchDocColor(`settings/${encodeURIComponent(cleanBranch)}/splash/default`);
      if (!color) {
        const listResp = await fetch(
          `${baseDocUrl}/settings/${encodeURIComponent(cleanBranch)}/splash?key=${encodeURIComponent(
            firebaseConfig.apiKey
          )}`,
          {
            method: 'GET',
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(4000),
          }
        );
        if (listResp.ok) {
          const listJson = (await listResp.json()) as { documents?: FirestoreSplashRestDoc[] };
          const firstDoc = listJson.documents?.[0];
          color = extractSplashBgFromDoc(firstDoc);
        }
      }
    }

    if (!color) {
      color = await fetchDocColor('settings/splash');
    }

    cachedSplashBgMap.set(cacheKey, { color, fetchedAt: now });
    return color;
  } catch (err) {
    if (cached) return cached.color;
    console.warn('Gagal membaca warna background splash dari Firestore:', err);
    return null;
  }
}

export function buildDynamicManifestJson(
  settings: ManifestSettingsDoc,
  _splashBackgroundColor?: string | null
) {
  const resolvedThemeColor = isValidHexColor(settings.themeColor)
    ? settings.themeColor.toUpperCase()
    : DEFAULT_MANIFEST_THEME_COLOR;

  const homeVersionToken = encodeURIComponent(
    `${resolvedThemeColor.slice(1)}-${
      settings.updatedAt || (settings.iconUrl ? computeShortHash(settings.iconUrl) : 'home-default')
    }`
  );
  const useEmptySplash = isEmptySplashIcon(settings.splashIconUrl);
  const splashVersionToken = encodeURIComponent(
    settings.updatedAt || computeShortHash(settings.splashIconUrl)
  );

  // 1. Home Screen Icon (512x512, solid background, purpose: "maskable")
  // 2. Splash Screen Icon (/splash-empty.png 512x512 100% transparent, purpose: "any" -> plain background_color)
  const icons = [
    {
      src: `/api/manifest-icon?role=home&size=512&v=${homeVersionToken}`,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'maskable',
    },
    {
      src: useEmptySplash
        ? DEFAULT_EMPTY_SPLASH_ICON_URL
        : `/api/manifest-icon?role=splash&size=512&v=${splashVersionToken}`,
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    },
  ];

  return {
    id: '/',
    name: settings.appName,
    short_name: settings.appName.slice(0, 24),
    description: 'Aplikasi System Kasir POS & Manajemen Multi Cabang',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: resolvedThemeColor,
    theme_color: resolvedThemeColor,
    lang: 'id',
    icons,
  };
}

function decodeDataUrl(dataUrl: string): Buffer | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const isBase64 = /;base64$/i.test(header);
  return isBase64
    ? Buffer.from(payload, 'base64')
    : Buffer.from(decodeURIComponent(payload), 'utf8');
}

export async function resolveIconUrlToPngBuffer(
  sourceUrl: string,
  size: 192 | 512,
  maskable = false,
  backgroundHex = DEFAULT_MANIFEST_THEME_COLOR,
  versionKey = ''
): Promise<Buffer | null> {
  const cacheKey = `${versionKey}:${computeShortHash(sourceUrl)}:${size}:${maskable ? 'm' : 'a'}`;
  const cached = iconPngCache.get(cacheKey);
  if (cached) return cached;

  let rawBuffer: Buffer | null = null;
  if (sourceUrl.startsWith('data:')) {
    rawBuffer = decodeDataUrl(sourceUrl);
  } else if (sourceUrl.startsWith('http://') || sourceUrl.startsWith('https://')) {
    const upstream = await fetch(sourceUrl, {
      signal: AbortSignal.timeout(5000),
    });
    if (!upstream.ok) {
      throw new Error(`Icon upstream HTTP ${upstream.status}`);
    }
    rawBuffer = Buffer.from(await upstream.arrayBuffer());
  }

  if (!rawBuffer || rawBuffer.length === 0) return null;

  let pngBuffer: Buffer;
  if (maskable) {
    const innerSize = Math.round(size * 0.8);
    const inner = await sharp(rawBuffer)
      .resize(innerSize, innerSize, { fit: 'contain' })
      .png()
      .toBuffer();
    pngBuffer = await sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background: hexToRgbChannels(backgroundHex || DEFAULT_MANIFEST_THEME_COLOR),
      },
    })
      .composite([{ input: inner, gravity: 'center' }])
      .png()
      .toBuffer();
  } else {
    pngBuffer = await sharp(rawBuffer)
      .resize(size, size, { fit: 'cover' })
      .png()
      .toBuffer();
  }

  if (iconPngCache.size > 40) {
    iconPngCache.clear();
  }
  iconPngCache.set(cacheKey, pngBuffer);
  return pngBuffer;
}

function hexToRgbChannels(hex: string): { r: number; g: number; b: number; alpha: number } {
  const clean = isValidHexColor(hex) ? hex.trim().slice(1) : 'EA580B';
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16),
    alpha: 1,
  };
}

async function getSolidColorPngBuffer(
  size: 192 | 512,
  hex = DEFAULT_MANIFEST_THEME_COLOR
): Promise<Buffer> {
  const cleanHex = isValidHexColor(hex) ? hex.trim().toUpperCase() : DEFAULT_MANIFEST_THEME_COLOR;
  const cacheKey = `${size}:${cleanHex}`;
  const existing = solidIconPngCache.get(cacheKey);
  if (existing) return existing;
  const buf = await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: hexToRgbChannels(cleanHex),
    },
  })
    .png()
    .toBuffer();
  solidIconPngCache.set(cacheKey, buf);
  return buf;
}

async function getTransparentEmptyPngBuffer(size: 192 | 512): Promise<Buffer> {
  const existing = emptyIconPngCache.get(size);
  if (existing) return existing;
  const buf = await sharp({
    create: {
      width: size,
      height: size,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .png()
    .toBuffer();
  emptyIconPngCache.set(size, buf);
  return buf;
}

export async function serveDynamicManifest(
  res: MinimalResponse,
  forceRefresh = true,
  branchId?: string | null
): Promise<void> {
  const [settings, splashBg] = await Promise.all([
    getLiveManifestSettings(forceRefresh),
    getLiveSplashBackgroundColor(branchId, forceRefresh),
  ]);
  const manifest = buildDynamicManifestJson(settings, splashBg);

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.status(200).send(JSON.stringify(manifest, null, 2));
}

export async function resolveBootSplashHtmlMetadata(
  branchId?: string | null
): Promise<{ splashBgColor: string; themeColor: string }> {
  try {
    const [splashBg, manifest] = await Promise.all([
      getLiveSplashBackgroundColor(branchId, true),
      getLiveManifestSettings(false),
    ]);
    const safeManifestTheme = isValidHexColor(manifest.themeColor)
      ? manifest.themeColor.toUpperCase()
      : '#FFFFFF';
    const resolvedBg =
      splashBg && isValidHexColor(splashBg) ? splashBg.toUpperCase() : safeManifestTheme;
    return {
      splashBgColor: resolvedBg,
      themeColor: resolvedBg,
    };
  } catch {
    return {
      splashBgColor: '#FFFFFF',
      themeColor: '#FFFFFF',
    };
  }
}

export function injectBootSplashColorIntoHtml(
  html: string,
  splashBgColor: string,
  themeColor: string
): string {
  const safeBg = isValidHexColor(splashBgColor) ? splashBgColor.trim().toUpperCase() : '#FFFFFF';
  const safeTheme = isValidHexColor(themeColor) ? themeColor.trim().toUpperCase() : safeBg;

  let output = html.replace(
    /<meta\s+name=["']theme-color["']\s+content=["'][^"']*["']\s*\/?>/i,
    `<meta name="theme-color" content="${safeTheme}" />`
  );
  output = output.replace(/\/\*__BOOT_SPLASH_BG__\*\/#[0-9a-fA-F]{6}/g, safeBg);
  output = output.replace(
    /window\.__SERVER_BOOT_SPLASH_BG__\s*=\s*["'][^"']*["']/g,
    `window.__SERVER_BOOT_SPLASH_BG__="${safeBg}"`
  );
  return output;
}

export async function serveDynamicManifestIcon(req: MinimalRequest, res: MinimalResponse): Promise<void> {
  const sizeParam = Array.isArray(req.query?.size) ? req.query?.size[0] : req.query?.size;
  const roleParamRaw = Array.isArray(req.query?.role) ? req.query?.role[0] : req.query?.role;
  const reqPath = req.path || req.url || '';
  const size: 192 | 512 = sizeParam === '192' || reqPath.includes('192') ? 192 : 512;

  const inferredRole =
    roleParamRaw === 'home' || roleParamRaw === 'splash'
      ? roleParamRaw
      : reqPath.includes('apple-touch-icon') || reqPath.includes('192') || reqPath.includes('maskable')
      ? 'home'
      : 'splash';

  const settings = await getLiveManifestSettings(true);

  if (inferredRole === 'splash') {
    const splashSource = settings.splashIconUrl || DEFAULT_EMPTY_SPLASH_ICON_URL;
    if (!isEmptySplashIcon(splashSource) && !splashSource.startsWith('/')) {
      try {
        const customSplashBuf = await resolveIconUrlToPngBuffer(
          splashSource,
          size,
          false,
          settings.themeColor || DEFAULT_MANIFEST_THEME_COLOR,
          `splash:${settings.updatedAt}`
        );
        if (customSplashBuf && customSplashBuf.length > 0) {
          res.setHeader('Content-Type', 'image/png');
          res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
          res.status(200).send(customSplashBuf);
          return;
        }
      } catch (err) {
        console.warn('Gagal merender splash icon kustom, fallback ke splash-empty.png:', err);
      }
    }

    try {
      const emptyBuf = await getTransparentEmptyPngBuffer(size);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.status(200).send(emptyBuf);
      return;
    } catch {
      const targetFile =
        resolveProjectRootFile(path.join('public', 'splash-empty.png')) ||
        resolveProjectRootFile(path.join('dist', 'splash-empty.png'));
      if (targetFile && fs.existsSync(targetFile)) {
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        res.status(200).send(fs.readFileSync(targetFile));
        return;
      }
      res.status(404).end();
      return;
    }
  }

  // role === 'home' -> Icon Home Screen 512x512 maskable dengan latar belakang warna solid
  const useSolidMaskBg = true;
  const solidBgHex = settings.themeColor || DEFAULT_MANIFEST_THEME_COLOR;
  const homeSource = settings.iconUrl;
  if (homeSource && !homeSource.startsWith('/pwa-') && !homeSource.startsWith('/manifest-icon-')) {
    try {
      const homeBuf = await resolveIconUrlToPngBuffer(
        homeSource,
        size,
        useSolidMaskBg,
        solidBgHex,
        `home:${solidBgHex}:${settings.updatedAt}`
      );
      if (homeBuf && homeBuf.length > 0) {
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
        res.status(200).send(homeBuf);
        return;
      }
    } catch (err) {
      console.warn('Gagal mengonversi icon Home Screen menjadi PNG:', err);
    }
  }

  const solidFallback = await getSolidColorPngBuffer(size, solidBgHex).catch(() => null);
  if (solidFallback) {
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.status(200).send(solidFallback);
    return;
  }

  res.status(404).end();
}
