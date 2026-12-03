import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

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

export const DEFAULT_MANIFEST_APP_NAME = 'My Telaga';
export const DEFAULT_MANIFEST_THEME_COLOR = '#D92D20';
const DEFAULT_MERAH_SVG_MARKER = 'stop-color="#EF4444"';

let cachedConfig: FirebaseClientConfig | null = null;

export function loadFirebaseConfig(): FirebaseClientConfig {
  if (cachedConfig) return cachedConfig;

  const envProjectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID;
  const envApiKey = process.env.FIREBASE_API_KEY || process.env.VITE_FIREBASE_API_KEY;
  const envDbId =
    process.env.FIREBASE_FIRESTORE_DATABASE_ID || process.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID;

  if (envProjectId && envApiKey) {
    cachedConfig = {
      projectId: envProjectId,
      apiKey: envApiKey,
      firestoreDatabaseId: envDbId || '(default)',
    };
    return cachedConfig;
  }

  const candidatePaths = [
    path.join(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(process.cwd(), '..', 'firebase-applet-config.json'),
  ];

  for (const configPath of candidatePaths) {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      cachedConfig = JSON.parse(raw) as FirebaseClientConfig;
      return cachedConfig;
    }
  }

  throw new Error('firebase-applet-config.json tidak ditemukan');
}

export function isValidHexColor(value?: string): boolean {
  if (!value) return false;
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeManifestDoc(raw?: Partial<ManifestSettingsDoc> | null): ManifestSettingsDoc {
  const appName =
    (raw?.appName || DEFAULT_MANIFEST_APP_NAME).trim() || DEFAULT_MANIFEST_APP_NAME;
  const iconUrl = (raw?.iconUrl || '').trim();
  const rawColor = (raw?.themeColor || DEFAULT_MANIFEST_THEME_COLOR).trim().toUpperCase();
  const themeColor = isValidHexColor(rawColor) ? rawColor : DEFAULT_MANIFEST_THEME_COLOR;
  const updatedAt = (raw?.updatedAt || '').trim();
  return { appName, iconUrl, themeColor, updatedAt };
}

export function computeShortHash(input: string): string {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

export function isDefaultMerahPreset(iconUrl: string): boolean {
  if (!iconUrl) return true;
  if (iconUrl.startsWith('/pwa-')) return true;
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

export async function fetchLiveManifestSettingsFromFirestore(): Promise<ManifestSettingsDoc> {
  const firebaseConfig = loadFirebaseConfig();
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
      cache: 'no-store',
      signal: AbortSignal.timeout(4500),
    });

    if (resp.status === 404) {
      return normalizeManifestDoc(null);
    }

    if (!resp.ok) {
      throw new Error(`Firestore HTTP ${resp.status}`);
    }

    const doc = (await resp.json()) as FirestoreRestDoc;
    return normalizeManifestDoc({
      appName: doc.fields?.appName?.stringValue,
      iconUrl: doc.fields?.iconUrl?.stringValue,
      themeColor: doc.fields?.themeColor?.stringValue,
      updatedAt: doc.fields?.updatedAt?.stringValue,
    });
  } catch (err) {
    console.warn('Fallback manifest settings digunakan karena gagal membaca Firestore:', err);
    return normalizeManifestDoc(null);
  }
}

export function buildDynamicManifestPayload(settings: ManifestSettingsDoc) {
  const versionTag = encodeURIComponent(
    settings.updatedAt || (settings.iconUrl ? computeShortHash(settings.iconUrl) : 'default')
  );

  return {
    id: '/',
    name: settings.appName,
    short_name: settings.appName.slice(0, 24),
    description: 'Aplikasi System Kasir POS & Manajemen Multi Cabang',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: settings.themeColor,
    theme_color: settings.themeColor,
    lang: 'id',
    icons: [
      {
        src: `/api/manifest-icon?size=192&v=${versionTag}`,
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any maskable',
      },
      {
        src: `/api/manifest-icon?size=512&v=${versionTag}`,
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any maskable',
      },
    ],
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

export async function renderManifestIconPng(
  settings: ManifestSettingsDoc,
  size: 192 | 512
): Promise<Buffer | null> {
  if (isDefaultMerahPreset(settings.iconUrl)) {
    const fallbackBuffer = readFallbackIconFromDisk(size);
    if (fallbackBuffer) return fallbackBuffer;
  }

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

  if (rawBuffer && rawBuffer.length > 0) {
    return sharp(rawBuffer)
      .resize(size, size, { fit: 'cover' })
      .png()
      .toBuffer();
  }

  return readFallbackIconFromDisk(size);
}

export function readFallbackIconFromDisk(size: 192 | 512): Buffer | null {
  const fileNames = size === 192 ? ['pwa-192x192.png', 'manifest-icon-192.png'] : ['pwa-512x512.png', 'manifest-icon-512.png'];
  const baseDirs = [
    path.join(process.cwd(), 'public'),
    path.join(process.cwd(), 'dist'),
    path.resolve(process.cwd(), '..', 'public'),
    path.resolve(process.cwd(), '..', 'dist'),
  ];

  for (const dir of baseDirs) {
    for (const fileName of fileNames) {
      const fullPath = path.join(dir, fileName);
      if (fs.existsSync(fullPath)) {
        return fs.readFileSync(fullPath);
      }
    }
  }
  return null;
}
