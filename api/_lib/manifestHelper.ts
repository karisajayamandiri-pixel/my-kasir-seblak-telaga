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
  const rawColor = (raw?.themeColor || DEFAULT_MANIFEST_THEME_COLOR).trim().toUpperCase();
  const themeColor = isValidHexColor(rawColor) ? rawColor : DEFAULT_MANIFEST_THEME_COLOR;
  const updatedAt = (raw?.updatedAt || '').trim();
  return { appName, iconUrl, themeColor, updatedAt };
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

interface FirestoreRestDoc {
  fields?: {
    appName?: { stringValue?: string };
    iconUrl?: { stringValue?: string };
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
const CACHE_TTL_MS = 1000;

export function clearManifestCache() {
  cachedManifest = null;
  cachedSplashBgMap.clear();
  iconPngCache.clear();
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
  splashBackgroundColor?: string | null
) {
  const hasCustomIcon = Boolean(settings.iconUrl) && !isDefaultPresetSvgOrEmpty(settings.iconUrl);
  const versionToken = encodeURIComponent(
    settings.updatedAt || (settings.iconUrl ? computeShortHash(settings.iconUrl) : 'default')
  );

  const icons = hasCustomIcon
    ? [
        {
          src: `/api/manifest-icon?size=192&v=${versionToken}`,
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any maskable',
        },
        {
          src: `/api/manifest-icon?size=512&v=${versionToken}`,
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable',
        },
      ]
    : [
        {
          src: '/manifest-icon-192.png',
          sizes: '192x192',
          type: 'image/png',
          purpose: 'any maskable',
        },
        {
          src: '/manifest-icon-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'any maskable',
        },
      ];

  const resolvedBackgroundColor = isValidHexColor(splashBackgroundColor || '')
    ? splashBackgroundColor!.trim().toUpperCase()
    : settings.themeColor;

  return {
    id: '/',
    name: settings.appName,
    short_name: settings.appName.slice(0, 24),
    description: 'Aplikasi System Kasir POS & Manajemen Multi Cabang',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: resolvedBackgroundColor,
    theme_color: settings.themeColor,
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

export async function resolveIconPngBuffer(
  settings: ManifestSettingsDoc,
  size: 192 | 512,
  maskable = false
): Promise<Buffer | null> {
  const cacheKey = `${settings.updatedAt}:${computeShortHash(settings.iconUrl)}:${size}:${maskable ? 'm' : 'a'}`;
  const cached = iconPngCache.get(cacheKey);
  if (cached) return cached;

  let rawBuffer: Buffer | null = null;
  if (settings.iconUrl.startsWith('data:')) {
    rawBuffer = decodeDataUrl(settings.iconUrl);
  } else if (settings.iconUrl.startsWith('http://') || settings.iconUrl.startsWith('https://')) {
    const upstream = await fetch(settings.iconUrl, {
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
        background: settings.themeColor || DEFAULT_MANIFEST_THEME_COLOR,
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

  if (iconPngCache.size > 30) {
    iconPngCache.clear();
  }
  iconPngCache.set(cacheKey, pngBuffer);
  return pngBuffer;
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

export async function serveDynamicManifestIcon(req: MinimalRequest, res: MinimalResponse): Promise<void> {
  const sizeParam = Array.isArray(req.query?.size) ? req.query?.size[0] : req.query?.size;
  const reqPath = req.path || req.url || '';
  const size: 192 | 512 = sizeParam === '192' || reqPath.includes('192') ? 192 : 512;
  const isMaskable = reqPath.includes('maskable');
  const fallbackFileName = size === 192 ? 'manifest-icon-192.png' : 'manifest-icon-512.png';

  const sendFallbackFile = () => {
    const targetFile =
      resolveProjectRootFile(path.join('public', fallbackFileName)) ||
      resolveProjectRootFile(path.join('dist', fallbackFileName));

    if (targetFile && fs.existsSync(targetFile)) {
      const fileBuf = fs.readFileSync(targetFile);
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.status(200).send(fileBuf);
      return;
    }
    res.status(404).end();
  };

  const settings = await getLiveManifestSettings(true);
  if (!settings.iconUrl || settings.iconUrl.startsWith('/pwa-') || settings.iconUrl.startsWith('/manifest-icon-')) {
    sendFallbackFile();
    return;
  }

  try {
    const pngBuffer = await resolveIconPngBuffer(settings, size, isMaskable);
    if (pngBuffer && pngBuffer.length > 0) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.status(200).send(pngBuffer);
      return;
    }
  } catch (err) {
    console.warn('Gagal mengonversi icon manifest menjadi PNG:', err);
  }

  sendFallbackFile();
}
