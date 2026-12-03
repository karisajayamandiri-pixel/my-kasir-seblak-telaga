import type { MinimalRequest, MinimalResponse } from './_lib/manifestHelper.ts';
import { serveDynamicManifest } from './_lib/manifestHelper.ts';

export default async function handler(_req: MinimalRequest, res: MinimalResponse) {
  await serveDynamicManifest(res, true);
}
