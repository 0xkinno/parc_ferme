export const graphqlDocument = (name: string) => `query ${name}($queryKey: String!, $params: CypherRequestParams, $first: Int, $after: String) {
  customQuery(queryKey: $queryKey, queryParams: $params, first: $first, after: $after) {
    edges { node { columns { key value { __typename
      ... on CypherQueryResultNode { id data { __typename
        ... on JiraWorkItem { id key summary }
        ... on JiraWorkItemRemoteLink { title webUrl }
        ... on ConfluencePage { id title }
        ... on AtlassianUser { id }
        ... on AtlassianTeam { id } } } } } } }
    pageInfo { hasNextPage endCursor } } }`;
