import { useEffect, useMemo, useState } from 'react';
import { Sunrise, Sunset } from 'lucide-react';
import { safeGetItem } from '../utils/storage';

const WEATHER_LOC_KEY = 'notepaddy_weather_location';

function getCoordinates(): { lat: number; lon: number } {
  try {
    const raw = safeGetItem(WEATHER_LOC_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed?.lat === 'number' && typeof parsed?.lon === 'number') {
        return { lat: parsed.lat, lon: parsed.lon };
      }
    }
  } catch {
    // ignore
  }
  return { lat: 40.7128, lon: -74.006 };
}

/**
 * Computes approximate local sunrise & sunset Date objects using NOAA solar equations (100% offline).
 */
function calculateSunTimes(date: Date, lat: number, lon: number): { sunrise: Date; sunset: Date } {
  const startOfYear = new Date(date.getFullYear(), 0, 0);
  const dayOfYear = Math.floor((date.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24));

  const rad = Math.PI / 180;
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);

  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const zenith = 90.833 * rad;
  const cosHa =
    Math.cos(zenith) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl);
  const clampedCosHa = Math.max(-1, Math.min(1, cosHa));
  const haDeg = Math.acos(clampedCosHa) / rad;

  const tzOffsetMin = -date.getTimezoneOffset(); // minutes east of UTC
  const sunriseMin = 720 - 4 * (lon + haDeg) - eqTime + tzOffsetMin;
  const sunsetMin = 720 - 4 * (lon - haDeg) - eqTime + tzOffsetMin;

  const makeTime = (mins: number) => {
    const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0);
    d.setMinutes(Math.round(mins));
    return d;
  };

  return {
    sunrise: makeTime(sunriseMin),
    sunset: makeTime(sunsetMin),
  };
}

function formatClock(d: Date): string {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function getCompactSunRange(): string {
  const { lat, lon } = getCoordinates();
  const { sunrise, sunset } = calculateSunTimes(new Date(), lat, lon);
  const short = (d: Date) =>
    d
      .toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
      .replace(/\s?(AM|PM)$/i, '');
  return `${short(sunrise)}–${short(sunset)}`;
}

export function SunTimesWidget() {
  const [coords, setCoords] = useState<{ lat: number; lon: number }>(() => getCoordinates());
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    const onLocChanged = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (typeof detail?.lat === 'number' && typeof detail?.lon === 'number') {
        setCoords({ lat: detail.lat, lon: detail.lon });
      } else {
        setCoords(getCoordinates());
      }
    };
    window.addEventListener('notepaddy:location-changed', onLocChanged);
    const interval = setInterval(() => setNowTick(Date.now()), 60000);
    return () => {
      window.removeEventListener('notepaddy:location-changed', onLocChanged);
      clearInterval(interval);
    };
  }, []);

  const { sunrise, sunset, daylightLabel, progressPct, isDaytime } = useMemo(() => {
    const now = new Date(nowTick);
    const { sunrise, sunset } = calculateSunTimes(now, coords.lat, coords.lon);

    const totalMs = Math.max(1, sunset.getTime() - sunrise.getTime());
    const totalMins = Math.round(totalMs / 60000);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;

    const elapsedMs = now.getTime() - sunrise.getTime();
    const pct = Math.max(0, Math.min(100, Math.round((elapsedMs / totalMs) * 100)));
    const isDay = now >= sunrise && now <= sunset;

    return {
      sunrise,
      sunset,
      daylightLabel: `${hrs}h ${mins}m`,
      progressPct: pct,
      isDaytime: isDay,
    };
  }, [coords, nowTick]);

  return (
    <div className="bg-slate-100 dark:bg-[#16191f] text-slate-900 dark:text-white py-2 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Sunrise size={13} className="text-amber-400 shrink-0" />
          <div>
            <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Sunrise
            </div>
            <div className="text-[11px] font-semibold leading-tight">{formatClock(sunrise)}</div>
          </div>
        </div>

        <div className="text-center">
          <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Daylight
          </div>
          <div className="text-[10px] font-mono text-slate-600 dark:text-slate-300">{daylightLabel}</div>
        </div>

        <div className="flex items-center gap-1.5 text-right">
          <div>
            <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Sunset
            </div>
            <div className="text-[11px] font-semibold leading-tight">{formatClock(sunset)}</div>
          </div>
          <Sunset size={13} className="text-orange-400 shrink-0" />
        </div>
      </div>

      {/* Daylight Progress Bar */}
      <div className="relative h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full rounded-full bg-gradient-to-r from-amber-400 via-sky-400 to-orange-400 transition-all"
          style={{ width: `${isDaytime ? progressPct : progressPct === 100 ? 100 : 0}%` }}
        />
      </div>
    </div>
  );
}
