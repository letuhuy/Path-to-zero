export interface CityApiConfig {
  currentIncidentsUrl: string;
  currentIncidentsDocsUrl: string;
  historicalIncidentsUrl: string;
  historicalIncidentsDocsUrl: string;
  trafficCountsUrl?: string;
  weatherCurrentUrl?: string;
  weatherArchiveUrl?: string;
  speedLimitsUrl?: string;
  ctrainStationsUrl?: string;
  schoolsUrl?: string;
  bikewaysUrl?: string;
  truckRoutesUrl?: string;
  communityBoundariesUrl?: string;
}

export interface CityFieldMapping {
  locationTitle: string;
  description: string;
  startUtc: string;
  modifiedUtc: string;
  latitude: string;
  longitude: string;
  quadrant?: string;
  id?: string;
  count?: string;
}

export interface CityConfig {
  id: string;
  name: string;
  shortName: string;
  observatoryTitle: string;
  subtitle: string;
  provinceOrState: string;
  country: string;
  status: 'active' | 'expansion_ready';
  center: [number, number]; // [lng, lat]
  defaultZoom: number;
  bounds: [[number, number], [number, number]];
  timeZone: string;
  updateIntervalMs: number;
  apis: CityApiConfig;
  fieldMapping: CityFieldMapping;
  licence: string;
  attribution: string;
  coverageCaveat: string;
  residentialSpeedDefaultKmh: number;
  residentialSpeedNote: string;
  institutions: string[];
  keyPolicies: string[];
  quadrants: string[];
}

export const CITY_CONFIGS: CityConfig[] = [
  {
    id: 'calgary',
    name: 'Calgary',
    shortName: 'Calgary',
    observatoryTitle: 'Calgary Collision Observatory',
    subtitle: 'Every collision is an opportunity to prevent the next one.',
    provinceOrState: 'Alberta',
    country: 'Canada',
    status: 'active',
    center: [-114.0719, 51.0447],
    defaultZoom: 10.7,
    bounds: [
      [-114.35, 50.83],
      [-113.84, 51.23],
    ],
    timeZone: 'America/Edmonton',
    updateIntervalMs: 10 * 60 * 1000, // 10 minutes
    apis: {
      currentIncidentsUrl: 'https://data.calgary.ca/resource/4jah-h97u.json',
      currentIncidentsDocsUrl: 'https://data.calgary.ca/Transportation-Transit/Current-Traffic-Incidents/4jah-h97u',
      historicalIncidentsUrl: 'https://data.calgary.ca/resource/35ra-9556.json',
      historicalIncidentsDocsUrl: 'https://data.calgary.ca/Transportation-Transit/Traffic-Incidents/35ra-9556',
      trafficCountsUrl: 'https://trafficcounts.calgary.ca/',
      weatherCurrentUrl:
        'https://api.open-meteo.com/v1/forecast?latitude=51.0447&longitude=-114.0719&current=temperature_2m,precipitation,snowfall,weather_code,wind_speed_10m,visibility&timezone=America%2FEdmonton',
      weatherArchiveUrl: 'https://archive-api.open-meteo.com/v1/archive',
      speedLimitsUrl: 'https://data.calgary.ca/resource/2bwu-t32v.json',
      ctrainStationsUrl: 'https://data.calgary.ca/resource/2axz-xm4q.json',
      schoolsUrl: 'https://data.calgary.ca/resource/fd9t-tdn2.json',
      bikewaysUrl: 'https://data.calgary.ca/resource/jjqk-9b73.json',
      truckRoutesUrl: 'https://data.calgary.ca/resource/yqm7-vj8i.json',
      communityBoundariesUrl: 'https://data.calgary.ca/resource/surr-xmvs.json',
    },
    fieldMapping: {
      locationTitle: 'incident_info',
      description: 'description',
      startUtc: 'start_dt_utc',
      modifiedUtc: 'modified_dt_utc',
      latitude: 'latitude',
      longitude: 'longitude',
      quadrant: 'quadrant',
      id: 'id',
      count: 'count',
    },
    licence: 'Open Government Licence – City of Calgary',
    attribution: 'The City of Calgary Open Data Portal & Open-Meteo',
    coverageCaveat:
      'Unofficial archive derived primarily from areas with traffic cameras. Unverified collisions, gaps from system outages, and missing injury-severity fields occur. Absence from the current feed does not mean a road hazard is resolved.',
    residentialSpeedDefaultKmh: 40,
    residentialSpeedNote: 'Unposted residential streets defaulted from 50 km/h to 40 km/h effective May 31, 2021.',
    institutions: [
      'Calgary City Council',
      'City of Calgary Mobility / Transportation',
      'Calgary Police Service',
      'Calgary Transit',
      'Alberta Transportation and Economic Corridors',
      'Government of Alberta',
      'Alberta Health Services (EMS)',
      'Auto Insurance Industry',
      'Vehicle Manufacturers',
      'Community Associations',
    ],
    keyPolicies: [
      'Safer Mobility Plan (Vision Zero)',
      '40 km/h Default Residential Speed Limit (2021)',
      'Alberta Traffic Safety Act (automated enforcement limits)',
      'Snow and Ice Control (SNIC) Policy',
    ],
    quadrants: ['NW', 'NE', 'SW', 'SE'],
  },
  {
    id: 'vancouver',
    name: 'Vancouver',
    shortName: 'Vancouver',
    observatoryTitle: 'Vancouver Collision Observatory',
    subtitle: 'Adapter preserved for future open-feed activation.',
    provinceOrState: 'British Columbia',
    country: 'Canada',
    status: 'expansion_ready',
    center: [-123.1207, 49.2827],
    defaultZoom: 11.4,
    bounds: [
      [-123.28, 49.19],
      [-123.01, 49.33],
    ],
    timeZone: 'America/Vancouver',
    updateIntervalMs: 10 * 60 * 1000,
    apis: {
      currentIncidentsUrl: '',
      currentIncidentsDocsUrl: 'https://opendata.vancouver.ca/',
      historicalIncidentsUrl: '',
      historicalIncidentsDocsUrl: 'https://www.icbc.com/about-icbc/newsroom/Pages/Statistics.aspx',
    },
    fieldMapping: {
      locationTitle: 'location',
      description: 'description',
      startUtc: 'start_utc',
      modifiedUtc: 'modified_utc',
      latitude: 'latitude',
      longitude: 'longitude',
    },
    licence: 'Open Government Licence – Vancouver (planned)',
    attribution: 'City of Vancouver / ICBC (expansion adapter)',
    coverageCaveat: 'Live collision feed adapter is not yet activated for Vancouver.',
    residentialSpeedDefaultKmh: 50,
    residentialSpeedNote: 'Slow Zones (30 km/h) implemented in selected neighbourhoods.',
    institutions: ['Vancouver City Council', 'City Engineering', 'VPD', 'TransLink', 'ICBC', 'BC MoTT'],
    keyPolicies: ['Moving Towards Zero'],
    quadrants: ['Downtown', 'East', 'West', 'South'],
  },
  {
    id: 'ottawa',
    name: 'Ottawa',
    shortName: 'Ottawa',
    observatoryTitle: 'Ottawa Collision Observatory',
    subtitle: 'Modular adapter slot ready for City of Ottawa Open Data.',
    provinceOrState: 'Ontario',
    country: 'Canada',
    status: 'expansion_ready',
    center: [-75.6972, 45.4215],
    defaultZoom: 11.0,
    bounds: [
      [-76.0, 45.2],
      [-75.3, 45.6],
    ],
    timeZone: 'America/Toronto',
    updateIntervalMs: 10 * 60 * 1000,
    apis: {
      currentIncidentsUrl: '',
      currentIncidentsDocsUrl: 'https://open.ottawa.ca/',
      historicalIncidentsUrl: '',
      historicalIncidentsDocsUrl: 'https://open.ottawa.ca/',
    },
    fieldMapping: {
      locationTitle: 'location',
      description: 'description',
      startUtc: 'start_utc',
      modifiedUtc: 'modified_utc',
      latitude: 'latitude',
      longitude: 'longitude',
    },
    licence: 'Open Government Licence – City of Ottawa (planned)',
    attribution: 'City of Ottawa Open Data (expansion adapter)',
    coverageCaveat: 'Adapter schema defined; live feed not yet connected.',
    residentialSpeedDefaultKmh: 40,
    residentialSpeedNote: 'Gateway speed zones deployed selectively.',
    institutions: ['Ottawa City Council', 'Ottawa Police Service', 'OC Transpo', 'Ontario MTO'],
    keyPolicies: ['Ottawa Road Safety Action Plan'],
    quadrants: ['Central', 'East', 'West', 'South'],
  },
  {
    id: 'austin',
    name: 'Austin',
    shortName: 'Austin',
    observatoryTitle: 'Austin Collision Observatory',
    subtitle: 'Modular Socrata adapter slot ready for City of Austin Traffic Incidents.',
    provinceOrState: 'Texas',
    country: 'United States',
    status: 'expansion_ready',
    center: [-97.7431, 30.2672],
    defaultZoom: 11.2,
    bounds: [
      [-98.0, 30.05],
      [-97.5, 30.52],
    ],
    timeZone: 'America/Chicago',
    updateIntervalMs: 10 * 60 * 1000,
    apis: {
      currentIncidentsUrl: '',
      currentIncidentsDocsUrl: 'https://data.austintexas.gov/',
      historicalIncidentsUrl: '',
      historicalIncidentsDocsUrl: 'https://data.austintexas.gov/',
    },
    fieldMapping: {
      locationTitle: 'address',
      description: 'issue_reported',
      startUtc: 'published_date',
      modifiedUtc: 'traffic_report_status_date_time',
      latitude: 'latitude',
      longitude: 'longitude',
    },
    licence: 'City of Austin Open Data (planned)',
    attribution: 'Austin Transportation & Public Works (expansion adapter)',
    coverageCaveat: 'Adapter schema defined; live feed not yet connected.',
    residentialSpeedDefaultKmh: 48,
    residentialSpeedNote: '30 mph default residential (48 km/h); Vision Zero high-injury network active.',
    institutions: ['Austin City Council', 'Austin Transportation & Public Works', 'Austin Police', 'TxDOT'],
    keyPolicies: ['Austin Vision Zero Action Plan'],
    quadrants: ['Central', 'North', 'South', 'East', 'West'],
  },
];

export const DEFAULT_CITY_ID = 'vancouver';

export function getCityConfig(cityId: string): CityConfig {
  return CITY_CONFIGS.find((c) => c.id === cityId) || CITY_CONFIGS[0];
}
