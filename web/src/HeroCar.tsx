import { motion, useReducedMotion } from 'framer-motion';

/**
 * The hero: an unbranded car drawn as an engineering wireframe, its electronic control units as a graph.
 * The steering unit is the change. The trace draws outward from it, hop by hop, to the requirements it
 * reaches. One ring stays hollow and amber: an item the signer cannot open.
 */

type P = { x: number; y: number };
const ECU: Record<string, P & { label: string }> = {
  steer: { x: 1062, y: 612, label: 'Steering' },
  adas: { x: 958, y: 498, label: 'ADAS camera' },
  brake: { x: 1168, y: 688, label: 'Brakes' },
  gate: { x: 812, y: 612, label: 'Gateway' },
  power: { x: 1236, y: 610, label: 'Powertrain' },
  info: { x: 846, y: 528, label: 'Infotainment' },
  body: { x: 640, y: 590, label: 'Body' },
  rear: { x: 470, y: 640, label: 'Rear radar' },
};
const HELD: P = { x: 700, y: 520 };

/** Hop 1 and hop 2 edges from the change. */
const EDGES: Array<[string, string, number]> = [
  ['steer', 'adas', 1], ['steer', 'brake', 1], ['steer', 'gate', 1], ['steer', 'power', 1],
  ['gate', 'info', 2], ['gate', 'body', 2], ['gate', 'rear', 2], ['adas', 'info', 2],
];

/** Label plates outside the car, joined to the unit they belong to by a leader line. */
const PLATES: Array<{ at: string | 'held'; x: number; y: number; text: string; hop: number; amber?: boolean }> = [
  { at: 'steer', x: 1240, y: 452, text: 'SR-2  lateral accel. limit', hop: 1 },
  { at: 'brake', x: 1330, y: 690, text: 'UN R13-H  braking', hop: 2 },
  { at: 'adas', x: 1050, y: 400, text: 'TC-14  lane keep test', hop: 2 },
  { at: 'rear', x: 250, y: 560, text: 'UN R156  software update', hop: 3 },
  { at: 'held', x: 520, y: 440, text: 'Held by the vehicle maker', hop: 3, amber: true },
];

const curve = (a: P, b: P) => {
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - Math.abs(a.x - b.x) * 0.12 - 18;
  return `M${a.x},${a.y} Q${mx},${my} ${b.x},${b.y}`;
};

/** Original body lines: near side, far side offset for a three-quarter view, glasshouse and wheels. */
const BODY = [
  'M372,716 L372,668 Q376,636 410,624 L520,598 Q582,532 668,498 Q752,466 872,466 Q962,466 1010,492 L1106,560 Q1214,574 1270,600 Q1302,616 1306,650 L1306,700 Q1304,716 1286,718',
  'M1100,718 L640,718',
  'M372,716 L408,716',
  'M520,598 L1106,560',
  'M584,594 Q640,532 700,508 Q770,484 868,484 Q936,484 980,504 L1040,560',
  'M760,488 L770,576',
  'M668,498 Q742,446 878,440 Q980,438 1046,470 L1120,532',
  'M1106,560 Q1230,560 1300,586 Q1336,600 1340,632',
  'M1306,650 L1340,632',
  'M872,466 L878,440',
  'M1010,492 L1046,470',
  'M410,624 L456,604',
  'M1230,650 L1300,654',
  'M380,684 L420,684',
];
const WHEELS: P[] = [{ x: 508, y: 716 }, { x: 1160, y: 716 }];

export function HeroCar() {
  const reduce = useReducedMotion();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const draw = (delay: number, dur = 0.9): any =>
    reduce ? {} : { initial: { pathLength: 0, opacity: 0 }, animate: { pathLength: 1, opacity: 1 }, transition: { delay, duration: dur, ease: [0.3, 0.7, 0.2, 1] as const } };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const pop = (delay: number): any =>
    reduce ? {} : { initial: { scale: 0, opacity: 0 }, animate: { scale: 1, opacity: 1 }, transition: { delay, type: 'spring' as const, stiffness: 260, damping: 18 } };
  const T0 = 0.9; // the car draws first, then the trace leaves the steering unit
  const hopDelay = (h: number) => T0 + h * 0.42;

  return (
    <svg className="herocar" viewBox="0 380 1600 500" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="hc-fade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0B1830" stopOpacity="0" />
          <stop offset="1" stopColor="#0B1830" stopOpacity=".5" />
        </linearGradient>
        <radialGradient id="hc-glow"><stop offset="0" stopColor="#38C6E8" stopOpacity=".55" /><stop offset="1" stopColor="#38C6E8" stopOpacity="0" /></radialGradient>
        <pattern id="hc-check" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#0B1830" /><rect x="8" y="8" width="8" height="8" fill="#0B1830" /></pattern>
        <linearGradient id="hc-ground" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0B1830" stopOpacity="0" /><stop offset=".5" stopColor="#0B1830" stopOpacity=".35" /><stop offset="1" stopColor="#0B1830" stopOpacity="0" />
        </linearGradient>
      </defs>

      {/* Perspective ground grid, fading to the horizon */}
      <g stroke="url(#hc-fade)" strokeWidth="1" fill="none">
        {Array.from({ length: 23 }, (_, i) => { const x = -400 + i * 109; return <line key={i} x1={800 + (x - 800) * 0.08} y1={470} x2={x} y2={900} />; })}
        {[760, 790, 830, 880].map((y, i) => <line key={y} x1={0} y1={y} x2={1600} y2={y} strokeOpacity={0.4 + i * 0.2} />)}
      </g>
      <line x1="140" y1="732" x2="1460" y2="732" stroke="url(#hc-ground)" strokeWidth="1.5" />
      <rect x="1380" y="736" width="220" height="16" fill="url(#hc-check)" opacity=".07" />

      {/* The car, as a wireframe */}
      <g fill="none" stroke="#0B1830" strokeWidth="1.4" strokeOpacity=".55" strokeLinecap="round" strokeLinejoin="round">
        {BODY.map((d, i) => <motion.path key={i} d={d} {...draw(i * 0.04, 1)} />)}
        {WHEELS.map(w => (
          <g key={w.x}>
            <motion.circle cx={w.x} cy={w.y} r={58} {...draw(0.3, 1)} />
            <circle cx={w.x} cy={w.y} r={36} strokeOpacity=".35" />
            <circle cx={w.x} cy={w.y} r={8} strokeOpacity=".5" />
            {Array.from({ length: 5 }, (_, k) => { const a = (k / 5) * Math.PI * 2; return <line key={k} x1={w.x + Math.cos(a) * 10} y1={w.y + Math.sin(a) * 10} x2={w.x + Math.cos(a) * 34} y2={w.y + Math.sin(a) * 34} strokeOpacity=".3" />; })}
          </g>
        ))}
      </g>

      {/* Trace edges, hop by hop from the change */}
      <g fill="none" strokeLinecap="round">
        {EDGES.map(([a, b, h]) => (
          <motion.path key={a + b} d={curve(ECU[a]!, ECU[b]!)} stroke="#1868DB" strokeWidth="1.8" strokeOpacity=".8" {...draw(hopDelay(h - 1), 0.5)} />
        ))}
        <motion.path d={curve(ECU.info!, HELD)} stroke="#F2A93B" strokeWidth="1.6" strokeDasharray="4 5" {...draw(hopDelay(2), 0.5)} />
      </g>

      {/* Leader lines and label plates, like an engineering drawing */}
      {PLATES.map(p => {
        const from = p.at === 'held' ? HELD : ECU[p.at]!;
        const w = p.text.length * 7.6 + 28;
        return (
          <g key={p.text} className="pl">
            <motion.path d={`M${from.x},${from.y} L${p.x},${p.y + 14}`} fill="none" stroke={p.amber ? '#F2A93B' : '#0B1830'} strokeOpacity={p.amber ? 0.9 : 0.4} strokeWidth="1" {...draw(hopDelay(p.hop), 0.4)} />
            <motion.g {...pop(hopDelay(p.hop) + 0.3)} style={{ transformOrigin: `${p.x}px ${p.y + 14}px` }}>
              <rect x={p.x - (p.x > 800 ? 0 : w)} y={p.y} width={w} height={28} rx={6} fill="#FBFAF6" stroke={p.amber ? '#F2A93B' : '#D9D4C7'} />
              <text x={p.x - (p.x > 800 ? 0 : w) + 14} y={p.y + 18.5} className="plate">{p.text}</text>
            </motion.g>
          </g>
        );
      })}

      {/* Units */}
      {Object.entries(ECU).map(([k, n]) => {
        const change = k === 'steer';
        const hop = change ? 0 : EDGES.find(e => e[1] === k)?.[2] ?? 1;
        return (
          <motion.g key={k} {...pop(change ? T0 - 0.2 : hopDelay(hop))} style={{ transformOrigin: `${n.x}px ${n.y}px` }}>
            {change && <circle cx={n.x} cy={n.y} r={54} fill="url(#hc-glow)" />}
            <rect x={n.x - 13} y={n.y - 13} width={26} height={26} rx={7} fill={change ? '#38C6E8' : '#FBFAF6'} stroke={change ? '#0B1830' : '#1868DB'} strokeWidth={change ? 1.6 : 1.8} />
            {change && <rect x={n.x - 4} y={n.y - 4} width={8} height={8} rx={1.5} fill="#0B1830" />}
          </motion.g>
        );
      })}
      <motion.circle cx={HELD.x} cy={HELD.y} r={13} fill="#F3F1EB" stroke="#F2A93B" strokeWidth="3" {...pop(hopDelay(3))} style={{ transformOrigin: `${HELD.x}px ${HELD.y}px` }} />
      <motion.text x={ECU.steer!.x} y={ECU.steer!.y + 40} textAnchor="middle" className="plate strong" {...pop(T0)}>the change</motion.text>
    </svg>
  );
}
