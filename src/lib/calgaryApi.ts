import { CityConfig } from '../config/cities';
import {
  ContextualLayerData,
  ContextualLayerPoint,
  FeedStatusMetadata,
  IncidentCategory,
  IncidentSeverity,
  NormalizedIncident,
  PreventionOverrideRecord,
} from '../types/incidents';
import { computeSolarContext, parseSocrataUtc } from './incidentEnrichment';
import { assessIncidentPreventability } from './preventability';
import {
  loadCachedIncidents,
  loadCachedLayers,
  saveCachedIncidents,
  saveCachedLayers,
} from './storage';

const CATEGORY_LABELS: Record<IncidentCategory, string> = {
  collision_pedestrian: 'Pedestrian involved',
  collision_cyclist: 'Cyclist involved',
  collision_multi_vehicle: 'Multi-vehicle collision',
  collision_two_vehicle: 'Two-vehicle collision',
  collision_rollover_single: 'Single-vehicle / rollover',
  collision_general: 'Traffic collision / incident',
  non_collision_stalled: 'Stalled / disabled vehicle',
  non_collision_closure: 'Road closure / detour',
  non_collision_construction: 'Construction / maintenance',
  non_collision_signal_hazard: 'Signal / road hazard',
};

const SEVERITY_LABELS: Record<IncidentSeverity, string> = {
  fatal: 'Fatal (documented)',
  serious_injury: 'Serious injury (documented)',
  injury: 'Injury (documented)',
  minor: 'Minor / PDO (documented)',
  unknown: 'Severity unknown',
};

export function classifyIncidentDescription(description: string): {
  isCollision: boolean;
  category: IncidentCategory;
  categoryLabel: string;
} {
  const d = description.toLowerCase();

  // Explicit non-collision filters first
  if (/\b(stalled|stall|disabled vehicle|abandoned vehicle|broken down)\b/.test(d)) {
    return { isCollision: false, category: 'non_collision_stalled', categoryLabel: CATEGORY_LABELS.non_collision_stalled };
  }
  if (/\b(construction|road work|roadwork|maintenance|paving|crews working|utility work)\b/.test(d) && !/\b(collision|crash|incident involving|vehicle incident)\b/.test(d)) {
    return { isCollision: false, category: 'non_collision_construction', categoryLabel: CATEGORY_LABELS.non_collision_construction };
  }
  if (/\b(signal out|lights out|traffic light|debris|tree down|flooding|water main|ice on|slippery|spilled|hazard)\b/.test(d) && !/\b(collision|crash|two vehicle|multi-vehicle|pedestrian|cyclist)\b/.test(d)) {
    return { isCollision: false, category: 'non_collision_signal_hazard', categoryLabel: CATEGORY_LABELS.non_collision_signal_hazard };
  }
  if (/\b(road closed|detour|closure|event closure|parade|marathon)\b/.test(d) && !/\b(collision|crash|two vehicle|multi-vehicle|pedestrian|cyclist|traffic incident)\b/.test(d)) {
    return { isCollision: false, category: 'non_collision_closure', categoryLabel: CATEGORY_LABELS.non_collision_closure };
  }

  // Vulnerable road user collisions
  if (/\b(pedestrian|ped struck)\b/.test(d)) {
    return { isCollision: true, category: 'collision_pedestrian', categoryLabel: CATEGORY_LABELS.collision_pedestrian };
  }
  if (/\b(cyclist|bicycle|bike)\b/.test(d)) {
    return { isCollision: true, category: 'collision_cyclist', categoryLabel: CATEGORY_LABELS.collision_cyclist };
  }
  if (/\b(multi-vehicle|multi vehicle|three vehicle|3 vehicle|4 vehicle|pile-up)\b/.test(d)) {
    return { isCollision: true, category: 'collision_multi_vehicle', categoryLabel: CATEGORY_LABELS.collision_multi_vehicle };
  }
  if (/\b(two vehicle|two-vehicle|2 vehicle|2-vehicle)\b/.test(d)) {
    return { isCollision: true, category: 'collision_two_vehicle', categoryLabel: CATEGORY_LABELS.collision_two_vehicle };
  }
  if (/\b(rollover|single vehicle|single-vehicle|hit a pole|into a tree|overturned)\b/.test(d)) {
    return { isCollision: true, category: 'collision_rollover_single', categoryLabel: CATEGORY_LABELS.collision_rollover_single };
  }

  // Default traffic incident = included as general collision/incident in Calgary feed
  return { isCollision: true, category: 'collision_general', categoryLabel: CATEGORY_LABELS.collision_general };
}

/**
 * Strictly documented severity only.
 * NEVER infers injury severity from traffic delays, lane closures, or EMS attendance alone.
 */
export function extractDocumentedSeverity(description: string): {
  severity: IncidentSeverity;
  severityLabel: string;
  severityNote: string;
  emsMentioned: boolean;
  policeMentioned: boolean;
} {
  const d = description.toLowerCase();
  const emsMentioned = /\b(ems|ambulance|paramedic|fire department|cfd)\b/.test(d);
  const policeMentioned = /\b(police|cps|officer)\b/.test(d);

  if (/\b(fatal|fatality|deceased|death)\b/.test(d)) {
    return {
      severity: 'fatal',
      severityLabel: SEVERITY_LABELS.fatal,
      severityNote: 'Explicitly documented as fatal in source description.',
      emsMentioned,
      policeMentioned,
    };
  }
  if (/\b(serious injur|critical injur|life-threatening|life threatening)\b/.test(d)) {
    return {
      severity: 'serious_injury',
      severityLabel: SEVERITY_LABELS.serious_injury,
      severityNote: 'Explicitly documented as serious/critical injury in source description.',
      emsMentioned,
      policeMentioned,
    };
  }
  if (/\b(injur|injured|hurt)\b/.test(d) && !/\bno injur/.test(d)) {
    return {
      severity: 'injury',
      severityLabel: SEVERITY_LABELS.injury,
      severityNote: 'Injury explicitly noted in source description (degree unspecified).',
      emsMentioned,
      policeMentioned,
    };
  }
  if (/\b(minor|no injur|property damage only|fender bender)\b/.test(d)) {
    return {
      severity: 'minor',
      severityLabel: SEVERITY_LABELS.minor,
      severityNote: 'Explicitly described as minor or no-injury.',
      emsMentioned,
      policeMentioned,
    };
  }

  return {
    severity: 'unknown',
    severityLabel: SEVERITY_LABELS.unknown,
    severityNote: emsMentioned
      ? 'EMS attendance mentioned, but injury severity is NOT inferred from emergency dispatch or lane closure.'
      : 'Calgary camera-derived traffic feed does not systematically publish injury severity.',
    emsMentioned,
    policeMentioned,
  };
}

function extractLaneBlockage(description: string): string | null {
  const match = description.match(/(blocking[^.;]*|no lanes blocked[^.;]*|on the [^.;]*shoulder[^.;]*)/i);
  return match ? match[0].trim() : null;
}

function normalizeSocrataRow(
  row: Record<string, unknown>,
  city: CityConfig,
  sourceDataset: 'current' | 'historical',
  overrides: Map<string, PreventionOverrideRecord>,
  knownActiveIds?: Set<string>
): NormalizedIncident | null {
  const fm = city.fieldMapping;
  const lat = Number(row[fm.latitude]);
  const lng = Number(row[fm.longitude]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat === 0 || lng === 0) {
    return null;
  }

  const startDate = parseSocrataUtc(String(row[fm.startUtc] ?? ''));
  if (!startDate) return null;
  const modDate = parseSocrataUtc(String(row[fm.modifiedUtc] ?? '')) || startDate;

  const title = String(row[fm.locationTitle] ?? 'Unspecified location').trim();
  const description = String(row[fm.description] ?? '').replace(/\s+/g, ' ').trim();
  const quadrant = fm.quadrant && row[fm.quadrant] ? String(row[fm.quadrant]).trim() : null;
  const rawId =
    fm.id && row[fm.id]
      ? String(row[fm.id])
      : `${startDate.toISOString()}_${lat.toFixed(5)}_${lng.toFixed(5)}`;
  const id = `${city.id}:${rawId}`;

  const cls = classifyIncidentDescription(description);
  const sev = extractDocumentedSeverity(description);
  const solar = computeSolarContext(startDate.toISOString(), lat, lng);
  const countVal = fm.count ? Number(row[fm.count]) : 1;

  const base: Omit<NormalizedIncident, 'preventability'> = {
    id,
    cityId: city.id,
    sourceDataset,
    sourceUrl:
      sourceDataset === 'current'
        ? city.apis.currentIncidentsDocsUrl
        : city.apis.historicalIncidentsDocsUrl,
    title,
    description: description || 'No description provided by source feed.',
    quadrant,
    latitude: lat,
    longitude: lng,
    startUtc: startDate.toISOString(),
    modifiedUtc: modDate.toISOString(),
    reportCount: Number.isFinite(countVal) && countVal > 0 ? countVal : 1,
    isActiveFeed: sourceDataset === 'current',
    isCollision: cls.isCollision,
    category: cls.category,
    categoryLabel: cls.categoryLabel,
    severity: sev.severity,
    severityLabel: sev.severityLabel,
    severityNote: sev.severityNote,
    emsMentioned: sev.emsMentioned,
    policeMentioned: sev.policeMentioned,
    lanesBlockedText: extractLaneBlockage(description),
    verificationStatus: sourceDataset === 'current' ? 'reported_active' : 'unverified_camera_feed',
    isNewlyArrived: sourceDataset === 'current' && knownActiveIds ? !knownActiveIds.has(id) : false,
    solar,
  };

  return {
    ...base,
    preventability: assessIncidentPreventability(base, overrides.get(id)),
  };
}

export interface FetchCityIncidentsResult {
  current: NormalizedIncident[];
  historical: NormalizedIncident[];
  meta: FeedStatusMetadata;
}

/**
 * Fetches live current + recent historical incidents directly from City of Calgary Socrata APIs.
 * Falls back ONLY to the last locally cached REAL retrieval in IndexedDB — never invents data.
 */
export async function fetchCityIncidents(
  city: CityConfig,
  overrides: Map<string, PreventionOverrideRecord>,
  opts?: { historicalLimit?: number; historicalOffset?: number; previousActiveIds?: Set<string> }
): Promise<FetchCityIncidentsResult> {
  const historicalLimit = opts?.historicalLimit ?? 500;
  const historicalOffset = opts?.historicalOffset ?? 0;
  const nowIso = new Date().toISOString();

  // Inactive expansion-ready cities return honest unavailable status without fake records
  if (city.status !== 'active' || !city.apis.currentIncidentsUrl || !city.apis.historicalIncidentsUrl) {
    return {
      current: [],
      historical: [],
      meta: {
        cityId: city.id,
        currentAvailable: false,
        historicalAvailable: false,
        currentError: `Live feed adapter for ${city.name} is not yet activated.`,
        historicalError: `Historical archive adapter for ${city.name} is not yet activated.`,
        lastSuccessfulFetchIso: null,
        lastAttemptIso: nowIso,
        mostRecentIncidentUtc: null,
        reportingDelayMinutes: null,
        activeIncidentCount: 0,
        activeCollisionCount: 0,
        historicalTotalInArchive: null,
        historicalLoadedCount: 0,
        historicalLoadedCollisionCount: 0,
        usingCachedData: false,
        dataSourceLabel: city.attribution,
        sourceLastModifiedHeader: null,
        currentPageOffset: 0,
      },
    };
  }

  let currentAvailable = false;
  let historicalAvailable = false;
  let currentError: string | null = null;
  let historicalError: string | null = null;
  let currentRecords: NormalizedIncident[] = [];
  let historicalRecords: NormalizedIncident[] = [];
  let historicalTotal: number | null = null;
  let sourceLastModifiedHeader: string | null = null;

  const currentPromise = fetch(`${city.apis.currentIncidentsUrl}?$limit=200`)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      sourceLastModifiedHeader =
        res.headers.get('X-SODA2-Truth-Last-Modified') || res.headers.get('Last-Modified');
      const rows = (await res.json()) as Record<string, unknown>[];
      currentRecords = rows
        .map((r) => normalizeSocrataRow(r, city, 'current', overrides, opts?.previousActiveIds))
        .filter((x): x is NormalizedIncident => x !== null)
        .sort((a, b) => new Date(b.startUtc).getTime() - new Date(a.startUtc).getTime());
      currentAvailable = true;
    })
    .catch((err: unknown) => {
      currentError = err instanceof Error ? err.message : 'Network error reaching current incident API';
    });

  const histUrl =
    `${city.apis.historicalIncidentsUrl}?$limit=${historicalLimit}` +
    `&$offset=${historicalOffset}&$order=${encodeURIComponent(city.fieldMapping.startUtc)}%20DESC`;
  const historicalPromise = fetch(histUrl)
    .then(async (res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const rows = (await res.json()) as Record<string, unknown>[];
      historicalRecords = rows
        .map((r) => normalizeSocrataRow(r, city, 'historical', overrides))
        .filter((x): x is NormalizedIncident => x !== null);
      historicalAvailable = true;
    })
    .catch((err: unknown) => {
      historicalError = err instanceof Error ? err.message : 'Network error reaching historical incident API';
    });

  const countPromise = fetch(`${city.apis.historicalIncidentsUrl}?$select=count(*)`)
    .then(async (res) => {
      if (!res.ok) return;
      const json = (await res.json()) as Record<string, string>[];
      const val = Number(json?.[0]?.count_1 ?? json?.[0]?.count ?? NaN);
      if (Number.isFinite(val)) historicalTotal = val;
    })
    .catch(() => {
      // Optional total count failure is harmless
    });

  await Promise.all([currentPromise, historicalPromise, countPromise]);

  // If network failed, load last real IndexedDB cached retrieval
  const cached = await loadCachedIncidents(city.id);
  let usingCachedData = false;
  if (!currentAvailable && cached?.current) {
    currentRecords = cached.current.map((inc) => ({
      ...inc,
      preventability: assessIncidentPreventability(inc, overrides.get(inc.id)),
    }));
    usingCachedData = true;
  }
  if (!historicalAvailable && cached?.historical) {
    historicalRecords = cached.historical.map((inc) => ({
      ...inc,
      preventability: assessIncidentPreventability(inc, overrides.get(inc.id)),
    }));
    historicalTotal = historicalTotal ?? cached.meta.historicalTotalInArchive;
    usingCachedData = true;
  }

  const allCombined = [...currentRecords, ...historicalRecords];
  const mostRecentMs = allCombined.reduce((max, item) => {
    const t = new Date(item.startUtc).getTime();
    return Number.isFinite(t) && t > max ? t : max;
  }, 0);
  const mostRecentIncidentUtc = mostRecentMs > 0 ? new Date(mostRecentMs).toISOString() : null;
  const reportingDelayMinutes =
    mostRecentMs > 0 ? Math.max(0, Math.round((Date.now() - mostRecentMs) / 60000)) : null;

  const meta: FeedStatusMetadata = {
    cityId: city.id,
    currentAvailable,
    historicalAvailable,
    currentError,
    historicalError,
    lastSuccessfulFetchIso:
      currentAvailable || historicalAvailable ? nowIso : cached?.meta.lastSuccessfulFetchIso || null,
    lastAttemptIso: nowIso,
    mostRecentIncidentUtc,
    reportingDelayMinutes,
    activeIncidentCount: currentRecords.length,
    activeCollisionCount: currentRecords.filter((i) => i.isCollision).length,
    historicalTotalInArchive: historicalTotal,
    historicalLoadedCount: historicalRecords.length,
    historicalLoadedCollisionCount: historicalRecords.filter((i) => i.isCollision).length,
    usingCachedData,
    dataSourceLabel: `City of Calgary Open Data (4jah-h97u & 35ra-9556)`,
    sourceLastModifiedHeader: sourceLastModifiedHeader || cached?.meta.sourceLastModifiedHeader || null,
    currentPageOffset: historicalOffset,
  };

  if (currentAvailable || historicalAvailable) {
    void saveCachedIncidents({
      cityId: city.id,
      current: currentRecords,
      historical: historicalRecords,
      meta,
      savedAt: nowIso,
    });
  }

  return { current: currentRecords, historical: historicalRecords, meta };
}

/**
 * Loads an additional older historical page using Socrata pagination ($offset & $limit).
 */
export async function fetchHistoricalPage(
  city: CityConfig,
  offset: number,
  limit: number,
  overrides: Map<string, PreventionOverrideRecord>
): Promise<NormalizedIncident[]> {
  if (city.status !== 'active' || !city.apis.historicalIncidentsUrl) return [];
  const url =
    `${city.apis.historicalIncidentsUrl}?$limit=${limit}&$offset=${offset}` +
    `&$order=${encodeURIComponent(city.fieldMapping.startUtc)}%20DESC`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const rows = (await res.json()) as Record<string, unknown>[];
  return rows
    .map((r) => normalizeSocrataRow(r, city, 'historical', overrides))
    .filter((x): x is NormalizedIncident => x !== null);
}

/**
 * Fetches Calgary contextual geographic layers on demand from City of Calgary Open Data.
 * Cached in IndexedDB to respect API usage limits and keep runtime costs $0.
 */
export async function fetchContextualLayers(
  city: CityConfig
): Promise<ContextualLayerData | null> {
  if (city.status !== 'active') return null;

  const cached = await loadCachedLayers(city.id);
  if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < 7 * 86400 * 1000) {
    return cached;
  }

  const schools: ContextualLayerPoint[] = [];
  const ctrain: ContextualLayerPoint[] = [];
  const speedFeatures: GeoJSON.Feature<GeoJSON.MultiLineString | GeoJSON.LineString>[] = [];
  const bikeFeatures: GeoJSON.Feature<GeoJSON.MultiLineString | GeoJSON.LineString>[] = [];
  const truckFeatures: GeoJSON.Feature<GeoJSON.MultiLineString | GeoJSON.LineString>[] = [];
  const commFeatures: GeoJSON.Feature<GeoJSON.MultiPolygon | GeoJSON.Polygon>[] = [];

  await Promise.allSettled([
    city.apis.schoolsUrl
      ? fetch(`${city.apis.schoolsUrl}?$limit=400`)
          .then((r) => (r.ok ? r.json() : []))
          .then((rows: Record<string, unknown>[]) => {
            for (const row of rows) {
              const pt = row.point as { coordinates?: [number, number] } | undefined;
              if (pt?.coordinates && pt.coordinates.length === 2) {
                schools.push({
                  name: String(row.name || 'School'),
                  meta: `${String(row.board || '')} · ${String(row.grades || '')}`.trim(),
                  lng: pt.coordinates[0],
                  lat: pt.coordinates[1],
                });
              }
            }
          })
      : Promise.resolve(),
    city.apis.ctrainStationsUrl
      ? fetch(`${city.apis.ctrainStationsUrl}?$limit=100`)
          .then((r) => (r.ok ? r.json() : []))
          .then((rows: Record<string, unknown>[]) => {
            for (const row of rows) {
              const pt = row.the_geom as { coordinates?: [number, number] } | undefined;
              if (pt?.coordinates && pt.coordinates.length === 2) {
                ctrain.push({
                  name: String(row.stationnam || 'CTrain Station'),
                  meta: `Route ${String(row.route || '')} · ${String(row.leg || '')} leg`.trim(),
                  lng: pt.coordinates[0],
                  lat: pt.coordinates[1],
                });
              }
            }
          })
      : Promise.resolve(),
    city.apis.speedLimitsUrl
      ? fetch(`${city.apis.speedLimitsUrl}?$limit=300&$where=speed%20>=%2050`)
          .then((r) => (r.ok ? r.json() : []))
          .then((rows: Record<string, unknown>[]) => {
            for (const row of rows) {
              const geom = row.multiline as GeoJSON.MultiLineString | undefined;
              if (geom?.type && geom.coordinates) {
                speedFeatures.push({
                  type: 'Feature',
                  properties: {
                    speed: Number(row.speed) || 50,
                    street_name: String(row.street_name || ''),
                  },
                  geometry: geom,
                });
              }
            }
          })
      : Promise.resolve(),
    city.apis.bikewaysUrl
      ? fetch(`${city.apis.bikewaysUrl}?$limit=450&$where=status%20=%20%27EXISTING%27`)
          .then((r) => (r.ok ? r.json() : []))
          .then((rows: Record<string, unknown>[]) => {
            for (const row of rows) {
              const geom = row.multilinestring as GeoJSON.MultiLineString | undefined;
              if (geom?.type && geom.coordinates) {
                bikeFeatures.push({
                  type: 'Feature',
                  properties: {
                    bicycle_class: String(row.bicycle_class || 'Bikeway'),
                    type: String(row.type || ''),
                  },
                  geometry: geom,
                });
              }
            }
          })
      : Promise.resolve(),
    city.apis.truckRoutesUrl
      ? fetch(`${city.apis.truckRoutesUrl}?$limit=450`)
          .then((r) => (r.ok ? r.json() : []))
          .then((rows: Record<string, unknown>[]) => {
            for (const row of rows) {
              const geom = row.multilinestring as GeoJSON.MultiLineString | undefined;
              if (geom?.type && geom.coordinates) {
                truckFeatures.push({
                  type: 'Feature',
                  properties: { type: String(row.type || 'Truck route') },
                  geometry: geom,
                });
              }
            }
          })
      : Promise.resolve(),
    city.apis.communityBoundariesUrl
      ? fetch(`${city.apis.communityBoundariesUrl}?$limit=260`)
          .then((r) => (r.ok ? r.json() : []))
          .then((rows: Record<string, unknown>[]) => {
            for (const row of rows) {
              const geom = row.multipolygon as GeoJSON.MultiPolygon | undefined;
              if (geom?.type && geom.coordinates) {
                commFeatures.push({
                  type: 'Feature',
                  properties: {
                    name: String(row.name || ''),
                    sector: String(row.sector || ''),
                  },
                  geometry: geom,
                });
              }
            }
          })
      : Promise.resolve(),
  ]);

  const data: ContextualLayerData = {
    schools,
    ctrain,
    speedLimitsGeoJson: { type: 'FeatureCollection', features: speedFeatures },
    bikewaysGeoJson: { type: 'FeatureCollection', features: bikeFeatures },
    truckRoutesGeoJson: { type: 'FeatureCollection', features: truckFeatures },
    communitiesGeoJson: { type: 'FeatureCollection', features: commFeatures },
    fetchedAt: new Date().toISOString(),
  };

  if (schools.length > 0 || ctrain.length > 0 || speedFeatures.length > 0) {
    void saveCachedLayers(city.id, data);
  }
  return data;
}
