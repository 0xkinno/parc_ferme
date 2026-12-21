import { verifyFit } from '../lib/forge.js';

/** Forge calls this on install and upgrade. Scrutineer keeps no state, so there is nothing to set up. */
export default async function handler(req: Request): Promise<Response> {
  const fit = await verifyFit(req, process.env.FORGE_APP_ID ?? '');
  return fit ? Response.json({ ok: true }) : new Response('Unauthorized', { status: 401 });
}
