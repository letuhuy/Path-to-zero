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
    id: 'vancouver',
    name: 'Vancouver',
    shortName: 'Vancouver',
    observatoryTitle: 'Vancouver Collision Observatory',
    subtitle: 'Historical street intelligence and collision evidence.',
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
    licence: 'Open Government Licence – Vancouver',
    attribution: 'City of Vancouver / ICBC',
    coverageCaveat: 'No verified live collision feed; historical aggregates are available on the OSIN street map.',
    residentialSpeedDefaultKmh: 50,
    residentialSpeedNote: 'Slow Zones (30 km/h) implemented in selected neighbourhoods.',
    institutions: ['Vancouver City Council', 'City Engineering', 'VPD', 'TransLink', 'ICBC', 'BC MoTT'],
    keyPolicies: ['Moving Towards Zero'],
    quadrants: ['Downtown', 'East', 'West', 'South'],
  },
];
export const DEFAULT_CITY_ID = 'vancouver';

export function getCityConfig(cityId: string): CityConfig {
  return CITY_CONFIGS.find((c) => c.id === cityId) || CITY_CONFIGS[0];
}
