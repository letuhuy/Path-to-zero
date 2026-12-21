import { DataOrigin } from '../types/schema';

export interface CalgaryAnnualRecord {
  year: number;
  archiveIncidents: number;
  dataNote: string;
  origin: DataOrigin;
  isPartialYear?: boolean;
}

/**
 * Verified annual record counts queried directly from City of Calgary Open Data
 * resource 35ra-9556 (Traffic Incidents archive) via Socrata $select=date_extract_y(start_dt_utc),count(*).
 * NOTE: Unofficial camera-based archive — reflects disruptions/collisions visible to traffic cameras,
 * NOT official police-reported injury/fatality totals.
 */
export const CALGARY_ANNUAL_ARCHIVE_COUNTS: CalgaryAnnualRecord[] = [
  { year: 2016, archiveIncidents: 311, isPartialYear: true, origin: 'open_data', dataNote: 'Partial year — archive begins Dec 6, 2016.' },
  { year: 2017, archiveIncidents: 5266, origin: 'open_data', dataNote: '35ra-9556 camera-derived traffic incident archive.' },
  { year: 2018, archiveIncidents: 6569, origin: 'open_data', dataNote: '35ra-9556 camera-derived traffic incident archive.' },
  { year: 2019, archiveIncidents: 4629, origin: 'open_data', dataNote: 'Drop reflects potential archive/script gaps noted by City of Calgary metadata.' },
  { year: 2020, archiveIncidents: 5775, origin: 'open_data', dataNote: 'Pandemic-era travel shift; camera coverage caveats apply.' },
  { year: 2021, archiveIncidents: 6988, origin: 'open_data', dataNote: '40 km/h residential default took effect May 31, 2021 (unposted local streets).' },
  { year: 2022, archiveIncidents: 7575, origin: 'open_data', dataNote: '35ra-9556 camera-derived traffic incident archive.' },
  { year: 2023, archiveIncidents: 7230, origin: 'open_data', dataNote: '35ra-9556 camera-derived traffic incident archive.' },
  { year: 2024, archiveIncidents: 7482, origin: 'open_data', dataNote: '35ra-9556 camera-derived traffic incident archive.' },
  { year: 2025, archiveIncidents: 7015, origin: 'open_data', dataNote: '35ra-9556 camera-derived traffic incident archive.' },
  { year: 2026, archiveIncidents: 7978, isPartialYear: true, origin: 'open_data', dataNote: 'Year-to-date snapshot retrieved Dec 20, 2026 (live total updates from API).' },
];

export const CALGARY_COMMUNITIES = [
  'Beltline',
  'Downtown Commercial Core',
  'Bridgeland / Riverside',
  'Kensington / Sunnyside',
  'Inglewood',
  'Mission / Cliff Bungalow',
  'Marlborough / NE',
  'Bowness / Montgomery',
  'Varsity / Brentwood',
  'Altadore / Marda Loop',
  'Forest Lawn',
  'Seton / Auburn Bay',
  'Tuscany / Rocky Ridge',
  'Shawnessy / Somerset',
  'Deerfoot / Memorial Corridor',
  'Glenmore / Macleod Corridor',
];

export const CALGARY_POLICY_MILESTONES = [
  { date: '2016-12', label: 'Traffic Incidents open archive begins (35ra-9556)' },
  { date: '2021-05-31', label: 'Default residential speed limit lowered 50 → 40 km/h' },
  { date: '2024', label: 'Calgary Safer Mobility Plan prioritizes Vision Zero corridors' },
  { date: '2025–2026', label: 'Alberta photo-radar restrictions reshape automated enforcement' },
];
