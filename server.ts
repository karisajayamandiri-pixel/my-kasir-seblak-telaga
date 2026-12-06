import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Request, Response } from 'express';
import {
  clearManifestCache,
  serveDynamicManifest,
  serveDynamicManifestIcon,
} from './api/_lib/manifestHelper.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
    const rawBranch = Array.isArray(req.query?.branch) ? req.query.branch[0] : req.query?.branch;
    const branchId = typeof rawBranch === 'string' ? rawBranch : null;
    await serveDynamicManifest(res, true, branchId);
  });

  app.get('/manifest.json', async (req: Request, res: Response) => {
    const rawBranch = Array.isArray(req.query?.branch) ? req.query.branch[0] : req.query?.branch;
    const branchId = typeof rawBranch === 'string' ? rawBranch : null;
    await serveDynamicManifest(res, true, branchId);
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
