import {
  NormalizedIncident,
  PreventabilityAssessment,
  PreventabilityLevel,
  PreventionOverrideRecord,
  ProposedPrevention,
} from '../types/incidents';

export const PREVENTABILITY_META: Record<
  PreventabilityLevel,
  { label: string; shortLabel: string; color: string; description: string }
> = {
  strong: {
    label: 'Strong evidence for prevention opportunity',
    shortLabel: 'Strong opportunity',
    color: '#EF4444', // Red
    description: 'High-lethality conflict or vulnerable-user exposure with strong Safe Systems evidence.',
  },
  likely: {
    label: 'Likely prevention opportunity',
    shortLabel: 'Likely opportunity',
    color: '#F97316', // Orange
    description: 'Known recurring corridor, ramp, or multi-vehicle geometry with proven countermeasures.',
  },
  plausible: {
    label: 'Plausible prevention opportunity',
    shortLabel: 'Plausible opportunity',
    color: '#EAB308', // Yellow
    description: 'Contextual clues suggest mitigation options pending scene-level verification.',
  },
  limited: {
    label: 'Limited identified opportunities',
    shortLabel: 'Limited after review',
    color: '#3B82F6', // Blue
    description: 'Reviewed record shows low systemic exposure or already-mitigated context.',
  },
  insufficient: {
    label: 'Insufficient information / not yet assessed',
    shortLabel: 'Insufficient info',
    color: '#94A3B8', // Grey
    description: 'Camera-derived text lacks speed, movement, injury, or causation details.',
  },
};

/**
 * Evidence-based preventability assessment.
 * - Never assigns blame or legal responsibility.
 * - Never assigns arbitrary numeric preventability scores.
 * - Conservatively reports 'insufficient' when description lacks specific evidence.
 */
export function assessIncidentPreventability(
  input: Omit<NormalizedIncident, 'preventability'>,
  override?: PreventionOverrideRecord
): PreventabilityAssessment {
  const lower = `${input.title} ${input.description}`.toLowerCase();
  const isHighway = /deerfoot|stoney|ring road|highway/.test(lower);
  const isMajorArterial = /glenmore|crowchild|sarcee|macleod|bow trail|blackfoot|memorial|16 avenue|17 avenue|centre street|john laurie|barlow/.test(
    lower
  );
  const isPedestrian = input.category === 'collision_pedestrian';
  const isCyclist = input.category === 'collision_cyclist';
  const isMultiVehicle = input.category === 'collision_multi_vehicle';
  const isRampOrMerge = /off-ramp|on-ramp|merge|exit|ramp/.test(lower);
  const isDarkOrTwilight = input.solar.daylightState === 'darkness' || input.solar.daylightState === 'twilight';
  const isLowSunGlare = input.solar.glarePotential === 'elevated';
  const isWinterMonth = [11, 12, 1, 2, 3].includes(new Date(input.startUtc).getUTCMonth() + 1);

  const proposals: ProposedPrevention[] = [];
  const missingInformation: string[] = [
    'Documented injury severity (hospital/police collision report)',
    'Pre-collision travel speeds and vehicle types',
    'Surface condition at exact moment of impact (dry, wet, ice, packed snow)',
    'Exact conflict manoeuvre (turning, rear-end, crossing, merge)',
  ];

  // 1. Pedestrian or cyclist involvement — strongest Safe Systems prevention evidence
  if (isPedestrian || isCyclist) {
    proposals.push({
      id: 'prev-vru-crossing',
      title: isPedestrian
        ? 'Protected crossing, LPI & curb geometry redesign'
        : 'Physically protected bikeway & protected intersection',
      mechanism: isPedestrian
        ? 'Separates crossing pedestrians in time and space from turning vehicles while shortening crossing distance.'
        : 'Eliminates mixing zones and door-zone/right-hook conflicts along arterial approaches.',
      targetOutcome: 'prevent_fatality',
      scientificEvidence:
        'ITF/OECD Safe Systems & FHWA CMF studies show leading pedestrian intervals, raised crossings, and curb extensions substantially reduce pedestrian/cyclist injury crashes.',
      localCircumstances: isMajorArterial
        ? 'Wide multi-lane Calgary arterial corridor increases crossing exposure and turning conflict speed.'
        : 'Vulnerable road user exposure reported in camera/dispatch feed.',
      missingInformation: [
        'Whether a marked crosswalk, RRFB, or bike signal was present',
        'Signal phasing and turning permissions at time of incident',
      ],
      evidenceConfidence: 'strong',
      estimatedCostBand: isPedestrian ? '$80K–$450K per intersection' : '$0.8M–$3.5M per km',
      responsibleInstitution: 'City of Calgary Mobility / Transportation',
      implementationFeasibility: 'moderate',
      controllerId: 'ctrl-calgary-mobility',
      obstacleBranchId: 'br-infrastructure',
      interventionId: isPedestrian ? 'int-lpi' : 'int-protected-bike',
    });

    if (isDarkOrTwilight) {
      proposals.push({
        id: 'prev-lighting',
        title: 'High-CRI LED crosswalk & conflict-zone illumination',
        mechanism: 'Improves driver detection distance of pedestrians/cyclists during long winter darkness.',
        targetOutcome: 'prevent_collision',
        scientificEvidence:
          'Cochrane & FHWA lighting reviews report strong reductions in nighttime pedestrian crashes at upgraded crossings.',
        localCircumstances: `Solar elevation ${input.solar.elevationDeg}° (${input.solar.daylightState}) at report timestamp.`,
        missingInformation: ['Existing luminaire lux levels and pole spacing'],
        evidenceConfidence: 'strong',
        estimatedCostBand: '$25K–$120K per crossing',
        responsibleInstitution: 'City of Calgary Mobility / ENMAX Street Lighting',
        implementationFeasibility: 'high',
        controllerId: 'ctrl-calgary-mobility',
        obstacleBranchId: 'br-environment',
        interventionId: 'int-lighting',
      });
    }
  }

  // 2. High-speed expressway / Deerfoot / Stoney / ramp merge conflicts
  if (isHighway && (isRampOrMerge || isMultiVehicle)) {
    proposals.push({
      id: 'prev-interchange-speed',
      title: 'Ramp-metering, weave-lane geometry & variable speed limits',
      mechanism: 'Smooths speed differentials and rear-end shockwaves during congestion or winter conditions.',
      targetOutcome: 'reduce_severity',
      scientificEvidence:
        'Highway Safety Manual & European motorway variable-speed evaluations consistently document reduced secondary rear-end and merge collisions.',
      localCircumstances: 'Major Calgary expressway corridor with heavy peak-hour volume and winter braking distance sensitivity.',
      missingInformation: ['Traffic queue length and exact ramp/weave lane configuration'],
      evidenceConfidence: 'moderate',
      estimatedCostBand: '$1.5M–$15M+ corridor segment',
      responsibleInstitution: 'Alberta Transportation and Economic Corridors',
      implementationFeasibility: 'low',
      controllerId: 'ctrl-ab-tec',
      obstacleBranchId: 'br-infrastructure',
      interventionId: 'int-ase',
    });
  }

  // 3. Multi-vehicle arterial / intersection collisions
  if (!isPedestrian && !isCyclist && (isMultiVehicle || isMajorArterial)) {
    proposals.push({
      id: 'prev-speed-mgmt',
      title: 'Corridor speed management & intersection signal timing',
      mechanism: 'Reduces kinetic energy at impact and eliminates permissive left/right turn conflict traps.',
      targetOutcome: 'reduce_severity',
      scientificEvidence:
        'Safe Systems speed-lethality curve demonstrates exponential drop in fatal/serious injury probability below 50 km/h side-impact / 30 km/h pedestrian impact.',
      localCircumstances: isMajorArterial
        ? 'Multi-lane arterial design cues speeds above safe urban conflict thresholds.'
        : 'Multi-vehicle collision reported without detailed movement telemetry.',
      missingInformation: ['Posted vs. operating speed (85th percentile) at site', 'Signal phase history'],
      evidenceConfidence: isMajorArterial ? 'moderate' : 'emerging',
      estimatedCostBand: '$10K–$300K (signage/timing/automated enforcement)',
      responsibleInstitution: 'City of Calgary Mobility / Alberta Transportation',
      implementationFeasibility: 'moderate',
      controllerId: 'ctrl-calgary-mobility',
      obstacleBranchId: 'br-behaviour',
      interventionId: 'int-lower-limits',
    });
  }

  // 4. Seasonal winter / darkness context (explicitly non-causal)
  if (isWinterMonth && (isMajorArterial || isHighway)) {
    proposals.push({
      id: 'prev-snic',
      title: 'Winter Snow & Ice Control (SNIC) prioritization & braking buffers',
      mechanism: 'Faster anti-icing and windrow clearing near ramps, bridges, and crossings preserves friction and sightlines.',
      targetOutcome: 'prevent_collision',
      scientificEvidence:
        'Northern-city road-safety studies document elevated friction-loss collisions during freeze-thaw transitions and early snowfalls.',
      localCircumstances: 'Occurred during Calgary winter operating season (Nov–Mar); verify actual pavement status via historical weather.',
      missingInformation: ['Measured surface friction / plow pass timestamp'],
      evidenceConfidence: 'emerging',
      estimatedCostBand: 'Operating budget allocation',
      responsibleInstitution: 'City of Calgary Mobility (Roads Maintenance) / Alberta TEC',
      implementationFeasibility: 'high',
      controllerId: 'ctrl-calgary-mobility',
      obstacleBranchId: 'br-environment',
    });
  }

  if (isLowSunGlare) {
    proposals.push({
      id: 'prev-glare-signals',
      title: 'Backplate retroreflective signal framing & glare mitigation',
      mechanism: 'Improves traffic signal visibility during low-elevation sunrise/sunset alignment.',
      targetOutcome: 'prevent_collision',
      scientificEvidence:
        'FHWA proven safety countermeasure evaluations link yellow retroreflective signal backplates to fewer angle and rear-end crashes.',
      localCircumstances: input.solar.note,
      missingInformation: ['Travel direction relative to solar azimuth'],
      evidenceConfidence: 'emerging',
      estimatedCostBand: '$5K–$20K per intersection',
      responsibleInstitution: 'City of Calgary Mobility (Signal Operations)',
      implementationFeasibility: 'high',
      controllerId: 'ctrl-calgary-mobility',
      obstacleBranchId: 'br-environment',
    });
  }

  // Determine level HONESTLY (most generic camera-feed incidents remain 'insufficient'!)
  let level: PreventabilityLevel = 'insufficient';
  let confidence: PreventabilityAssessment['confidence'] = 'insufficient';
  let evidenceStatus: PreventabilityAssessment['evidenceStatus'] = 'insufficient_information';
  let summary =
    'Public traffic camera feed reports limited scene detail. No defensible preventability conclusion can be reached without speed, movement, and injury documentation.';

  if (isPedestrian || isCyclist) {
    level = 'strong';
    confidence = 'moderate';
    evidenceStatus = 'provisional';
    summary =
      'Vulnerable road user involvement indicates strong Safe Systems evidence for physical protection, signal separation, and lighting — independent of individual fault.';
  } else if (isHighway && isRampOrMerge && isMultiVehicle) {
    level = 'likely';
    confidence = 'moderate';
    evidenceStatus = 'provisional';
    summary =
      'Multi-vehicle conflict on an expressway ramp/merge reflects known high-energy speed-differential risk with documented geometric and speed-management countermeasures.';
  } else if (isMultiVehicle && isMajorArterial) {
    level = 'plausible';
    confidence = 'low';
    evidenceStatus = 'provisional';
    summary =
      'Multi-vehicle arterial incident suggests plausible corridor speed-management or signal-timing opportunities pending scene and speed verification.';
  } else if (!input.isCollision) {
    level = 'limited';
    confidence = 'low';
    evidenceStatus = 'provisional';
    summary =
      'Non-collision operational disruption (e.g., stalled vehicle, closure, or maintenance). Tracked as contextual road-safety friction.';
  }

  if (override) {
    return {
      level: override.level,
      label: PREVENTABILITY_META[override.level].label,
      summary: override.note || summary,
      confidence: override.level === 'insufficient' ? 'insufficient' : 'moderate',
      evidenceStatus: 'assessed',
      proposals,
      missingInformation,
      userUpdated: true,
      userNote: override.note,
      updatedAt: override.updatedAt,
    };
  }

  return {
    level,
    label: PREVENTABILITY_META[level].label,
    summary,
    confidence,
    evidenceStatus,
    proposals,
    missingInformation,
  };
}
