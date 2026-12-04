import type { MinimalRequest, MinimalResponse } from './_lib/manifestHelper.ts';
import { serveDynamicManifest } from './_lib/manifestHelper.ts';

export default async function handler(req: MinimalRequest, res: MinimalResponse) {
  const rawBranch = Array.isArray(req.query?.branch) ? req.query?.branch[0] : req.query?.branch;
  await serveDynamicManifest(res, true, rawBranch || null);
}
