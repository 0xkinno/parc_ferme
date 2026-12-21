import api from '@forge/api';
import { graphqlDocument, type Row, type Runner } from '@parc-ferme/core';

/** Runs a persisted query as the signed-in user. A missing scope gives an empty, successful answer. */
export const runAsUser: Runner = async (name, queryKey, params, maxPages = 6) => {
  const rows: Row[] = []; let after: string | undefined; let partial = false;
  for (let page = 0; page < maxPages; page++) {
    const res: any = await api.asUser().requestTeamworkGraph(graphqlDocument(name), { queryKey, params, first: 25, ...(after ? { after } : {}) }, name);
    const body = typeof res?.json === 'function' ? await res.json() : res;
    const cq = body?.data?.customQuery;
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

