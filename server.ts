import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  clearManifestCache,
  injectBootSplashColorIntoHtml,
  resolveBootSplashHtmlMetadata,
  serveDynamicManifest,
  serveDynamicManifestIcon,
} from './api/_lib/manifestHelper.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function extractBranchId(req: Request): string | null {
  const raw = req.query?.branch ?? req.query?.cabang;
  const val = Array.isArray(raw) ? raw[0] : raw;
  return typeof val === 'string' && val.trim() ? val.trim() : null;
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.post('/api/manifest-refresh', (_req: Request, res: Response) => {
    clearManifestCache();
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json({ ok: true });
  });

  // Dynamic Web App Manifest & PNG icon routes backed live by Firebase settings/manifest & settings/splash
  app.get('/api/manifest', async (req: Request, res: Response) => {
    await serveDynamicManifest(res, true, extractBranchId(req));
  });

  app.get('/manifest.json', async (req: Request, res: Response) => {
    await serveDynamicManifest(res, true, extractBranchId(req));
  });

  app.get('/splash-empty.png', (_req: Request, res: Response) => {
    const candidates = [
      path.join(__dirname, 'public', 'splash-empty.png'),
      path.join(__dirname, 'dist', 'splash-empty.png'),
    ];
    const target = candidates.find((p) => fs.existsSync(p));
    if (target) {
      res.setHeader('Content-Type', 'image/png');
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      res.sendFile(target);
      return;
    }
    res.status(404).end();
  });

  app.get(
    [
      '/api/manifest-icon',
      '/manifest-icon-192.png',
      '/manifest-icon-512.png',
      '/pwa-192x192.png',
      '/pwa-512x512.png',
      '/pwa-maskable-192x192.png',
      '/pwa-maskable-512x512.png',
      '/apple-touch-icon.png',
      '/manifest-icon',
    ],
    async (req: Request, res: Response) => {
      await serveDynamicManifestIcon(
        {
          query: req.query as Record<string, string | string[] | undefined>,
          path: req.path,
          url: req.url,
        },
        res
      );
    }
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
    app.get('*', async (req: Request, res: Response) => {
      try {
        const htmlPath = path.join(distDir, 'index.html');
        const rawHtml = fs.readFileSync(htmlPath, 'utf8');
        const { splashBgColor, themeColor } = await resolveBootSplashHtmlMetadata(
          extractBranchId(req)
        );
        const injectedHtml = injectBootSplashColorIntoHtml(rawHtml, splashBgColor, themeColor);
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.status(200).send(injectedHtml);
      } catch {
        res.sendFile(path.join(distDir, 'index.html'));
      }
    });
  } else {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req: Request, res: Response, next) => {
      const accept = req.headers.accept || '';
      const isHtmlNav =
        req.method === 'GET' &&
        accept.includes('text/html') &&
        !req.path.startsWith('/api/') &&
        !req.path.startsWith('/@') &&
        !req.path.startsWith('/src/') &&
        !req.path.startsWith('/node_modules/') &&
        (!path.extname(req.path) || req.path === '/index.html');

      if (!isHtmlNav) {
        next();
        return;
      }

      try {
        const templatePath = path.join(__dirname, 'index.html');
        const rawHtml = fs.readFileSync(templatePath, 'utf8');
        const transformedHtml = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const { splashBgColor, themeColor } = await resolveBootSplashHtmlMetadata(
          extractBranchId(req)
        );
        const injectedHtml = injectBootSplashColorIntoHtml(
          transformedHtml,
          splashBgColor,
          themeColor
        );
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.status(200).send(injectedHtml);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
