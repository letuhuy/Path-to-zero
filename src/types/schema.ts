export type ViewId =
  | 'incidents'
  | 'obstacles'
  | 'dynamics'
  | 'institutions'
  | 'solutions'
  | 'simulator'
  | 'progress'
  | 'community';

export type TreeEncoding =
  | 'fatalities'
  | 'preventability'
  | 'costEffectiveness'
  | 'difficulty'
  | 'evidenceQuality'
  | 'progress';

export interface SharedSelectionContext {
  cityId: string;
  incidentId: string | null;
  obstacleId: string | null;
  locationId: string | null;
  controllerId: string | null;
  interventionId: string | null;
  projectId: string | null;
  atomId: string | null;
  year: number;
  hour: number;
  month: number;
}

export type EvidenceType =
  | 'direct_observation'
  | 'statistical_association'
  | 'causal_evidence'
  | 'expert_assessment'
  | 'citizen_report'
  | 'hypothesis'
  | 'model_prediction';

export type VerificationStatus = 'verified' | 'provisional' | 'pending_review' | 'contested';

export type DataOrigin =
  | 'published_report'
  | 'open_data'
  | 'demonstration_dataset'
  | 'community_submission'
  | 'modeled_scenario';

export type TravelMode = 'pedestrian' | 'cyclist' | 'motorcyclist' | 'occupant';

export type AdaptiveCapacity = 'coordination' | 'adaptability' | 'external_regulation' | 'acquisition';

export interface EmpiricalAtom {
  id: string;
  claim: string;
  coordinates?: [number, number];
  locationLabel?: string;
  dateTime: string;
  actors: string[];
  affectedPopulations: string[];
  environmentalConditions?: string;
  infrastructureCharacteristics?: string;
  variables?: string[];
  observedOutcome?: string;
  proposedCausalMechanism?: string;
  relatedObstacles: string[];
  relatedInterventions: string[];
  estimatedCostLabel?: string;
  responsibleAuthority: string;
  sourceTitle: string;
  sourceUrl?: string;
  evidenceType: EvidenceType;
  confidence: 'high' | 'moderate' | 'low' | 'uncertain';
  verificationStatus: VerificationStatus;
  dataOrigin: DataOrigin;
  dependencies?: string[];
  revisionHistory: { date: string; note: string; author: string }[];
  municipalityId?: string;
}

export interface ObstacleSubcategory {
  id: string;
  name: string;
  description: string;
  fatalShareWeight: number;
  livesSavedPotential: number;
  livesSavedRange: [number, number];
  costMillionsCad: number;
  costEffectivenessScore: number;
  evidenceStrength: number;
  implementationDifficulty: number;
  institutionalResistance: number;
  resolutionProgress: number;
  responsibleInstitutions: string[];
  geographicalFocus: string[];
  relatedObstacleIds: string[];
  interventionIds: string[];
  atomIds: string[];
  overlapWarning?: string;
}

export interface ObstacleCategory {
  id: string;
  name: string;
  shortName: string;
  description: string;
  capacity: AdaptiveCapacity;
  subcategories: ObstacleSubcategory[];
  fatalShareWeight: number;
  livesSavedPotential: number;
  livesSavedRange: [number, number];
  costMillionsCad: number;
  costEffectivenessScore: number;
  evidenceStrength: number;
  implementationDifficulty: number;
  institutionalResistance: number;
  resolutionProgress: number;
  responsibleInstitutions: string[];
  evidenceType: EvidenceType;
  dataOrigin: DataOrigin;
}

export type TreemapMetric =
  | 'fatalShareWeight'
  | 'livesSavedPotential'
  | 'costMillionsCad'
  | 'costEffectivenessScore'
  | 'evidenceStrength'
  | 'implementationDifficulty'
  | 'institutionalResistance'
  | 'resolutionProgress';

export interface ObstacleTreeNode {
  id: string;
  name: string;
  shortName?: string;
  kind: 'root' | 'branch' | 'category' | 'leaf';
  description: string;
  // Quantitative encodings (null = unavailable / neutral visual weight)
  fatalities: number | null;
  preventability: number | null;
  costEffectiveness: number | null;
  difficulty: number | null;
  evidenceQuality: number | null;
  progress: number | null;
  status?: 'active' | 'resolved' | 'insufficient_evidence' | 'newly_updated';
  uncertainLink?: boolean;
  dataOrigin: DataOrigin;
  capacity?: AdaptiveCapacity;
  responsibleInstitutions?: string[];
  locations?: string[];
  locationId?: string;
  controllerId?: string;
  interventionIds?: string[];
  projectId?: string;
  atomIds?: string[];
  legacyObstacleId?: string;
  sourceLabel?: string;
  children?: ObstacleTreeNode[];
}

export interface TreeCrossLink {
  source: string;
  target: string;
  label: string;
  uncertain?: boolean;
}

export interface ControllerNode {
  id: string;
  name: string;
  shortName: string;
  tier: 'municipal' | 'regional_provincial' | 'enforcement_health' | 'market_civil' | 'road_users';
  objectives: string[];
  information: string[];
  resources: string;
  authority: string;
  actions: string[];
  constraints: string[];
  feedbackMechanisms: string[];
  primaryCapacity: AdaptiveCapacity;
}

export interface CausalEdge {
  id: string;
  source: string;
  target: string;
  label: string;
  polarity: 'reinforcing' | 'balancing' | 'broken';
  capacity: AdaptiveCapacity;
  relationshipStatus: 'documented' | 'hypothesis';
  delayLabel?: string;
  breakdownNote?: string;
  nextActionOwner?: string;
  atomIds?: string[];
}

export interface FeedbackLoop {
  id: string;
  name: string;
  type: 'reinforcing' | 'balancing';
  capacity: AdaptiveCapacity;
  description: string;
  steps: {
    stage: string;
    controllerId: string;
    status: 'active' | 'delayed' | 'broken';
    note: string;
  }[];
  nextResponsibleInstitution: string;
  evidenceStatus: 'documented' | 'hypothesis';
}

export interface Intervention {
  id: string;
  name: string;
  category: string;
  summary: string;
  scientificEvidence: string;
  sources: { label: string; url?: string }[];
  effectivenessPercent: [number, number];
  evidenceQuality: 'strong' | 'moderate' | 'emerging' | 'mixed';
  evidenceScore: number;
  applicableLocations: string[];
  costMillionsCad: [number, number];
  costMidpoint: number;
  preventedSeriousRange: [number, number];
  preventedMidpoint: number;
  implementationMonths: [number, number];
  implementationDifficulty: number;
  responsibleInstitutions: string[];
  obstacles: string[];
  dependencies: string[];
  unintendedConsequences: string[];
  neglectedOpportunity?: boolean;
  dataOrigin: DataOrigin;
}

export interface AccountabilityProject {
  id: string;
  title: string;
  responsibleInstitution: string;
  announcedCommitment: string;
  allocatedFundingCad: number | null;
  fundingLabel: string;
  deadline: string;
  status: 'completed' | 'in_progress' | 'delayed' | 'unfunded' | 'stalled';
  measuredOutcomes: string;
  unresolvedObstacles: string[];
  supportingDocs: { title: string; url?: string; date: string }[];
  nextRequiredAction: string;
  timeline: { date: string; event: string; stage: 'identified' | 'studied' | 'approved' | 'funded' | 'built' | 'delayed' }[];
  dataOrigin: DataOrigin;
}

export type ReportCategory =
  | 'dangerous_intersection'
  | 'near_miss'
  | 'unsafe_driving'
  | 'infrastructure_deficiency'
  | 'accessibility'
  | 'weather_hazard'
  | 'proposed_solution'
  | 'document_reference';

export interface CommunityReport {
  id: string;
  title: string;
  category: ReportCategory;
  description: string;
  neighbourhood: string;
  coordinates?: [number, number];
  createdAt: string;
  weatherCondition?: string;
  modeAffected: TravelMode | 'all';
  photoDataUrl?: string;
  verificationCount: number;
  contributorAlias: string;
  contributorQualityScore: number;
  status: 'unverified' | 'corroborated' | 'escalated';
  comments: { id: string; author: string; text: string; createdAt: string; isCorrection?: boolean }[];
  sourceNote?: string;
  locationConsented: boolean;
}

export interface DataSourceRecord {
  id: string;
  name: string;
  organization: string;
  url: string;
  licence: string;
  retrievalDate: string;
  reportingPeriod: string;
  availability: 'open_download' | 'api_available' | 'pdf_reports' | 'partial_access' | 'community_generated';
  geolocatedPrecision: string;
  keyFields: string[];
  limitations: string;
  supportedModules: string[];
}

export interface MunicipalityComparison {
  id: string;
  name: string;
  population: number;
  populationYear: string;
  status: 'primary' | 'regional_context';
  fatalitiesAnnualRange: string;
  fatalitiesPer100k: number | null;
  injuryCrashesPerYear?: number;
  vulnerableUserSharePct?: number;
  residential30KmhStatus: string;
  notes: string;
  dataOrigin: DataOrigin;
}

export interface MapFeaturePoint {
  id: string;
  name: string;
  layer:
    | 'collisions'
    | 'hotspots'
    | 'intersections'
    | 'schools_seniors'
    | 'transit'
    | 'lighting_gaps'
    | 'crosswalks'
    | 'construction'
    | 'near_misses'
    | 'upgrades';
  coordinates: [number, number];
  neighbourhood: string;
  severity?: 'fatal' | 'serious' | 'minor' | 'high_risk' | 'info';
  mode?: TravelMode;
  hour?: number;
  dayOfWeek?: 'weekday' | 'weekend';
  month?: number;
  weather?: 'clear' | 'rain' | 'dark_rain' | 'glare';
  observedCount?: number;
  exposureAdjustedRate?: number;
  predictedRiskScore?: number;
  dataKind: 'observed' | 'predicted' | 'community' | 'planned';
  responsibleAuthority: string;
  infrastructureSummary: string;
  proposedIntervention?: string;
  sourceLabel: string;
  dataOrigin: DataOrigin;
  atomIds?: string[];
}
