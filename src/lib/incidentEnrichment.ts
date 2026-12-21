import {
  ContextualLayerData,
  NearbyContextSummary,
  NormalizedIncident,
  ObservedWeather,
  SolarContext,
} from '../types/incidents';
import { CityConfig } from '../config/cities';
import { loadCachedWeather, saveCachedWeather } from './storage';

/** Parse Socrata UTC timestamp strings reliably (handles both space and 'T' formats). */
export function parseSocrataUtc(raw?: string | null): Date | null {
  if (!raw || typeof raw !== 'string') return null;
  let cleaned = raw.trim();
  if (!cleaned) return null;

  // Format A (4jah-h97u): "2026-12-20 08:32:34+00:00"
  if (cleaned.includes(' ') && !cleaned.includes('T')) {
    cleaned = cleaned.replace(' ', 'T');
  }
  // Format B (35ra-9556): "2026-12-20T09:17:17.000" (no tz suffix — explicitly UTC per field name start_dt_utc)
  if (!/[zZ]$|[+-]\d{2}:?\d{2}$/.test(cleaned)) {
    cleaned = `${cleaned}Z`;
  }
  const d = new Date(cleaned);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Format UTC ISO date into the city's local timezone (handles MST/MDT DST correctly). */
export function formatLocalDateTime(
  isoUtc: string | null | undefined,
  timeZone: string,
  opts?: { dateOnly?: boolean; timeOnly?: boolean; short?: boolean }
): string {
  if (!isoUtc) return 'Unknown time';
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) return 'Unknown time';

  try {
    if (opts?.dateOnly) {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(d);
    }
    if (opts?.timeOnly) {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        timeZoneName: 'short',
      }).format(d);
    }
    if (opts?.short) {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone,
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(d);
    }
    return new Intl.DateTimeFormat('en-CA', {
      timeZone,
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      timeZoneName: 'short',
    }).format(d);
  } catch {
    return d.toISOString();
  }
}

export function formatRelativeTime(isoUtc: string | null | undefined, nowMs = Date.now()): string {
  if (!isoUtc) return 'Unknown';
  const t = new Date(isoUtc).getTime();
  if (Number.isNaN(t)) return 'Unknown';
  const diffSec = Math.round((nowMs - t) / 1000);
  if (diffSec < 0) return 'Just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 48) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 60) return `${diffDay}d ago`;
  const diffMo = Math.floor(diffDay / 30);
  return `${diffMo}mo ago`;
}

export function getLocalDateParts(
  isoUtc: string,
  timeZone: string
): { hour: number; month: number; weekday: number; dateKey: string } {
  const d = new Date(isoUtc);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hour12: false,
    weekday: 'short',
  }).formatToParts(d);

  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  const hourRaw = Number(get('hour'));
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const month = Number(get('month'));
  const wdMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    hour: Number.isNaN(hour) ? 0 : hour,
    month: Number.isNaN(month) ? 1 : month,
    weekday: wdMap[get('weekday')] ?? 0,
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
  };
}

/** Simplified NOAA solar position calculator for glare & darkness estimation. */
export function computeSolarContext(isoUtc: string, lat: number, lng: number): SolarContext {
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) {
    return {
      elevationDeg: 0,
      azimuthDeg: 0,
      daylightState: 'darkness',
      glarePotential: 'none',
      note: 'Solar position unavailable (invalid timestamp).',
    };
  }

  const rad = Math.PI / 180;
  const deg = 180 / Math.PI;
  const startOfYear = Date.UTC(d.getUTCFullYear(), 0, 1);
  const dayOfYear = Math.floor((d.getTime() - startOfYear) / 86400000) + 1;
  const utcHours = d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600;

  // Fractional year (radians)
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (utcHours - 12) / 24);
  const eqtime =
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

  const timeOffset = eqtime + 4 * lng;
  const tst = utcHours * 60 + timeOffset;
  const ha = (tst / 4 - 180) * rad;

  const latR = lat * rad;
  const sinElev = Math.sin(latR) * Math.sin(decl) + Math.cos(latR) * Math.cos(decl) * Math.cos(ha);
  const elevationDeg = Math.asin(Math.max(-1, Math.min(1, sinElev))) * deg;

  const cosAz =
    (Math.sin(decl) - Math.sin(latR) * sinElev) /
    (Math.cos(latR) * Math.cos(elevationDeg * rad) || 1e-6);
  let azimuthDeg = Math.acos(Math.max(-1, Math.min(1, cosAz))) * deg;
  if (Math.sin(ha) > 0) azimuthDeg = 360 - azimuthDeg;

  let daylightState: SolarContext['daylightState'] = 'daylight';
  let glarePotential: SolarContext['glarePotential'] = 'none';
  let note = 'Full daylight; normal sun angle.';

  if (elevationDeg < -6) {
    daylightState = 'darkness';
    glarePotential = 'none';
    note = 'Nighttime darkness (solar elevation below -6°); headlight/street-lighting visibility context applies.';
  } else if (elevationDeg < 0) {
    daylightState = 'twilight';
    glarePotential = 'low';
    note = 'Civil twilight; rapidly dropping ambient contrast for pedestrians and cyclists.';
  } else if (elevationDeg <= 15) {
    daylightState = 'daylight';
    glarePotential = 'elevated';
    note = `Low sun angle (${elevationDeg.toFixed(1)}°) — elevated glare potential on aligned arterial approaches.`;
  } else if (elevationDeg <= 24) {
    daylightState = 'daylight';
    glarePotential = 'moderate';
    note = `Moderate sun angle (${elevationDeg.toFixed(1)}°) — partial low-angle glare possible.`;
  } else {
    note = `Solar elevation ${elevationDeg.toFixed(1)}° (modelled solar geometry; does not establish causation).`;
  }

  return {
    elevationDeg: Math.round(elevationDeg * 10) / 10,
    azimuthDeg: Math.round(azimuthDeg),
    daylightState,
    glarePotential,
    note,
  };
}

export function decodeWmoWeatherCode(code: number | null | undefined): string {
  if (code === null || code === undefined) return 'Unavailable';
  if (code === 0) return 'Clear sky';
  if (code <= 3) return 'Partly cloudy / overcast';
  if (code === 45 || code === 48) return 'Fog / freezing fog';
  if (code >= 51 && code <= 57) return 'Drizzle / freezing drizzle';
  if (code >= 61 && code <= 65) return 'Rain';
  if (code === 66 || code === 67) return 'Freezing rain';
  if (code >= 71 && code <= 77) return 'Snow / ice grains';
  if (code >= 80 && code <= 82) return 'Rain showers';
  if (code === 85 || code === 86) return 'Snow showers';
  if (code >= 95) return 'Thunderstorm';
  return `Weather code ${code}`;
}

export async function fetchCurrentCityWeather(city: CityConfig): Promise<ObservedWeather | null> {
  if (!city.apis.weatherCurrentUrl) return null;
  const cacheKey = `current-${city.id}`;
  const cached = await loadCachedWeather(cacheKey);
  if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < 15 * 60 * 1000) {
    return cached;
  }

  try {
    const res = await fetch(city.apis.weatherCurrentUrl);
    if (!res.ok) return cached || null;
    const json = await res.json();
    const cur = json?.current;
    if (!cur) return cached || null;

    const temp = typeof cur.temperature_2m === 'number' ? cur.temperature_2m : null;
    const snow = typeof cur.snowfall === 'number' ? cur.snowfall : null;
    const precip = typeof cur.precipitation === 'number' ? cur.precipitation : null;
    const code = typeof cur.weather_code === 'number' ? cur.weather_code : null;
    const weather: ObservedWeather = {
      timestampIso: cur.time || new Date().toISOString(),
      temperatureC: temp,
      precipitationMm: precip,
      snowfallCm: snow,
      weatherCode: code,
      conditionLabel: decodeWmoWeatherCode(code),
      windSpeedKmh: typeof cur.wind_speed_10m === 'number' ? cur.wind_speed_10m : null,
      visibilityM: typeof cur.visibility === 'number' ? cur.visibility : null,
      potentialSnowIce: Boolean(
        (temp !== null && temp <= 0.5 && ((precip ?? 0) > 0 || (snow ?? 0) > 0)) ||
          (code !== null && [48, 56, 57, 66, 67, 71, 73, 75, 77, 85, 86].includes(code))
      ),
      source: 'open-meteo-current',
      fetchedAt: new Date().toISOString(),
    };
    void saveCachedWeather(cacheKey, weather);
    return weather;
  } catch {
    return cached || null;
  }
}

export async function fetchHistoricalIncidentWeather(
  city: CityConfig,
  incident: NormalizedIncident
): Promise<ObservedWeather | null> {
  if (!city.apis.weatherArchiveUrl) return null;
  const parts = getLocalDateParts(incident.startUtc, city.timeZone);
  const cacheKey = `hist-${city.id}-${parts.dateKey}-${parts.hour}`;
  const cached = await loadCachedWeather(cacheKey);
  if (cached) return cached;

  // Open-Meteo archive handles past dates (avoid future or same-day lag via current fallback)
  const ageMs = Date.now() - new Date(incident.startUtc).getTime();
  if (ageMs < 48 * 3600 * 1000) {
    return fetchCurrentCityWeather(city);
  }

  try {
    const url =
      `${city.apis.weatherArchiveUrl}?latitude=${incident.latitude.toFixed(3)}` +
      `&longitude=${incident.longitude.toFixed(3)}` +
      `&start_date=${parts.dateKey}&end_date=${parts.dateKey}` +
      `&hourly=temperature_2m,precipitation,snowfall,weather_code,wind_speed_10m` +
      `&timezone=${encodeURIComponent(city.timeZone)}`;

    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    const hourly = json?.hourly;
    if (!hourly || !Array.isArray(hourly.time) || hourly.time.length === 0) return null;

    const idx = Math.min(Math.max(0, parts.hour), hourly.time.length - 1);
    const temp = typeof hourly.temperature_2m?.[idx] === 'number' ? hourly.temperature_2m[idx] : null;
    const precip = typeof hourly.precipitation?.[idx] === 'number' ? hourly.precipitation[idx] : null;
    const snow = typeof hourly.snowfall?.[idx] === 'number' ? hourly.snowfall[idx] : null;
    const code = typeof hourly.weather_code?.[idx] === 'number' ? hourly.weather_code[idx] : null;
    const wind = typeof hourly.wind_speed_10m?.[idx] === 'number' ? hourly.wind_speed_10m[idx] : null;

    const weather: ObservedWeather = {
      timestampIso: hourly.time[idx],
      temperatureC: temp,
      precipitationMm: precip,
      snowfallCm: snow,
      weatherCode: code,
      conditionLabel: decodeWmoWeatherCode(code),
      windSpeedKmh: wind,
      visibilityM: null,
      potentialSnowIce: Boolean(
        (temp !== null && temp <= 0.5 && ((precip ?? 0) > 0 || (snow ?? 0) > 0)) ||
          (code !== null && [48, 56, 57, 66, 67, 71, 73, 75, 77, 85, 86].includes(code))
      ),
      source: 'open-meteo-archive',
      fetchedAt: new Date().toISOString(),
    };
    void saveCachedWeather(cacheKey, weather);
    return weather;
  } catch {
    return null;
  }
}

export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function nearestPointToLine(
  lat: number,
  lng: number,
  geom: GeoJSON.MultiLineString | GeoJSON.LineString
): number {
  const lines = geom.type === 'LineString' ? [geom.coordinates] : geom.coordinates;
  let best = Infinity;
  for (const line of lines) {
    // Stride large lines lightly for performance
    const step = line.length > 60 ? 3 : 1;
    for (let i = 0; i < line.length; i += step) {
      const [x, y] = line[i];
      const d = haversineMeters(lat, lng, y, x);
      if (d < best) best = d;
    }
  }
  return best;
}

export function inferRoadTypeFromTitle(title: string): string {
  const lower = title.toLowerCase();
  if (/deerfoot|stoney|ring road|highway/.test(lower)) return 'Provincial / Expressway corridor';
  if (/glenmore|crowchild|sarcee|macleod|bow trail|blackfoot|shaganappi|john laurie|barlow|memorial/.test(lower)) {
    return 'High-speed arterial / expressway';
  }
  if (/avenue|street|boulevard|road|drive/.test(lower) && /\band\b|\bat\b/.test(lower)) {
    return 'Signalized or arterial intersection';
  }
  return 'Urban roadway (verify geometry)';
}

export function enrichIncidentContext(
  incident: NormalizedIncident,
  allHistorical: NormalizedIncident[],
  layers: ContextualLayerData | null
): NearbyContextSummary {
  let c250 = 0;
  let c500 = 0;
  for (const other of allHistorical) {
    if (other.id === incident.id || !other.isCollision) continue;
    // Fast bounding-box pre-filter
    if (Math.abs(other.latitude - incident.latitude) > 0.006) continue;
    if (Math.abs(other.longitude - incident.longitude) > 0.009) continue;
    const dist = haversineMeters(
      incident.latitude,
      incident.longitude,
      other.latitude,
      other.longitude
    );
    if (dist <= 500) c500 += 1;
    if (dist <= 250) c250 += 1;
  }

  const nearbySchools: { name: string; distanceM: number }[] = [];
  const nearbyCTrain: { name: string; distanceM: number }[] = [];
  let nearestSpeedLimitKmh: number | null = null;
  let nearestSpeedStreet: string | null = null;
  let onBikeway = false;
  let onTruckRoute = false;

  if (layers) {
    for (const s of layers.schools) {
      if (Math.abs(s.lat - incident.latitude) > 0.008 || Math.abs(s.lng - incident.longitude) > 0.012) continue;
      const dist = haversineMeters(incident.latitude, incident.longitude, s.lat, s.lng);
      if (dist <= 500) nearbySchools.push({ name: s.name, distanceM: Math.round(dist) });
    }
    nearbySchools.sort((a, b) => a.distanceM - b.distanceM);

    for (const c of layers.ctrain) {
      if (Math.abs(c.lat - incident.latitude) > 0.01 || Math.abs(c.lng - incident.longitude) > 0.015) continue;
      const dist = haversineMeters(incident.latitude, incident.longitude, c.lat, c.lng);
      if (dist <= 650) nearbyCTrain.push({ name: c.name, distanceM: Math.round(dist) });
    }
    nearbyCTrain.sort((a, b) => a.distanceM - b.distanceM);

    let bestSpeedDist = 110;
    for (const f of layers.speedLimitsGeoJson.features) {
      const dist = nearestPointToLine(incident.latitude, incident.longitude, f.geometry);
      if (dist < bestSpeedDist) {
        bestSpeedDist = dist;
        const spd = Number(f.properties?.speed);
        nearestSpeedLimitKmh = Number.isFinite(spd) && spd > 0 ? spd : null;
        nearestSpeedStreet = String(f.properties?.street_name || '');
      }
    }

    for (const f of layers.bikewaysGeoJson.features) {
      if (nearestPointToLine(incident.latitude, incident.longitude, f.geometry) <= 75) {
        onBikeway = true;
        break;
      }
    }

    for (const f of layers.truckRoutesGeoJson.features) {
      if (nearestPointToLine(incident.latitude, incident.longitude, f.geometry) <= 85) {
        onTruckRoute = true;
        break;
      }
    }
  }

  return {
    nearbySchools: nearbySchools.slice(0, 3),
    nearbyCTrain: nearbyCTrain.slice(0, 3),
    nearestSpeedLimitKmh,
    nearestSpeedStreet,
    onBikeway,
    onTruckRoute,
    nearbyHistoricalCollisions250m: c250,
    nearbyHistoricalCollisions500m: c500,
    roadTypeGuess: inferRoadTypeFromTitle(incident.title),
  };
}
