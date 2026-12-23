import React, { useEffect, useState } from 'react';
import {
  X,
  ArrowRight,
  CloudSnow,
  Sun,
  ShieldAlert,
  ExternalLink,
  Check,
  MapPin,
  Info,
} from 'lucide-react';
import { CityConfig } from '../config/cities';
import {
  ContextualLayerData,
  NearbyContextSummary,
  NormalizedIncident,
  ObservedWeather,
  PreventabilityLevel,
  PreventionOverrideRecord,
} from '../types/incidents';
import { SharedSelectionContext, ViewId } from '../types/schema';
import {
  enrichIncidentContext,
  fetchHistoricalIncidentWeather,
  formatLocalDateTime,
  formatRelativeTime,
} from '../lib/incidentEnrichment';
import { PREVENTABILITY_META } from '../lib/preventability';

interface CollisionExplorerDrawerProps {
  incident: NormalizedIncident;
  allHistorical: NormalizedIncident[];
  city: CityConfig;
  layers: ContextualLayerData | null;
  onClose: () => void;
  onSaveOverride: (rec: PreventionOverrideRecord) => void;
  onSelectContext: (partial: Partial<SharedSelectionContext>) => void;
  onNavigate: (view: ViewId) => void;
}

export const CollisionExplorerDrawer: React.FC<CollisionExplorerDrawerProps> = ({
  incident,
  allHistorical,
  city,
  layers,
  onClose,
  onSaveOverride,
  onSelectContext,
  onNavigate,
}) => {
  const [weather, setWeather] = useState<ObservedWeather | null>(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [contextSummary, setContextSummary] = useState<NearbyContextSummary | null>(null);
  const [editing, setEditing] = useState(false);
  const [editLevel, setEditLevel] = useState<PreventabilityLevel>(incident.preventability.level);
  const [editNote, setEditNote] = useState<string>(incident.preventability.userNote || '');
  const [activeCounterfactual, setActiveCounterfactual] = useState<number>(0);

  useEffect(() => {
    setEditLevel(incident.preventability.level);
    setEditNote(incident.preventability.userNote || '');
    setEditing(false);
    setActiveCounterfactual(0);
    setContextSummary(enrichIncidentContext(incident, allHistorical, layers));

    let active = true;
    setWeatherLoading(true);
    fetchHistoricalIncidentWeather(city, incident)
      .then((w) => {
        if (active) setWeather(w);
      })
      .finally(() => {
        if (active) setWeatherLoading(false);
      });
    return () => {
      active = false;
    };
  }, [incident, allHistorical, city, layers]);

  const prevMeta = PREVENTABILITY_META[incident.preventability.level];
  const proposals = incident.preventability.proposals;
  const selectedCF = proposals[activeCounterfactual];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveOverride({
      incidentId: incident.id,
      level: editLevel,
      note: editNote.trim(),
      updatedAt: new Date().toISOString(),
    });
    setEditing(false);
  };

  return (
    <aside
      aria-label="Individual collision explorer"
      className="fixed right-0 top-[52px] bottom-0 z-50 w-full max-w-[460px] overflow-y-auto dark-scroll border-l border-white/10 bg-[#0A101E]/97 backdrop-blur-xl shadow-2xl"
    >
      {/* Top sticky header */}
      <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-white/10 bg-[#0A101E]/95 px-5 py-4 backdrop-blur-md">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: prevMeta.color }}
            />
            <span className="uppercase tracking-wider text-slate-300">
              {incident.isActiveFeed ? 'Active feed' : 'Historical archive'}
            </span>
            {incident.quadrant && (
              <span className="text-slate-500">· {incident.quadrant}</span>
            )}
            <span className="text-slate-500">· {formatRelativeTime(incident.startUtc)}</span>
          </div>
          <h2 className="mt-1 font-display text-base font-bold text-white leading-snug">
            {incident.title}
          </h2>
          <p className="mt-0.5 font-mono text-[11px] text-slate-400">
            {formatLocalDateTime(incident.startUtc, city.timeZone)}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="Close collision explorer"
          className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-5 p-5 text-sm">
        {/* 1. Original report */}
        <section className="space-y-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Original public report
          </h3>
          <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3.5">
            <p className="text-slate-100 leading-relaxed">{incident.description}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono text-slate-400">
              <span>{incident.categoryLabel}</span>
              <span>
                {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}
              </span>
              {incident.emsMentioned && (
                <span className="text-amber-300">EMS mentioned (severity unconfirmed)</span>
              )}
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px]">
              <span className="text-slate-400">
                Severity: <strong className="text-slate-200">{incident.severityLabel}</strong>
              </span>
              <a
                href={incident.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-sky-400 hover:text-sky-300"
              >
                Source <ExternalLink className="h-3 w-3" />
              </a>
            </div>
            <p className="mt-1 text-[11px] text-slate-500">{incident.severityNote}</p>
          </div>
        </section>

        {/* 2. Preventability Assessment */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Preventability assessment
            </h3>
            <button
              onClick={() => setEditing((v) => !v)}
              className="text-[11px] font-medium text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              {editing ? 'Cancel' : 'Update assessment'}
            </button>
          </div>

          <div
            className="rounded-lg border p-3.5"
            style={{
              borderColor: `${prevMeta.color}55`,
              backgroundColor: `${prevMeta.color}12`,
            }}
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" style={{ color: prevMeta.color }} />
              <span className="font-semibold text-white text-xs">{prevMeta.label}</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-200 leading-relaxed">
              {incident.preventability.summary}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-slate-400">
              <span>Confidence: {incident.preventability.confidence}</span>
              <span>Status: {incident.preventability.evidenceStatus.replace(/_/g, ' ')}</span>
              {incident.preventability.userUpdated && (
                <span className="text-emerald-300">Locally updated</span>
              )}
            </div>
            <p className="mt-2 text-[10px] text-slate-500">
              Preventability examines systemic safety opportunities — never legal fault or individual blame. No arbitrary numeric score is assigned.
            </p>
          </div>

          {editing && (
            <form
              onSubmit={handleSave}
              className="space-y-2.5 rounded-lg border border-sky-400/30 bg-sky-950/20 p-3.5 text-xs"
            >
              <label className="block">
                <span className="text-slate-300">Updated classification</span>
                <select
                  value={editLevel}
                  onChange={(e) => setEditLevel(e.target.value as PreventabilityLevel)}
                  className="mt-1 w-full rounded border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-slate-100"
                >
                  {(Object.keys(PREVENTABILITY_META) as PreventabilityLevel[]).map((k) => (
                    <option key={k} value={k}>
                      {PREVENTABILITY_META[k].shortLabel} — {PREVENTABILITY_META[k].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-slate-300">Evidence note / newly learned facts</span>
                <textarea
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  rows={3}
                  placeholder="Record verified police/news updates, speed limits, crosswalk conditions, or missing details..."
                  className="mt-1 w-full rounded border border-white/15 bg-[#070B14] px-2.5 py-1.5 text-slate-100"
                />
              </label>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" /> Save locally (IndexedDB)
              </button>
            </form>
          )}
        </section>

        {/* 3. Compact Causal Diagram (solid = observed, dashed = hypothesis) */}
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Incident causal diagram
            </h3>
            <span className="text-[10px] font-mono text-slate-500">
              Solid = observed · Dashed = hypothesis
            </span>
          </div>
          <div className="rounded-lg border border-white/10 bg-[#070B14] p-2">
            <svg viewBox="0 0 400 138" className="w-full h-auto" role="img" aria-label="Causal diagram distinguishing observed facts from hypothesized factors">
              {/* Context -> Collision (dashed hypothesis) */}
              <line x1="112" y1="30" x2="174" y2="62" stroke="#F59E0B" strokeWidth="1.5" strokeDasharray="4 4" />
              <line x1="112" y1="104" x2="174" y2="74" stroke="#38BDF8" strokeWidth="1.5" strokeDasharray="4 4" />
              {/* Observed outcome link (solid) */}
              <line x1="252" y1="68" x2="294" y2="34" stroke="#22C55E" strokeWidth="2" />
              {/* Counterfactual mitigation (dashed) */}
              <line x1="252" y1="68" x2="294" y2="104" stroke="#94A3B8" strokeWidth="1.5" strokeDasharray="4 4" />

              {/* Left nodes: environmental/road hypotheses */}
              <rect x="6" y="12" width="106" height="36" rx="6" fill="#11192A" stroke="#F59E0B" strokeOpacity="0.6" />
              <text x="59" y="27" textAnchor="middle" fill="#FDE68A" fontSize="9.5" fontWeight="600">
                {incident.solar.daylightState === 'darkness' ? 'Darkness / Lighting' : incident.solar.glarePotential === 'elevated' ? 'Low-angle Glare' : 'Weather / Road'}
              </text>
              <text x="59" y="40" textAnchor="middle" fill="#94A3B8" fontSize="8">
                Context (non-causal)
              </text>

              <rect x="6" y="86" width="106" height="36" rx="6" fill="#11192A" stroke="#38BDF8" strokeOpacity="0.6" />
              <text x="59" y="101" textAnchor="middle" fill="#BAE6FD" fontSize="9.5" fontWeight="600">
                {contextSummary?.nearestSpeedLimitKmh ? `${contextSummary.nearestSpeedLimitKmh} km/h Design` : 'Speed & Geometry'}
              </text>
              <text x="59" y="114" textAnchor="middle" fill="#94A3B8" fontSize="8">
                {contextSummary?.onTruckRoute ? 'Freight corridor' : 'Unverified speed'}
              </text>

              {/* Center node: observed collision */}
              <rect x="158" y="44" width="96" height="48" rx="8" fill="#1E293B" stroke={prevMeta.color} strokeWidth="2" />
              <text x="206" y="64" textAnchor="middle" fill="#FFFFFF" fontSize="10" fontWeight="700">
                Observed Event
              </text>
              <text x="206" y="79" textAnchor="middle" fill="#CBD5E1" fontSize="8.5">
                {incident.severity === 'unknown' ? 'Severity unknown' : incident.severityLabel}
              </text>

              {/* Right top: documented disruption */}
              <rect x="294" y="14" width="100" height="40" rx="6" fill="#11192A" stroke="#22C55E" strokeOpacity="0.7" />
              <text x="344" y="31" textAnchor="middle" fill="#BBF7D0" fontSize="9.5" fontWeight="600">
                Public Record
              </text>
              <text x="344" y="44" textAnchor="middle" fill="#94A3B8" fontSize="8">
                {incident.lanesBlockedText ? 'Lanes impacted' : 'Logged on feed'}
              </text>

              {/* Right bottom: counterfactual prevention */}
              <rect x="294" y="84" width="100" height="40" rx="6" fill="#11192A" stroke="#94A3B8" strokeDasharray="3 3" />
              <text x="344" y="101" textAnchor="middle" fill="#E2E8F0" fontSize="9.5" fontWeight="600">
                Counterfactual
              </text>
              <text x="344" y="114" textAnchor="middle" fill="#94A3B8" fontSize="8">
                {proposals.length > 0 ? `${proposals.length} proposal${proposals.length > 1 ? 's' : ''}` : 'Needs field data'}
              </text>
            </svg>
          </div>
        </section>

        {/* 4. Environmental & Spatial Context */}
        <section className="space-y-2.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Enriched environmental & spatial context
          </h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg border border-white/10 bg-white/[0.025] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <CloudSnow className="h-3.5 w-3.5 text-sky-400" />
                <span>Weather (Open-Meteo)</span>
              </div>
              {weatherLoading ? (
                <p className="mt-1.5 text-[11px] text-slate-500">Fetching weather...</p>
              ) : weather ? (
                <div className="mt-1.5 space-y-0.5">
                  <p className="font-semibold text-slate-100">
                    {weather.conditionLabel}
                    {weather.temperatureC !== null ? ` · ${weather.temperatureC.toFixed(1)}°C` : ''}
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Snow {weather.snowfallCm ?? 0} cm · Precip {weather.precipitationMm ?? 0} mm
                  </p>
                  {weather.potentialSnowIce && (
                    <p className="text-[10px] font-medium text-amber-300">
                      Freeze/snow threshold — verify pavement status
                    </p>
                  )}
                </div>
              ) : (
                <p className="mt-1.5 text-[11px] text-slate-500">Unavailable for this timestamp</p>
              )}
            </div>

            <div className="rounded-lg border border-white/10 bg-white/[0.025] p-3">
              <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                <span>Solar geometry (modelled)</span>
              </div>
              <p className="mt-1.5 font-semibold text-slate-100 capitalize">
                {incident.solar.daylightState} · {incident.solar.elevationDeg}°
              </p>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Glare: {incident.solar.glarePotential} · Az {incident.solar.azimuthDeg}°
              </p>
            </div>
          </div>

          {contextSummary && (
            <div className="rounded-lg border border-white/10 bg-white/[0.025] p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Historical collisions within 250 m (loaded archive)</span>
                <span className="font-mono font-semibold text-white">
                  {contextSummary.nearbyHistoricalCollisions250m}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Within 500 m</span>
                <span className="font-mono text-slate-200">
                  {contextSummary.nearbyHistoricalCollisions500m}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Corridor class (estimated)</span>
                <span className="text-slate-200 text-right">{contextSummary.roadTypeGuess}</span>
              </div>
              {contextSummary.nearestSpeedLimitKmh !== null && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-400">Nearest posted speed (not connected)</span>
                  <span className="font-mono text-slate-200">
                    {contextSummary.nearestSpeedLimitKmh} km/h
                  </span>
                </div>
              )}
              {contextSummary.nearbyCTrain.length > 0 && (
                <p className="text-[11px] text-sky-300">
                  Near CTrain: {contextSummary.nearbyCTrain.map((s) => `${s.name} (${s.distanceM}m)`).join(', ')}
                </p>
              )}
              {contextSummary.nearbySchools.length > 0 && (
                <p className="text-[11px] text-emerald-300">
                  Near School: {contextSummary.nearbySchools.map((s) => `${s.name} (${s.distanceM}m)`).join(', ')}
                </p>
              )}
              {(contextSummary.onBikeway || contextSummary.onTruckRoute) && (
                <p className="text-[11px] text-slate-300">
                  Overlaps:{' '}
                  {[contextSummary.onBikeway ? 'On-street bikeway' : '', contextSummary.onTruckRoute ? 'Truck route' : '']
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              )}
              <p className="flex items-start gap-1.5 pt-1 text-[10px] text-slate-500">
                <Info className="h-3 w-3 shrink-0 mt-0.5" />
                Environmental & spatial proximity does NOT establish causation. Toggle City of Vancouver layers on the map to load full proximity checks.
              </p>
            </div>
          )}
        </section>

        {/* 5. Counterfactual Explorer (HYPOTHETICAL) */}
        {proposals.length > 0 && selectedCF && (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Counterfactual explorer
              </h3>
              <span className="rounded border border-amber-400/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-300">
                HYPOTHETICAL
              </span>
            </div>

            {proposals.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {proposals.map((p, idx) => (
                  <button
                    key={p.id}
                    onClick={() => setActiveCounterfactual(idx)}
                    className={`rounded px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      idx === activeCounterfactual
                        ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                        : 'bg-white/5 text-slate-400 border border-white/10 hover:text-slate-200'
                    }`}
                  >
                    {p.title.split('&')[0].slice(0, 26)}
                  </button>
                ))}
              </div>
            )}

            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3.5 text-xs space-y-2">
              <p className="font-semibold text-white">{selectedCF.title}</p>
              <p className="text-slate-300 leading-relaxed">{selectedCF.mechanism}</p>
              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <div>
                  <span className="text-slate-500">Target outcome</span>
                  <p className="text-slate-200 capitalize">{selectedCF.targetOutcome.replace('_', ' ')}</p>
                </div>
                <div>
                  <span className="text-slate-500">Est. cost band</span>
                  <p className="text-slate-200">{selectedCF.estimatedCostBand}</p>
                </div>
                <div>
                  <span className="text-slate-500">Feasibility</span>
                  <p className="text-slate-200 capitalize">{selectedCF.implementationFeasibility}</p>
                </div>
                <div>
                  <span className="text-slate-500">Confidence</span>
                  <p className="text-slate-200 capitalize">{selectedCF.evidenceConfidence}</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-400 border-t border-white/10 pt-2">
                <strong className="text-slate-300">Scientific evidence:</strong> {selectedCF.scientificEvidence}
              </p>
              <p className="text-[11px] text-slate-400">
                <strong className="text-slate-300">Responsible institution:</strong> {selectedCF.responsibleInstitution}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  onClick={() => {
                    onSelectContext({ obstacleId: selectedCF.obstacleBranchId, incidentId: incident.id });
                    onNavigate('obstacles');
                  }}
                  className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  Obstacles <ArrowRight className="h-3 w-3" />
                </button>
                <button
                  onClick={() => {
                    onSelectContext({ controllerId: selectedCF.controllerId, incidentId: incident.id });
                    onNavigate('institutions');
                  }}
                  className="inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-slate-200 hover:bg-white/10 cursor-pointer"
                >
                  Institution <ArrowRight className="h-3 w-3" />
                </button>
                {selectedCF.interventionId && (
                  <button
                    onClick={() => {
                      onSelectContext({ interventionId: selectedCF.interventionId!, incidentId: incident.id });
                      onNavigate('solutions');
                    }}
                    className="inline-flex items-center gap-1 rounded border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                  >
                    Solution evidence <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          </section>
        )}

        {/* 6. Missing information checklist */}
        <section className="space-y-1.5">
          <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Missing information preventing full assessment
          </h3>
          <ul className="space-y-1 text-xs text-slate-400 list-disc pl-4">
            {incident.preventability.missingInformation.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <button
            onClick={() => {
              onSelectContext({ incidentId: incident.id, locationId: incident.title });
              onNavigate('community');
            }}
            className="mt-2 inline-flex items-center gap-1.5 rounded border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <MapPin className="h-3.5 w-3.5 text-sky-400" />
            Add community observation / document
          </button>
        </section>
      </div>
    </aside>
  );
};
