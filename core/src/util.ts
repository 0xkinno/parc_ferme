export async function pool<T, R>(items: T[], size: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length); let next = 0;
  const worker = async () => { for (;;) { const i = next++; if (i >= items.length) return; out[i] = await fn(items[i]!); } };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return out;
}
export const nowIso = () => new Date().toISOString();
