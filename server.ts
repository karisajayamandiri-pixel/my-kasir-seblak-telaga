import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';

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

function detectMimeType(iconUrl: string): string {
  const lower = iconUrl.toLowerCase();
  if (lower.startsWith('data:image/svg+xml') || lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.startsWith('data:image/webp') || lower.includes('.webp')) return 'image/webp';
  if (lower.startsWith('data:image/jpeg') || lower.startsWith('data:image/jpg') || lower.includes('.jpg') || lower.includes('.jpeg')) {
    return 'image/jpeg';
  }
  return 'image/png';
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
  const versionTag = encodeURIComponent(
    settings.updatedAt || (settings.iconUrl ? computeShortHash(settings.iconUrl) : 'default')
  );

  let icons: Array<{ src: string; sizes: string; type: string; purpose: string }>;

  if (isDefaultMerahPreset(settings.iconUrl)) {
    icons = [
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/pwa-maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ];
  } else {
    const mimeType = detectMimeType(settings.iconUrl);
    if (mimeType === 'image/svg+xml') {
      icons = [
        { src: `/manifest-icon.svg?v=${versionTag}`, sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
        { src: `/manifest-icon.svg?v=${versionTag}`, sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
      ];
    } else {
      const ext = mimeType === 'image/webp' ? 'webp' : mimeType === 'image/jpeg' ? 'jpg' : 'png';
      icons = [
        { src: `/manifest-icon-192.${ext}?v=${versionTag}`, sizes: '192x192', type: mimeType, purpose: 'any' },
        { src: `/manifest-icon-512.${ext}?v=${versionTag}`, sizes: '512x512', type: mimeType, purpose: 'any' },
        { src: `/manifest-icon-512.${ext}?v=${versionTag}`, sizes: '512x512', type: mimeType, purpose: 'maskable' },
      ];
    }
  }

  return {
    id: '/',
    name: settings.appName,
    short_name: settings.appName.slice(0, 24),
    description: 'Aplikasi System Kasir POS & Manajemen Multi Cabang',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    theme_color: settings.themeColor,
    background_color: '#FFF5F0',
    lang: 'id',
    icons,
  };
}

function decodeDataUrl(dataUrl: string): { mimeType: string; buffer: Buffer } | null {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return null;
  const header = dataUrl.slice(0, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const mimeMatch = header.match(/^data:([^;,]+)/i);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/png';
  const isBase64 = /;base64$/i.test(header);
  const buffer = isBase64
    ? Buffer.from(payload, 'base64')
    : Buffer.from(decodeURIComponent(payload), 'utf8');
  return { mimeType, buffer };
}

async function handleManifestRequest(req: Request, res: Response) {
  const forceRefresh = typeof req.query.v === 'string' && req.query.v.length > 0;
  const settings = await getLiveManifestSettings(forceRefresh);
  const manifest = buildManifestJson(settings);

  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  res.status(200).send(JSON.stringify(manifest, null, 2));
}

async function handleManifestIconRequest(req: Request, res: Response) {
  const forceRefresh = typeof req.query.v === 'string' && req.query.v.length > 0;
  const settings = await getLiveManifestSettings(forceRefresh);
  const requestedPath = req.path;
  const fallbackFileName = requestedPath.includes('192') ? 'pwa-192x192.png' : 'pwa-512x512.png';

  const sendFallbackFile = () => {
    const publicFile = path.join(__dirname, 'public', fallbackFileName);
    const distFile = path.join(__dirname, 'dist', fallbackFileName);
    const targetFile = fs.existsSync(publicFile) ? publicFile : distFile;
    if (fs.existsSync(targetFile)) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.sendFile(targetFile);
      return;
    }
    res.status(404).end();
  };

  if (isDefaultMerahPreset(settings.iconUrl)) {
    sendFallbackFile();
    return;
  }

  if (settings.iconUrl.startsWith('data:')) {
    const decoded = decodeDataUrl(settings.iconUrl);
    if (decoded && decoded.buffer.length > 0) {
      res.setHeader('Content-Type', decoded.mimeType);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.status(200).send(decoded.buffer);
      return;
    }
    sendFallbackFile();
    return;
  }

  if (settings.iconUrl.startsWith('http://') || settings.iconUrl.startsWith('https://')) {
    try {
      const upstream = await fetch(settings.iconUrl, {
        signal: AbortSignal.timeout(5000),
      });
      if (!upstream.ok) {
        throw new Error(`Icon upstream HTTP ${upstream.status}`);
      }
      const arrayBuffer = await upstream.arrayBuffer();
      const contentType = upstream.headers.get('content-type') || detectMimeType(settings.iconUrl);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, max-age=0');
      res.status(200).send(Buffer.from(arrayBuffer));
      return;
    } catch (err) {
      console.warn('Gagal mengambil icon manifest dari URL eksternal, menggunakan fallback:', err);
      sendFallbackFile();
      return;
    }
  }

  sendFallbackFile();
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.post('/api/manifest-refresh', (_req: Request, res: Response) => {
    cachedManifest = null;
    res.setHeader('Cache-Control', 'no-store');
    res.json({ ok: true });
  });

  // Dynamic Web App Manifest sourced directly from Firebase settings/manifest
  app.get(['/manifest.webmanifest', '/manifest.json'], handleManifestRequest);
  app.get(
    [
      '/manifest-icon-192.png',
      '/manifest-icon-192.webp',
      '/manifest-icon-192.jpg',
      '/manifest-icon-512.png',
      '/manifest-icon-512.webp',
      '/manifest-icon-512.jpg',
      '/manifest-icon.svg',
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
