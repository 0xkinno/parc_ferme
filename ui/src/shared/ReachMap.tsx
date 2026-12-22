import { useMemo } from 'react';

export interface MapNode { id: string; kind: string; key?: string; title?: string; visibility: string; hop: number }
export interface MapEdge { from: string; to: string }

const COLOR: Record<string, string> = { requirement: '#2F6FED', verification: '#1F9D63', code: '#6B7280', page: '#0E9AA7', decision: '#8B5CF6', component: '#A78B5F', person: '#C2410C' };
export const LEGEND: Array<[string, string]> = [['requirement', 'Requirement'], ['verification', 'Test'], ['code', 'Code'], ['page', 'Page'], ['decision', 'Decision']];
const RINGS = [0, 62, 108, 150];

/** Everything the change reaches, by hops from it. Items the signer cannot open are hollow amber rings. Draws once, then stays still. */
export function ReachMap({ nodes, edges, changeKey }: { nodes: MapNode[]; edges: MapEdge[]; changeKey: string }) {
  const placed = useMemo(() => {
    const centre = nodes.find(n => n.kind === 'change');
    const rest = nodes.filter(n => n.kind !== 'change' && n.kind !== 'person' && n.kind !== 'team');
    const byRing = new Map<number, MapNode[]>();
    for (const n of rest) { const r = Math.min(3, Math.max(1, n.hop)); byRing.set(r, [...(byRing.get(r) ?? []), n]); }
    const pos = new Map<string, { x: number; y: number; n: MapNode; i: number }>();
    let i = 0;
    for (const [ring, list] of byRing) {
      list.sort((a, b) => a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
      list.forEach((n, k) => {
        const a = (k / list.length) * Math.PI * 2 - Math.PI / 2 + ring * 0.37;
        pos.set(n.id, { x: 180 + Math.cos(a) * RINGS[ring]!, y: 180 + Math.sin(a) * RINGS[ring]!, n, i: i++ });
      });
    }
    if (centre) pos.set(centre.id, { x: 180, y: 180, n: centre, i: 0 });
    return pos;
  }, [nodes]);
  const lines = edges.filter(e => placed.has(e.from) && placed.has(e.to));
  const held = nodes.filter(n => n.visibility === 'HIDDEN_FROM_YOU').length;
  return (
    <svg className="map" viewBox="0 0 360 360" role="img" aria-label={`Map of ${placed.size - 1} items connected to ${changeKey}${held ? `, ${held} held by someone else` : ''}`}>
      {RINGS.slice(1).map(r => <circle key={r} className="ring" cx={180} cy={180} r={r} />)}
      {lines.map((e, k) => { const a = placed.get(e.from)!, b = placed.get(e.to)!; return <line key={k} className="edge" style={{ ['--i' as string]: k }} x1={a.x} y1={a.y} x2={b.x} y2={b.y} />; })}
      {[...placed.values()].filter(p => p.n.kind !== 'change').map(({ x, y, n, i }) => n.visibility !== 'HIDDEN_FROM_YOU'
        ? <circle key={n.id} className="node" style={{ ['--i' as string]: i }} cx={x} cy={y} r={n.kind === 'requirement' ? 7 : 5.5} fill={COLOR[n.kind] ?? '#6B7280'}><title>{`${n.kind}: ${n.key ?? n.title ?? ''}`}</title></circle>
        : <circle key={n.id} className="held" style={{ ['--i' as string]: i }} cx={x} cy={y} r={7.5}><title>Held by someone else. Ask for access.</title></circle>)}
      <circle className="core" cx={180} cy={180} r={9}><title>{changeKey}</title></circle>
      <text x={180} y={204} textAnchor="middle">{changeKey}</text>
    </svg>
  );
}
