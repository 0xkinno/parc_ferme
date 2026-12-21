export type TaskState = 'TASK_STATE_SUBMITTED' | 'TASK_STATE_WORKING' | 'TASK_STATE_INPUT_REQUIRED' | 'TASK_STATE_COMPLETED' | 'TASK_STATE_FAILED' | 'TASK_STATE_CANCELED' | 'TASK_STATE_REJECTED';
export const TERMINAL: TaskState[] = ['TASK_STATE_COMPLETED', 'TASK_STATE_FAILED', 'TASK_STATE_CANCELED', 'TASK_STATE_REJECTED'];
export const isTerminal = (s: TaskState) => TERMINAL.includes(s);

export interface A2AMessage { messageId: string; role: 'ROLE_AGENT' | 'ROLE_USER'; parts: Array<{ text: string }>; taskId?: string; contextId?: string }
export interface A2ATask { id: string; contextId: string; status: { state: TaskState; message?: A2AMessage; timestamp?: string } }

export type Invocation = 'ISSUE_ASSIGNMENT' | 'ISSUE_COMMENT_MENTION' | 'ISSUE_WORKFLOW_ASSIGNMENT' | 'ISSUE_MANUAL_TRIGGER' | 'AUTOMATION' | 'CHAT';
export interface ParsedMessage { invocation: Invocation; issueKey?: string; issueId?: string; userAccountId?: string; agentAccountId?: string; text: string; summary?: string }

const KEY = /\b([A-Z][A-Z0-9]{1,9}-\d{1,7})\b/g;

/** Reads the initial message. Event invocations carry a data part. Chat carries text only. */
export function parseMessage(message: any): ParsedMessage {
  const parts: any[] = Array.isArray(message?.parts) ? message.parts : [];
  const text = parts.map(p => (typeof p?.text === 'string' ? p.text : '')).filter(Boolean).join('\n');
  const data = parts.find(p => p && typeof p.data === 'object' && p.data)?.data;
  if (data?.invocationType) {
    return { invocation: data.invocationType as Invocation, issueKey: data.issue?.fields?.key, issueId: data.issue?.id ? String(data.issue.id) : undefined,
      userAccountId: data.userAccountId, agentAccountId: data.agentAccountId, text, summary: data.issue?.fields?.summary };
  }
  const found = [...new Set([...text.matchAll(KEY)].map(m => m[1]!))];
  return { invocation: 'CHAT', issueKey: found.length === 1 ? found[0] : undefined, text };
}

export const agentMessage = (text: string, task?: Pick<A2ATask, 'id' | 'contextId'>, id = crypto.randomUUID()): A2AMessage =>
  ({ messageId: id, role: 'ROLE_AGENT', parts: [{ text }], ...(task ? { taskId: task.id, contextId: task.contextId } : {}) });

export const taskOf = (id: string, contextId: string, state: TaskState, text?: string, now = new Date().toISOString()): A2ATask =>
  ({ id, contextId, status: { state, ...(text ? { message: agentMessage(text, { id, contextId }) } : {}), timestamp: now } });

export const statusUpdate = (task: A2ATask) => ({ taskId: task.id, contextId: task.contextId, status: task.status });

export const sse = (id: unknown, result: object) => `data: ${JSON.stringify({ jsonrpc: '2.0', id, result })}\n\n`;
export const rpcResult = (id: unknown, result: unknown) => Response.json({ jsonrpc: '2.0', id, result });
export const rpcError = (id: unknown, code: number, message: string, status = 200) =>
  Response.json({ jsonrpc: '2.0', id, error: { code, message } }, { status });
