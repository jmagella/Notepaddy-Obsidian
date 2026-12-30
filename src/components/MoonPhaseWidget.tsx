import { useMemo } from 'react';

const SYNODIC_MONTH = 29.53058867;
// Known New Moon reference: Jan 6, 2000 18:14 UTC
const KNOWN_NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14, 0);

interface MoonInfo {
  phase: number; // 0..1 (0 = new, 0.5 = full)
  ageDays: number;
  illumination: number; // 0..100
  name: string;
  daysToFull: number;
}

function getMoonInfo(date: Date = new Date()): MoonInfo {
  const diffDays = (date.getTime() - KNOWN_NEW_MOON_MS) / (1000 * 60 * 60 * 24);
  const ageDays = ((diffDays % SYNODIC_MONTH) + SYNODIC_MONTH) % SYNODIC_MONTH;
  const phase = ageDays / SYNODIC_MONTH;
  const illumination = Math.round(((1 - Math.cos(phase * 2 * Math.PI)) / 2) * 100);

  let name = 'New Moon';
  if (phase < 0.03 || phase >= 0.97) name = 'New Moon';
  else if (phase < 0.22) name = 'Waxing Crescent';
  else if (phase < 0.28) name = 'First Quarter';
  else if (phase < 0.47) name = 'Waxing Gibbous';
  else if (phase < 0.53) name = 'Full Moon';
  else if (phase < 0.72) name = 'Waning Gibbous';
  else if (phase < 0.78) name = 'Last Quarter';
  else name = 'Waning Crescent';

  const halfCycle = SYNODIC_MONTH / 2;
  let daysToFull = halfCycle - ageDays;
  if (daysToFull < -0.5) daysToFull += SYNODIC_MONTH;

  return {
    phase,
    ageDays,
    illumination,
    name,
    daysToFull: Math.max(0, Math.round(daysToFull)),
  };
}

export function getMoonPhaseEmoji(date: Date = new Date()): string {
  const { phase } = getMoonInfo(date);
  if (phase < 0.03 || phase >= 0.97) return '🌑';
  if (phase < 0.22) return '🌒';
  if (phase < 0.28) return '🌓';
  if (phase < 0.47) return '🌔';
  if (phase < 0.53) return '🌕';
  if (phase < 0.72) return '🌖';
  if (phase < 0.78) return '🌗';
  return '🌘';
}

function MoonSvg({ phase }: { phase: number }) {
  // Draw an accurate lit-side SVG moon disc (radius 12, center 14,14)
  const r = 11;
  const cx = 14;
  const cy = 14;
  const isWaxing = phase <= 0.5;
  // Terminator horizontal radius varies with |cos(2*pi*phase)|
  const rx = Math.abs(Math.cos(phase * 2 * Math.PI)) * r;

  // Outer semicircle sweep (right side for waxing, left side for waning)
  const outerSweep = isWaxing ? 1 : 0;
  // Inner terminator arc sweep
  const isGibbous = phase > 0.25 && phase < 0.75;
  const innerSweep = isWaxing ? (isGibbous ? 1 : 0) : isGibbous ? 0 : 1;

  const litPath =
    phase < 0.01 || phase > 0.99
      ? ''
      : `M ${cx} ${cy - r} A ${r} ${r} 0 0 ${outerSweep} ${cx} ${cy + r} A ${rx} ${r} 0 0 ${innerSweep} ${cx} ${cy - r} Z`;

  return (
    <svg width="28" height="28" viewBox="0 0 28 28" className="shrink-0">
      <circle cx={cx} cy={cy} r={r} fill="#1e2430" stroke="#334155" strokeWidth="1" />
      {litPath && <path d={litPath} fill="#e2e8f0" />}
    </svg>
  );
}

export function MoonPhaseWidget() {
  const moon = useMemo(() => getMoonInfo(new Date()), []);

  return (
    <div className="bg-slate-100 dark:bg-[#16191f] text-slate-900 dark:text-white py-2 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 flex items-center justify-between gap-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <MoonSvg phase={moon.phase} />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate leading-tight">
            {moon.name}
          </p>
          <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
            {moon.illumination}% illuminated
          </p>
        </div>
      </div>

      <div className="text-right shrink-0">
        <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Full Moon
        </div>
        <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
          {moon.daysToFull === 0 ? 'Tonight' : `in ${moon.daysToFull}d`}
        </div>
      </div>
    </div>
  );
}
