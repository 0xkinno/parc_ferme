import type { Apis } from '@parc-ferme/core';

/** Who the app is, in Confluence. The app must always stay on a restriction it sets, or it could not trace the page. */
export async function appAccountId(app: Apis): Promise<string | null> {
  const me = await app.confluence('/wiki/rest/api/user/current');
  return me.status === 200 ? (me.body?.accountId as string) ?? null : null;
}

/** Page read restriction: the app plus the named people. Everyone else, site admins included, loses read access. */
export async function restrictRead(app: Apis, pageId: string, accountIds: string[]): Promise<{ ok: boolean; status: number }> {
  const me = await appAccountId(app);
  if (!me) return { ok: false, status: 0 };
  const who = [...new Set([me, ...accountIds.filter(a => a && a !== 'app')])];
  const r = await app.confluence(`/wiki/rest/api/content/${pageId}/restriction`, { method: 'PUT', body: { results: [{ operation: 'read', restrictions: { user: who.map(accountId => ({ type: 'known', accountId })) } }] } });
  return { ok: r.status < 300, status: r.status };
}

export async function readers(app: Apis, pageId: string): Promise<string[]> {
  const r = await app.confluence(`/wiki/rest/api/content/${pageId}/restriction/byOperation/read`);
  return r.status === 200 ? (r.body?.restrictions?.user?.results ?? []).map((u: any) => u.accountId as string) : [];
}

/** Adds one person to the page's read restriction. Returns false if the page is not restricted by us or the call failed. */
export async function grantRead(app: Apis, pageId: string, accountId: string): Promise<boolean> {
  const cur = await readers(app, pageId);
  if (!cur.length) return false;
  return (await restrictRead(app, pageId, [...cur, accountId])).ok;
}

export async function clearRestriction(app: Apis, pageId: string): Promise<boolean> {
  const r = await app.confluence(`/wiki/rest/api/content/${pageId}/restriction`, { method: 'DELETE' });
  return r.status < 300;
}
