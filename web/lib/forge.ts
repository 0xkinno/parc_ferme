import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';

export interface Fit { app: { id: string; installationId: string; apiBaseUrl?: string }; context?: { cloudId?: string }; principal?: string }
const JWKS_URL = 'https://forge.cdn.prod.atlassian-dev.net/.well-known/jwks.json';
let remote: JWTVerifyGetKey | undefined;
const defaultKeys: JWTVerifyGetKey = (h, t) => (remote ??= createRemoteJWKSet(new URL(JWKS_URL)))(h, t);

export const audienceFor = (appId: string) => `ari:cloud:ecosystem::app/${appId}`;

/** Verifies the Forge Invocation Token before anything else is read. Returns null for every failure. */
export async function verifyFit(req: Request, appId: string, keys: JWTVerifyGetKey = defaultKeys): Promise<Fit | null> {
  if (req.method !== 'POST' || !appId) return null;
  const token = /^Bearer ([^\s,]+)$/i.exec(req.headers.get('authorization') ?? '')?.[1];
  if (!token) return null;
  const audience = audienceFor(appId);
  try {
    const { payload } = await jwtVerify(token, keys, { audience, issuer: 'forge/invocation-token', requiredClaims: ['exp'], clockTolerance: 5 });
    const fit = payload as unknown as Fit;
    return fit.app?.id === audience || fit.app?.id === appId ? fit : null;
  } catch { return null; }
}

export const cloudIdOf = (fit: Fit) => /^(?:ari:cloud:jira::site\/)?([A-Za-z0-9_-]+)$/.exec(fit.context?.cloudId ?? '')?.[1];
