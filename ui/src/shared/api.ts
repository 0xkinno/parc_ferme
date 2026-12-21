import { invoke } from '@forge/bridge';

export interface Failure { error: string; message: string }
export const isFailure = (v: unknown): v is Failure => !!v && typeof v === 'object' && 'error' in (v as object) && 'message' in (v as object);
export async function call<T>(name: string, payload: Record<string, unknown> = {}): Promise<T | Failure> {
  try { return (await invoke(name, payload)) as T | Failure; }
  catch (e) { return { error: 'FAILED', message: e instanceof Error ? e.message : 'The request failed.' }; }
}
