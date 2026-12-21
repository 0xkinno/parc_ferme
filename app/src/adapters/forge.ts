import api, { assumeTrustedRoute } from '@forge/api';
import { kvs } from '@forge/kvs';
import type { Http, KV, Principal } from '@parc-ferme/core';

type Req = (route: any, init?: any) => Promise<{ status: number; text(): Promise<string> }>;
const product = (as: 'user' | 'app', which: 'jira' | 'confluence'): Req => {
  const c = as === 'user' ? api.asUser() : api.asApp();
  return (which === 'jira' ? c.requestJira : c.requestConfluence) as Req;
};

export function httpFor(as: 'user' | 'app', which: 'jira' | 'confluence'): Http {
  return async (path, init = {}) => {
    const send = () => product(as, which)(assumeTrustedRoute(path), {
      method: init.method ?? 'GET',
      headers: { Accept: 'application/json', ...(init.body ? { 'Content-Type': 'application/json' } : {}) },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
    // Jira rate-limits bulk writes with 429. Wait and try again, a few times, then report what it said.
    let res = await send();
    for (let attempt = 1; res.status === 429 && attempt <= 5; attempt++) {
      await new Promise(r => setTimeout(r, 1000 * attempt * attempt));
      res = await send();
    }
    const text = res.status === 204 ? '' : await res.text();
    let body: any = undefined;
    try { body = text ? JSON.parse(text) : undefined; } catch { body = text; }
    return { status: res.status, body };
  };
}

export interface ForgeContext { accountId?: string; cloudId?: string; siteUrl?: string }
export function principal(ctx: ForgeContext): Principal {
  if (!ctx.accountId) throw new Error('No signed-in user in this invocation.');
  return {
    accountId: ctx.accountId, cloudId: ctx.cloudId ?? '', siteUrl: ctx.siteUrl ?? '',
    user: { jira: httpFor('user', 'jira'), confluence: httpFor('user', 'confluence') },
    app: { jira: httpFor('app', 'jira'), confluence: httpFor('app', 'confluence') },
  };
}
/** Validators and triggers run without a user: only app apis are meaningful there. */
export function appPrincipal(ctx: ForgeContext): Principal {
  const p = principal({ ...ctx, accountId: ctx.accountId ?? 'app' });
  return p;
}

export const kv: KV = {
  get: async <T>(k: string) => (await kvs.get(k)) as T | undefined,
  set: async (k, v) => { await kvs.set(k, v as any); },
  delete: async k => { await kvs.delete(k); },
};
