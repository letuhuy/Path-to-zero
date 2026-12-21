export type IncidentSeverity =
  | 'fatal'
  | 'serious_injury'
  | 'injury'
  | 'minor'
  | 'unknown';

export type PreventabilityLevel =
  | 'strong'
  | 'likely'
  | 'plausible'
  | 'limited'
  | 'insufficient';

export type IncidentCategory =
  | 'collision_pedestrian'
  | 'collision_cyclist'
  | 'collision_multi_vehicle'
  | 'collision_two_vehicle'
  | 'collision_rollover_single'
  | 'collision_general'
  | 'non_collision_stalled'
  | 'non_collision_closure'
  | 'non_collision_construction'
  | 'non_collision_signal_hazard';

export type ObservatoryColorMode =
  | 'preventability'
  | 'severity'
  | 'recency'
  | 'category';

export type ObservatoryTimeRange =
  | 'current'
  | '24h'
  | '7d'
  | '30d'
  | '1y'
  | 'custom'
  | 'all';

export type ObservatorySortMode =
  | 'recency'
  | 'severity'
  | 'preventability'
  | 'location';

export interface ProposedPrevention {
  id: string;
  title: string;
  mechanism: string;
  targetOutcome: 'prevent_collision' | 'reduce_severity' | 'prevent_fatality';
  scientificEvidence: string;
  localCircumstances: string;
  missingInformation: string[];
  evidenceConfidence: 'strong' | 'moderate' | 'emerging' | 'insufficient';
  estimatedCostBand: string;
  responsibleInstitution: string;
  implementationFeasibility: 'high' | 'moderate' | 'low' | 'unknown';
  controllerId: string;
  obstacleBranchId: string;
  interventionId?: string;
}

export interface PreventabilityAssessment {
  level: PreventabilityLevel;
  label: string;
  summary: string;
  confidence: 'high' | 'moderate' | 'low' | 'insufficient';
  evidenceStatus: 'assessed' | 'provisional' | 'insufficient_information';
  proposals: ProposedPrevention[];
  missingInformation: string[];
  userUpdated?: boolean;
  userNote?: string;
  updatedAt?: string;
}

export interface ObservedWeather {
  timestampIso: string;
  temperatureC: number | null;
  precipitationMm: number | null;
  snowfallCm: number | null;
  weatherCode: number | null;
  conditionLabel: string;
  windSpeedKmh: number | null;
  visibilityM: number | null;
  potentialSnowIce: boolean;
  source: 'open-meteo-current' | 'open-meteo-archive';
  fetchedAt: string;
}

export interface SolarContext {
  elevationDeg: number;
  azimuthDeg: number;
  daylightState: 'daylight' | 'twilight' | 'darkness';
  glarePotential: 'elevated' | 'moderate' | 'low' | 'none';
  note: string;
}

export interface NearbyContextSummary {
  nearbySchools: { name: string; distanceM: number }[];
  nearbyCTrain: { name: string; distanceM: number }[];
  nearestSpeedLimitKmh: number | null;
  nearestSpeedStreet: string | null;
  onBikeway: boolean;
  onTruckRoute: boolean;
  nearbyHistoricalCollisions250m: number;
  nearbyHistoricalCollisions500m: number;
  roadTypeGuess: string;
}

export interface NormalizedIncident {
  id: string;
  cityId: string;
  sourceDataset: 'current' | 'historical';
  sourceUrl: string;
  title: string; // e.g., incident_info
  description: string;
  quadrant: string | null;
  latitude: number;
  longitude: number;
  startUtc: string; // ISO UTC string
  modifiedUtc: string; // ISO UTC string
  reportCount: number;
  isActiveFeed: boolean;
  isCollision: boolean;
  category: IncidentCategory;
  categoryLabel: string;
  severity: IncidentSeverity;
  severityLabel: string;
  severityNote: string; // Explains why severity is documented or unknown
  emsMentioned: boolean;
  policeMentioned: boolean;
  lanesBlockedText: string | null;
  verificationStatus: 'unverified_camera_feed' | 'reported_active' | 'community_corroborated';
  isNewlyArrived?: boolean;
  preventability: PreventabilityAssessment;
  solar: SolarContext;
  context?: NearbyContextSummary;
}

export interface FeedStatusMetadata {
  cityId: string;
  currentAvailable: boolean;
  historicalAvailable: boolean;
  currentError: string | null;
  historicalError: string | null;
  lastSuccessfulFetchIso: string | null;
  lastAttemptIso: string | null;
  mostRecentIncidentUtc: string | null;
  reportingDelayMinutes: number | null;
  activeIncidentCount: number;
  activeCollisionCount: number;
  historicalTotalInArchive: number | null;
  historicalLoadedCount: number;
  historicalLoadedCollisionCount: number;
  usingCachedData: boolean;
  dataSourceLabel: string;
  sourceLastModifiedHeader: string | null;
  currentPageOffset: number;
}

export interface PreventionOverrideRecord {
  incidentId: string;
  level: PreventabilityLevel;
  note: string;
  updatedAt: string;
}

export interface ContextualLayerPoint {
  name: string;
  meta: string;
  lng: number;
  lat: number;
}

export interface ContextualLayerData {
  schools: ContextualLayerPoint[];
  ctrain: ContextualLayerPoint[];
  speedLimitsGeoJson: GeoJSON.FeatureCollection<GeoJSON.MultiLineString | GeoJSON.LineString>;
  bikewaysGeoJson: GeoJSON.FeatureCollection<GeoJSON.MultiLineString | GeoJSON.LineString>;
  truckRoutesGeoJson: GeoJSON.FeatureCollection<GeoJSON.MultiLineString | GeoJSON.LineString>;
  communitiesGeoJson: GeoJSON.FeatureCollection<GeoJSON.MultiPolygon | GeoJSON.Polygon>;
  fetchedAt: string;
}
