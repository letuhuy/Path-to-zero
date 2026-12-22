import type { Map as StreetMap } from 'maplibre-gl';

export interface RequestAtom {
  id: string;
  entity: string;
  location: [number, number] | null;
  timestamps: { start: string; end: string | null; updated: string | null };
  observation: {
    type: 'service-request';
    category: string;
    status: string | null;
    department: string | null;
    area: string | null;
    closureReason: string | null;
    closureDays: number | null;
    firstResponseAt: string | null;
    verifiedResolutionAt: string | null;
  };
  relationships: { type: string; target: string; distanceM: number }[];
  uncertainty: string;
}

export function group(rows: RequestAtom[], key: (row: RequestAtom) => string | undefined) {
  const groups = new Map<string, RequestAtom[]>();
  for (const row of rows) {
    const id = key(row);
    if (!id) continue;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  return groups;
}

export function summary(rows: RequestAtom[]) {
  const days = rows.flatMap(r => r.observation.closureDays ?? []).sort((a, b) => a-b);
  const n = days.length;
  return {
    total: rows.length, timed: n,
    open: rows.filter(r => r.observation.status === 'Open').length,
    median: n ? (days[Math.floor((n-1)/2)] + days[Math.floor(n/2)])/2 : null,
  };
}

export function indexRequests(rows: RequestAtom[]) {
  const sites = group(rows, row => row.location?.join(','));
  const streets = group(rows, row => row.relationships.find(r => r.type === 'near-street')?.target);
  const areas = group(rows, row => row.observation.area ?? 'Unspecified');
  const points: GeoJSON.FeatureCollection<GeoJSON.Point> = {
    type: 'FeatureCollection',
    features: Array.from(sites, ([key, cases]) => ({
      type: 'Feature', geometry: { type: 'Point', coordinates: cases[0].location! },
      properties: { key, ...summary(cases) },
    })),
  };
  return { sites, streets, areas, points, rows };
}

export type MunicipalIndex = ReturnType<typeof indexRequests>;

export function addMunicipalLayers(map: StreetMap, data: MunicipalIndex) {
  map.addSource('requests', {
    type: 'geojson', data: data.points,
    attribution: '<a href="https://opendata.vancouver.ca/explore/dataset/3-1-1-service-requests/">City of Vancouver · 3-1-1</a>',
  });
  map.addLayer({
    id: 'response', type: 'circle', source: 'requests', layout: { visibility: 'none' },
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2.5, 15, 8],
      'circle-opacity': 0.08, 'circle-stroke-width': 1.7,
      'circle-stroke-color': ['case', ['==', ['get', 'timed'], 0], '#94a3b8',
        ['step', ['number', ['get', 'median'], 0], '#60a5fa', 8, '#fbbf24', 31, '#fb7185']],
    },
  });
  map.addLayer({
    id: 'problems', type: 'circle', source: 'requests', layout: { visibility: 'none' },
    paint: {
      'circle-color': '#d8b4fe', 'circle-opacity': 0.9,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 1.6, 15, 5],
    },
  });
}
