import { useEffect, useState, useCallback } from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
  Loader2,
  MapPin,
  RefreshCw,
  Check,
  X,
} from 'lucide-react';
import { format } from 'date-fns';
import { safeGetItem, safeSetItem } from '../utils/storage';

const WEATHER_LOC_KEY = 'notepaddy_weather_location';

interface SavedLocation {
  name: string;
  label?: string;
  lat: number;
  lon: number;
}

interface WeatherData {
  location: string;
  current: {
    temp: number;
    description: string;
    icon: any;
  };
  forecast: Array<{
    day: string;
    temp: number;
    icon: any;
  }>;
}

const WEATHER_CODE_MAP: Record<number, { description: string; icon: any }> = {
  0: { description: 'Clear', icon: Sun },
  1: { description: 'Mostly clear', icon: CloudSun },
  2: { description: 'Partly cloudy', icon: CloudSun },
  3: { description: 'Overcast', icon: Cloud },
  45: { description: 'Fog', icon: CloudFog },
  48: { description: 'Fog', icon: CloudFog },
  51: { description: 'Light drizzle', icon: CloudDrizzle },
  53: { description: 'Drizzle', icon: CloudDrizzle },
  55: { description: 'Heavy drizzle', icon: CloudDrizzle },
  61: { description: 'Light rain', icon: CloudRain },
  63: { description: 'Rain', icon: CloudRain },
  65: { description: 'Heavy rain', icon: CloudRain },
  71: { description: 'Light snow', icon: CloudSnow },
  73: { description: 'Snow', icon: CloudSnow },
  75: { description: 'Heavy snow', icon: CloudSnow },
  77: { description: 'Snow grains', icon: CloudSnow },
  80: { description: 'Light showers', icon: CloudRain },
  81: { description: 'Showers', icon: CloudRain },
  82: { description: 'Heavy showers', icon: CloudRain },
  85: { description: 'Snow showers', icon: CloudSnow },
  86: { description: 'Snow showers', icon: CloudSnow },
  95: { description: 'Thunderstorm', icon: CloudLightning },
  96: { description: 'T-storm hail', icon: CloudLightning },
  99: { description: 'T-storm hail', icon: CloudLightning },
};

const US_STATE_ABBR: Record<string, string> = {
  al: 'alabama', ak: 'alaska', az: 'arizona', ar: 'arkansas', ca: 'california',
  co: 'colorado', ct: 'connecticut', de: 'delaware', fl: 'florida', ga: 'georgia',
  hi: 'hawaii', id: 'idaho', il: 'illinois', in: 'indiana', ia: 'iowa',
  ks: 'kansas', ky: 'kentucky', la: 'louisiana', me: 'maine', md: 'maryland',
  ma: 'massachusetts', mi: 'michigan', mn: 'minnesota', ms: 'mississippi', mo: 'missouri',
  mt: 'montana', ne: 'nebraska', nv: 'nevada', nh: 'new hampshire', nj: 'new jersey',
  nm: 'new mexico', ny: 'new york', nc: 'north carolina', nd: 'north dakota', oh: 'ohio',
  ok: 'oklahoma', or: 'oregon', pa: 'pennsylvania', ri: 'rhode island', sc: 'south carolina',
  sd: 'south dakota', tn: 'tennessee', tx: 'texas', ut: 'utah', vt: 'vermont',
  va: 'virginia', wa: 'washington', wv: 'west virginia', wi: 'wisconsin', wy: 'wyoming',
  dc: 'district of columbia',
};

function loadSavedLocation(): SavedLocation | null {
  try {
    const raw = safeGetItem(WEATHER_LOC_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (typeof parsed?.lat === 'number' && typeof parsed?.lon === 'number' && parsed?.name) {
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
}

async function searchTownOrZip(rawQuery: string): Promise<SavedLocation[]> {
  const q = rawQuery.trim();
  if (!q) return [];

  let anyApiResponded = false;
  let lastError = '';

  // 1. US 5-digit ZIP code lookup via Zippopotam.us
  if (/^\d{5}$/.test(q)) {
    try {
      const res = await fetch(`https://api.zippopotam.us/us/${q}`);
      if (res.ok || res.status === 404) anyApiResponded = true;
      if (res.ok) {
        const data = await res.json();
        const place = data?.places?.[0];
        if (place) {
          const lat = parseFloat(place.latitude);
          const lon = parseFloat(place.longitude);
          const name = place['place name'] || q;
          const state = place['state abbreviation'] || place.state || '';
          if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
            return [{ name, label: state ? `${name}, ${state}` : name, lat, lon }];
          }
        }
      }
    } catch (e: any) {
      lastError = e?.message || 'Network blocked';
    }
  }

  // 2. Open-Meteo geocoding (handles "Town" and "Town, State")
  const parts = q.split(',').map((p) => p.trim()).filter(Boolean);
  const townQuery = parts[0] || q;
  const regionFilter = parts[1]?.toLowerCase() || '';
  const expandedRegion = US_STATE_ABBR[regionFilter] || regionFilter;

  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(townQuery)}&count=8&language=en&format=json`
    );
    if (res.ok) {
      anyApiResponded = true;
      const data = await res.json();
      let results: any[] = data?.results || [];
      if (expandedRegion && results.length > 0) {
        const filtered = results.filter((r) => {
          const admin = (r.admin1 || '').toLowerCase();
          const country = (r.country || '').toLowerCase();
          const cc = (r.country_code || '').toLowerCase();
          return (
            admin.includes(expandedRegion) ||
            country.includes(expandedRegion) ||
            cc === regionFilter
          );
        });
        if (filtered.length > 0) results = filtered;
      }
      if (results.length > 0) {
        return results.slice(0, 5).map((r) => ({
          name: r.name,
          label: [r.name, r.admin1, r.country_code].filter(Boolean).join(', '),
          lat: r.latitude,
          lon: r.longitude,
        }));
      }
    }
  } catch (e: any) {
    lastError = e?.message || 'Network blocked';
  }

  // 3. Fallback: Photon (OpenStreetMap) — handles small towns, villages, international postal codes
  try {
    const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=5`);
    if (res.ok) {
      anyApiResponded = true;
      const data = await res.json();
      const features: any[] = data?.features || [];
      const mapped = features
        .map((f) => {
          const [lon, lat] = f.geometry?.coordinates || [];
          const p = f.properties || {};
          const name = p.city || p.town || p.village || p.name || q;
          const label = [name, p.state, p.country].filter(Boolean).join(', ');
          if (typeof lat !== 'number' || typeof lon !== 'number') return null;
          return { name, label, lat, lon };
        })
        .filter(Boolean) as SavedLocation[];
      if (mapped.length > 0) return mapped;
    }
  } catch (e: any) {
    lastError = e?.message || 'Network blocked';
  }

  if (!anyApiResponded && lastError) {
    throw new Error(`Network blocked (${lastError}). Open this HTML in Chrome or Edge.`);
  }

  return [];
}

async function detectLocationSilently(): Promise<SavedLocation> {
  // Silent IP-based geolocation (no browser location permission popup)
  try {
    const ipRes = await fetch('https://get.geojs.io/v1/ip/geo.json');
    if (ipRes.ok) {
      const ipData = await ipRes.json();
      const lat = parseFloat(ipData.latitude);
      const lon = parseFloat(ipData.longitude);
      if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
        return {
          name: ipData.city || ipData.region || 'New York',
          lat,
          lon,
        };
      }
    }
  } catch {
    // ignore
  }

  return { name: 'New York', lat: 40.7128, lon: -74.006 };
}

export function WeatherWidget() {
  const [weather, setWeather] = useState<WeatherData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditingCity, setIsEditingCity] = useState(false);
  const [cityInput, setCityInput] = useState('');
  const [searchingCity, setSearchingCity] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<SavedLocation[]>([]);

  const fetchWeatherForLocation = useCallback(async (loc: SavedLocation) => {
    setLoading(true);
    setError(null);
    try {
      const weatherResponse = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max&timezone=auto&temperature_unit=fahrenheit`
      );
      if (!weatherResponse.ok) throw new Error('Weather API unavailable');
      const data = await weatherResponse.json();

      const currentCode = data.current?.weather_code ?? 0;
      const currentWeather = WEATHER_CODE_MAP[currentCode] || { description: 'Cloudy', icon: Cloud };

      const forecast = (data.daily?.time || []).slice(1, 4).map((time: string, index: number) => {
        const code = data.daily.weather_code[index + 1];
        const weatherInfo = WEATHER_CODE_MAP[code] || { description: 'Cloudy', icon: Cloud };
        return {
          day: format(new Date(time + 'T12:00:00'), 'EEE').toUpperCase(),
          temp: Math.round(data.daily.temperature_2m_max[index + 1]),
          icon: weatherInfo.icon,
        };
      });

      const currentTemp = Math.round(data.current.temperature_2m);
      safeSetItem('notepaddy_weather_last_temp', String(currentTemp));
      window.dispatchEvent(new CustomEvent('notepaddy:weather-temp', { detail: currentTemp }));

      setWeather({
        location: loc.name,
        current: {
          temp: currentTemp,
          description: currentWeather.description,
          icon: currentWeather.icon,
        },
        forecast,
      });
    } catch (err) {
      console.error('Failed to fetch weather:', err);
      setError('Weather unavailable');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadWeather = useCallback(async () => {
    const saved = loadSavedLocation();
    if (saved) {
      await fetchWeatherForLocation(saved);
      return;
    }
    const detected = await detectLocationSilently();
    window.dispatchEvent(new CustomEvent('notepaddy:location-changed', { detail: detected }));
    await fetchWeatherForLocation(detected);
  }, [fetchWeatherForLocation]);

  useEffect(() => {
    loadWeather();
    const interval = setInterval(loadWeather, 60 * 60 * 1000);
    return () => clearInterval(interval);
  }, [loadWeather]);

  const applyLocation = async (loc: SavedLocation) => {
    safeSetItem(WEATHER_LOC_KEY, JSON.stringify(loc));
    window.dispatchEvent(new CustomEvent('notepaddy:location-changed', { detail: loc }));
    setIsEditingCity(false);
    setCityInput('');
    setCandidates([]);
    setSearchError(null);
    await fetchWeatherForLocation(loc);
  };

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = cityInput.trim();
    if (!q) return;

    setSearchingCity(true);
    setSearchError(null);
    setCandidates([]);
    try {
      const results = await searchTownOrZip(q);
      if (results.length === 0) {
        setSearchError(`No match for "${q}". Try town name or 5-digit ZIP.`);
        return;
      }
      if (results.length === 1) {
        await applyLocation(results[0]);
      } else {
        setCandidates(results);
      }
    } catch (err: any) {
      setSearchError(err?.message || 'Lookup failed. Check internet connection.');
    } finally {
      setSearchingCity(false);
    }
  };

  if (isEditingCity) {
    return (
      <div className="bg-slate-100 dark:bg-[#16191f] p-2 rounded-lg border border-slate-300 dark:border-slate-700 space-y-1.5">
        <form onSubmit={handleCitySearch} className="flex items-center gap-1.5">
          <MapPin size={13} className="text-sky-400 shrink-0" />
          <input
            type="text"
            value={cityInput}
            onChange={(e) => {
              setCityInput(e.target.value);
              setSearchError(null);
            }}
            placeholder="Town, State or ZIP (e.g. 10001)"
            autoFocus
            className="flex-1 min-w-0 bg-transparent text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={searchingCity}
            className="p-1 rounded bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-50"
            title="Search"
          >
            {searchingCity ? <Loader2 size={11} className="animate-spin" /> : <Check size={11} />}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsEditingCity(false);
              setCandidates([]);
              setSearchError(null);
            }}
            className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white"
            title="Cancel"
          >
            <X size={11} />
          </button>
        </form>

        {searchError && <div className="text-[10px] text-red-400 px-1">{searchError}</div>}

        {candidates.length > 0 && (
          <div className="flex flex-col gap-0.5 max-h-28 overflow-y-auto pt-1 border-t border-slate-200 dark:border-slate-700/80">
            {candidates.map((c, idx) => (
              <button
                key={`${c.lat}-${c.lon}-${idx}`}
                type="button"
                onClick={() => applyLocation(c)}
                className="text-left text-[11px] px-2 py-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 truncate"
              >
                {c.label || c.name}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (loading && !weather) {
    return (
      <div className="flex items-center justify-center p-2.5 bg-slate-100 dark:bg-[#16191f] text-slate-500 dark:text-slate-400 rounded-lg border border-slate-200 dark:border-slate-700/80">
        <Loader2 size={13} className="animate-spin mr-2" />
        <span className="text-[11px]">Loading weather...</span>
      </div>
    );
  }

  if (error || !weather) {
    return (
      <div className="flex items-center justify-between px-2.5 py-2 bg-slate-100 dark:bg-[#16191f] text-slate-500 dark:text-slate-400 rounded-lg border border-slate-200 dark:border-slate-700/80 text-[11px]">
        <span>{error || 'Weather unavailable'}</span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setIsEditingCity(true)}
            className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            Set Town/ZIP
          </button>
          <button
            onClick={loadWeather}
            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
            title="Retry"
          >
            <RefreshCw size={11} />
          </button>
        </div>
      </div>
    );
  }

  const CurrentIcon = weather.current.icon;

  return (
    <div className="bg-slate-100 dark:bg-[#16191f] text-slate-900 dark:text-white py-2 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700/80 flex items-center gap-2.5">
      <div
        onClick={() => {
          setCityInput(weather.location);
          setIsEditingCity(true);
        }}
        className="flex items-center gap-2 pr-2.5 border-r border-slate-300 dark:border-slate-700/80 cursor-pointer group min-w-0"
        title="Click to change town or ZIP code"
      >
        <div className="w-7 h-7 rounded-full bg-slate-200/80 dark:bg-slate-800 flex items-center justify-center text-sky-500 dark:text-sky-400 shrink-0">
          <CurrentIcon size={16} />
        </div>
        <div className="min-w-0">
          <p className="text-[9px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate max-w-[78px] group-hover:text-sky-400 transition-colors">
            {weather.location}
          </p>
          <div className="flex items-baseline gap-1">
            <span className="text-sm font-bold leading-none">{weather.current.temp}°F</span>
            <span className="text-[9px] text-slate-500 dark:text-slate-400 truncate max-w-[52px]">
              {weather.current.description}
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1 flex justify-between gap-1">
        {weather.forecast.map((item, idx) => {
          const Icon = item.icon;
          return (
            <div key={idx} className="flex flex-col items-center gap-0.5">
              <span className="text-[8px] font-bold text-slate-500 dark:text-slate-400">{item.day}</span>
              <Icon size={11} className="text-slate-500 dark:text-slate-300" />
              <span className="text-[10px] font-semibold">{item.temp}°</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
