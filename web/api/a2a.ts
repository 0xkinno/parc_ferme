import { verifyFit, cloudIdOf } from '../lib/forge.js';
import { parseMessage, rpcError, rpcResult, sse, isTerminal } from '../lib/a2a.js';
import { apisFor } from '../lib/http.js';
import { issueOfTask, readTask, runScrutineer, taskIdFor, toTask, writeTask, type TaskRecord } from '../lib/scrutineer.js';

export const config = { maxDuration: 300 };

const appId = () => process.env.FORGE_APP_ID ?? '';

export async function POST(req: Request): Promise<Response> {
  const fit = await verifyFit(req, appId());
  if (!fit) return new Response('Unauthorized', { status: 401 });
  const cloudId = cloudIdOf(fit);
  const token = req.headers.get('x-forge-oauth-system');
  if (!cloudId || !token) return new Response('Unauthorized', { status: 401 });
  let rpc: any; try { rpc = await req.json(); } catch { return rpcError(null, -32700, 'Parse error', 400); }
  const apis = apisFor(cloudId, token);
  const ctx = { cloudId, siteUrl: `https://api.atlassian.com/ex/jira/${cloudId}`, app: apis };
  const { id, method, params } = rpc ?? {};

  if (method === 'GetTask') {
    const t = await readTask(apis, String(params?.id ?? ''));
    return t ? rpcResult(id, toTask(t)) : rpcError(id, -32001, 'Task not found');
  }
  if (method === 'CancelTask') {
    const t = await readTask(apis, String(params?.id ?? ''));
    if (!t) return rpcError(id, -32001, 'Task not found');
    if (isTerminal(toTask(t).status.state)) return rpcError(id, -32002, 'Task is already finished');
    const c: TaskRecord = { ...t, state: 'TASK_STATE_CANCELED', text: 'Canceled.', updatedAt: new Date().toISOString() };
    await writeTask(apis, c);
    return rpcResult(id, toTask(c));
  }
  if (method === 'SendMessage' || method === 'SendStreamingMessage') {
    const msg = parseMessage(params?.message);
    const messageId = String(params?.message?.messageId ?? '');
    const key = msg.issueKey;
    // Idempotency: the same message for the same change returns the task already made for it.
    if (key && messageId) {
      const r = await apis.jira(`/rest/api/3/issue/${key}/properties/parc-ferme-task`);
      const prev = r.status === 200 ? (r.body?.value as TaskRecord | undefined) : undefined;
      if (prev && prev.messageId === messageId && !prev.id.startsWith('pf-undefined')) return rpcResult(id, { task: toTask(prev) });
    }
    const record: TaskRecord = { id: taskIdFor(key ?? 'NONE-0'), contextId: String(params?.message?.contextId ?? crypto.randomUUID()), state: 'TASK_STATE_SUBMITTED', text: '', issueKey: key ?? '', messageId, updatedAt: new Date().toISOString() };
    if (method === 'SendMessage') {
      const done = key ? await runScrutineer(ctx, msg, record, () => {}) : { ...record, state: 'TASK_STATE_INPUT_REQUIRED' as const, text: 'Tell me which change to look at, for example "assess PF-12".' };
      return rpcResult(id, { task: toTask(done) });
    }
    const enc = new TextEncoder();
    const stream = new ReadableStream({
      async start(c) {
        c.enqueue(enc.encode(sse(id, { task: toTask(record) })));
        try {
          await runScrutineer(ctx, msg, record, t => {
            const task = toTask(t);
            c.enqueue(enc.encode(sse(id, { statusUpdate: { taskId: task.id, contextId: task.contextId, status: task.status } })));
          });
        } finally { c.close(); }
      },
    });
    return new Response(stream, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform' } });
  }
  if (method === 'SubscribeToTask') return rpcError(id, -32004, 'Task is not streaming');
  return rpcError(id, -32601, 'Method not found');
}
export const GET = () => Response.json({ ok: true, service: 'scrutineer', protocol: 'A2A 1.0' });
export { issueOfTask };
