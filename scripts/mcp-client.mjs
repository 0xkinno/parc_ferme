#!/usr/bin/env node
// An outside MCP client for Parc Fermé's tools on Atlassian's MCP gateway, built on the official MCP SDK.
// It registers itself, signs in with OAuth 2.1 and PKCE, lists the tools and calls one, the way any MCP client does.
//
// Needs: npm i @modelcontextprotocol/sdk (in the folder you run it from).
// Step 1:  node mcp-client.mjs                      writes the sign-in link to mcp-auth-url.txt
// Step 2:  open that link, accept, then copy the address the browser lands on (http://localhost:8765/callback?code=...).
//          The page itself may not load; the address is what matters.
// Step 3:  node mcp-client.mjs '<that address>'     finishes sign-in, lists the tools, calls pf-trace on PFD-111
// Optional: TOOL=pf-signers ARGS='{"issueKey":"PFD-111"}' to call another tool.
// Sign-in state (client registration, verifier, tokens) stays in mcp-state.json beside the script and is never printed.
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { UnauthorizedError } from '@modelcontextprotocol/sdk/client/auth.js';
import fs from 'node:fs';
import path from 'node:path';

const APP = process.env.APP_ID ?? '917c9727-4e5e-4668-81e5-e76a0d993952';
const TOOL = process.env.TOOL ?? 'pf-trace';
const ARGS = JSON.parse(process.env.ARGS ?? '{"issueKey":"PFD-111"}');
const REDIRECT = 'http://localhost:8765/callback';
const dir = process.cwd();
const stateFile = path.join(dir, 'mcp-state.json');
const urlFile = path.join(dir, 'mcp-auth-url.txt');
const load = () => (fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {});
const save = (patch) => fs.writeFileSync(stateFile, JSON.stringify({ ...load(), ...patch }), { mode: 0o600 });

const provider = {
  get redirectUrl() { return REDIRECT; },
  get clientMetadata() {
    return { client_name: 'Parc Ferme outside client', redirect_uris: [REDIRECT], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' };
  },
  clientInformation: () => load().client,
  saveClientInformation: (client) => save({ client }),
  tokens: () => load().tokens,
  saveTokens: (tokens) => save({ tokens }),
  redirectToAuthorization: (url) => { fs.writeFileSync(urlFile, url.toString()); console.log(`Sign-in needed: open the link in ${urlFile}`); },
  saveCodeVerifier: (codeVerifier) => save({ codeVerifier }),
  codeVerifier: () => load().codeVerifier,
};

const server = new URL(`https://mcp.atlassian.com/forge/${APP}`);
const connect = async () => {
  const client = new Client({ name: 'parc-ferme-outside-client', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(server, { authProvider: provider }));
  return client;
};

const pasted = process.argv[2];
if (pasted) {
  const code = pasted.includes('code=') ? new URL(pasted).searchParams.get('code') : pasted;
  if (!code) { console.error('No code found in what was pasted.'); process.exit(1); }
  await new StreamableHTTPClientTransport(server, { authProvider: provider }).finishAuth(code);
  console.log('Signed in.');
}

let client;
try { client = await connect(); }
catch (e) {
  if (e instanceof UnauthorizedError) process.exit(0); // link written; run step 3 next
  throw e;
}

const t0 = Date.now();
const { tools } = await client.listTools();
console.log(`Server  ${server.href}`);
console.log(`tools/list  ${Date.now() - t0} ms  ${tools.length} tools: ${tools.map(t => t.name).join(', ')}`);
const tool = tools.find(t => t.name.includes(TOOL));
if (!tool) { console.log(`No tool matching ${TOOL}`); process.exit(2); }
const t1 = Date.now();
const res = await client.callTool({ name: tool.name, arguments: ARGS });
const text = (res.content || []).map(c => c.text ?? '').join('\n');
console.log(`tools/call ${tool.name}  ${Date.now() - t1} ms  ${JSON.stringify(ARGS)}`);
console.log(text.length > 4000 ? text.slice(0, 4000) + '\n...' : text);
fs.writeFileSync(path.join(dir, `mcp-result-${TOOL}.txt`), text);
await client.close();
