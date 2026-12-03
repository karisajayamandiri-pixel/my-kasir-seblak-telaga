import type { MinimalRequest, MinimalResponse } from './_lib/manifestHelper.ts';
import { clearManifestCache } from './_lib/manifestHelper.ts';

export default async function handler(_req: MinimalRequest, res: MinimalResponse) {
  clearManifestCache();
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.status(200).send(JSON.stringify({ ok: true }));
}
