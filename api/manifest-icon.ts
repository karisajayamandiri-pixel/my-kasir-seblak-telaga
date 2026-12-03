import type { MinimalRequest, MinimalResponse } from './_lib/manifestHelper.ts';
import { serveDynamicManifestIcon } from './_lib/manifestHelper.ts';

export default async function handler(req: MinimalRequest, res: MinimalResponse) {
  await serveDynamicManifestIcon(req, res);
}
