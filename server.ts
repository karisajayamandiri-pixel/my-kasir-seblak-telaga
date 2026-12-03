import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import sharp from 'sharp';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

interface ManifestSettingsDoc {
  appName: string;
  iconUrl: string;
  themeColor: string;
  updatedAt: string;
}

const DEFAULT_MANIFEST_APP_NAME = 'My Telaga';
const DEFAULT_MANIFEST_THEME_COLOR = '#D92D20';
const DEFAULT_MERAH_SVG_MARKER = 'stop-color="#EF4444"';

function loadFirebaseConfig(): FirebaseClientConfig {
  const configPath = path.join(__dirname, 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  return JSON.parse(raw) as FirebaseClientConfig;
}

const firebaseConfig = loadFirebaseConfig();

function isValidHexColor(value?: string): boolean {
  if (!value) return false;
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

function normalizeManifestDoc(raw?: Partial<ManifestSettingsDoc> | null): ManifestSettingsDoc {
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

function isDefaultMerahPreset(iconUrl: string): boolean {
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

let cachedManifest: { data: ManifestSettingsDoc; fetchedAt: number } | null = null;
const iconPngCache = new Map<string, Buffer>();
const CACHE_TTL_MS = 2000;

async function getLiveManifestSettings(forceRefresh = false): Promise<ManifestSettingsDoc> {
  const now = Date.now();
  if (!forceRefresh && cachedManifest && now - cachedManifest.fetchedAt < CACHE_TTL_MS) {
    return cachedManifest.data;
  }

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

function buildManifestJson(settings: ManifestSettingsDoc) {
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

async function resolveIconPngBuffer(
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

async function syncStaticManifestFilesToDisk() {
  try {
    const settings = await getLiveManifestSettings(true);
    const manifestJson = JSON.stringify(buildManifestJson(settings), null, 2) + '\n';
    const png192 = !isDefaultMerahPreset(settings.iconUrl)
      ? await resolveIconPngBuffer(settings, 192, false)
      : null;
    const png512 = !isDefaultMerahPreset(settings.iconUrl)
      ? await resolveIconPngBuffer(settings, 512, false)
      : null;

    for (const dirName of ['public', 'dist']) {
      const targetDir = path.join(__dirname, dirName);
      if (!fs.existsSync(targetDir)) continue;
      fs.writeFileSync(path.join(targetDir, 'manifest.json'), manifestJson, 'utf8');
      if (png192) {
        fs.writeFileSync(path.join(targetDir, 'manifest-icon-192.png'), png192);
        fs.writeFileSync(path.join(targetDir, 'pwa-192x192.png'), png192);
      }
      if (png512) {
        fs.writeFileSync(path.join(targetDir, 'manifest-icon-512.png'), png512);
        fs.writeFileSync(path.join(targetDir, 'pwa-512x512.png'), png512);
      }
    }
  } catch (err) {
    console.warn('Sinkronisasi file manifest ke disk dilewati:', err);
  }
}

async function handleManifestRequest(_req: Request, res: Response) {
  const settings = await getLiveManifestSettings(false);
  const manifest = buildManifestJson(settings);

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.status(200).send(JSON.stringify(manifest, null, 2));
}

async function handleManifestIconRequest(req: Request, res: Response) {
  const settings = await getLiveManifestSettings(false);
  const size: 192 | 512 = req.path.includes('192') ? 192 : 512;
  const isMaskable = req.path.includes('maskable');
  const fallbackFileName = isMaskable
    ? size === 192
      ? 'pwa-maskable-192x192.png'
      : 'pwa-maskable-512x512.png'
    : size === 192
    ? 'manifest-icon-192.png'
    : 'manifest-icon-512.png';

  const sendFallbackFile = () => {
    const publicFile = path.join(__dirname, 'public', fallbackFileName);
    const distFile = path.join(__dirname, 'dist', fallbackFileName);
    const targetFile = fs.existsSync(publicFile) ? publicFile : distFile;
    if (fs.existsSync(targetFile)) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.sendFile(targetFile);
      return;
    }
    res.status(404).end();
  };

  if (isDefaultMerahPreset(settings.iconUrl)) {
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

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.post('/api/manifest-refresh', async (_req: Request, res: Response) => {
    cachedManifest = null;
    iconPngCache.clear();
    await syncStaticManifestFilesToDisk();
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  // Single valid Web App Manifest sourced directly from Firebase settings/manifest
  app.get('/manifest.json', handleManifestRequest);
  app.get(
    [
      '/manifest-icon-192.png',
      '/manifest-icon-512.png',
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/manifest-icon',
    ],
    handleManifestIconRequest
  );

  const isProduction =
    process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';

  if (isProduction) {
    const distDir = path.join(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        index: false,
      })
    );
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
