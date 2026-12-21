// Calls Parc Fermé's own MCP endpoint the way an outside client does: initialize, tools/list, one tools/call of pf-trace.
// Atlassian's gateway wants the header MCP-Protocol-Version: 2025-03-26 over Streamable HTTP.
// The endpoint needs an OAuth bearer token. Without MCP_TOKEN the script shows what an unauthenticated client sees.
// Usage: MCP_TOKEN=... node scripts/mcp-check.mjs [PFD-111]
const URL_ = `https://mcp.atlassian.com/forge/${process.env.FORGE_APP_ID ?? '917c9727-4e5e-4668-81e5-e76a0d993952'}`;
const key = process.argv[2] ?? 'PFD-111';
const tok = process.env.MCP_TOKEN;
const base = { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'MCP-Protocol-Version': '2025-03-26', ...(tok ? { authorization: `Bearer ${tok}` } : {}) };
let session;
const lines = [];
const say = s => { console.log(s); lines.push(s); };
async function rpc(id, method, params) {
  const r = await fetch(URL_, { method: 'POST', headers: { ...base, ...(session ? { 'mcp-session-id': session } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id, method, params }) });
  session ??= r.headers.get('mcp-session-id') ?? undefined;
  const text = await r.text();
  const data = text.startsWith('event:') || text.includes('\ndata:') ? text.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).pop() : text;
  say(`${method} -> HTTP ${r.status}${r.headers.get('www-authenticate') ? ` (www-authenticate: ${r.headers.get('www-authenticate').slice(0, 120)})` : ''}`);
  try { return { status: r.status, json: JSON.parse(data) }; } catch { say(`  body: ${text.slice(0, 200)}`); return { status: r.status }; }
}
const init = await rpc(1, 'initialize', { protocolVersion: '2025-03-26', capabilities: {}, clientInfo: { name: 'pf-mcp-check', version: '1' } });
if (init.status !== 200) { say(tok ? 'Stopped: initialize was refused with a token.' : 'Stopped: no MCP_TOKEN, so the gateway asks for OAuth, as it should.'); process.exit(tok ? 1 : 0); }
await fetch(URL_, { method: 'POST', headers: { ...base, ...(session ? { 'mcp-session-id': session } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) });
const list = await rpc(2, 'tools/list', {});
const names = list.json?.result?.tools?.map(t => t.name) ?? []; say(`tools: ${names.join(', ') || 'none'}`);
const tool = names.find(n => n === 'pf-trace' || n.endsWith('pf-trace'));
if (!tool) process.exit(1);
const call = await rpc(3, 'tools/call', { name: tool, arguments: { key } });
const txt = call.json?.result?.content?.[0]?.text ?? JSON.stringify(call.json?.error ?? {});
say(`pf-trace ${key}: ${txt.slice(0, 400)}`);
process.exit(call.json?.result && !call.json.result.isError ? 0 : 1);
