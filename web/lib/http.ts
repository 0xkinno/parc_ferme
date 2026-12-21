import type { Apis, Http } from '@parc-ferme/core';

/** Atlassian REST over the Forge-issued app tokens. Redirects are refused and every call has a timeout. */
export function bearerHttp(cloudId: string, token: string, product: 'jira' | 'confluence', fetchImpl: typeof fetch = fetch): Http {
  return async (path, init = {}) => {
    const url = `https://api.atlassian.com/ex/${product}/${cloudId}${path}`;
    const res = await fetchImpl(url, {
      method: init.method ?? 'GET', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
    const text = res.status === 204 ? '' : await res.text();
    let body: any; try { body = text ? JSON.parse(text) : undefined; } catch { body = text; }
    return { status: res.status, body };
  };
}
export const apisFor = (cloudId: string, token: string, f?: typeof fetch): Apis =>
  ({ jira: bearerHttp(cloudId, token, 'jira', f), confluence: bearerHttp(cloudId, token, 'confluence', f) });
