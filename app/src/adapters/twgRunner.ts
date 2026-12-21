import api from '@forge/api';
import { graphqlDocument, type Row, type Runner } from '@parc-ferme/core';

/** Runs a persisted query as the signed-in user. A missing scope gives an empty, successful answer. */
const make = (who: 'asUser' | 'asApp'): Runner => async (name, queryKey, params, maxPages = 6) => {
  const rows: Row[] = []; let after: string | undefined; let partial = false;
  for (let page = 0; page < maxPages; page++) {
    let body: any; let cq: any;
    // The graph answers "temporarily unavailable" now and then. A short retry hides that from the signer.
    for (let attempt = 0; attempt < 3; attempt++) {
      const res: any = await (api as any)[who]().requestTeamworkGraph(graphqlDocument(name), { queryKey, params, first: 25, ...(after ? { after } : {}) }, name);
      body = typeof res?.json === 'function' ? await res.json() : res;
      cq = body?.data?.customQuery;
      if (cq || !/temporar|unavailable|try again|retry/i.test(String(body?.errors?.[0]?.message ?? ''))) break;
      await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
    }
    if (!cq) throw Object.assign(new Error(body?.errors?.[0]?.message ?? 'graph error'), { code: body?.errors?.[0]?.extensions?.code });
    for (const e of cq.edges ?? []) {
      const row: Row = {};
      for (const c of e.node?.columns ?? []) row[c.key] = c.value?.data ? { __typename: c.value.data.__typename, ...c.value.data } : { __typename: c.value?.__typename };
      rows.push(row);
    }
    if (!cq.pageInfo?.hasNextPage) { after = undefined; break; }
    after = cq.pageInfo.endCursor; if (page === maxPages - 1) partial = true;
  }
  return { rows, partial };
};


export const runAsUser: Runner = make('asUser');
/** Operator checks only: the app's own view of the graph, not a person's. */
export const runAsApp: Runner = make('asApp');
