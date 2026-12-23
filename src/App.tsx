/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CommunityReport,
  EmpiricalAtom,
  SharedSelectionContext,
  ViewId,
} from './types/schema';
import {
  ContextualLayerData,
  FeedStatusMetadata,
  NormalizedIncident,
  ObservedWeather,
  PreventionOverrideRecord,
} from './types/incidents';
import { DEFAULT_CITY_ID, getCityConfig } from './config/cities';
import {
  DATA_SOURCES,
  INITIAL_ACCOUNTABILITY_PROJECTS,
  INITIAL_ATOMS,
  INITIAL_COMMUNITY_REPORTS,
} from './data/accountabilityAndSources';
import { INTERVENTIONS } from './data/interventionsData';
import {
  loadFollowedItems,
  loadPersistedAtoms,
  loadPersistedReports,
  loadPreventionOverrides,
  saveAtom,
  saveImportedDataset,
  savePreventionOverride,
  saveReport,
  toggleFollowedItem,
} from './lib/storage';
import {
  fetchCityIncidents,
  fetchContextualLayers,
  fetchHistoricalPage,
} from './lib/calgaryApi';
import { fetchCurrentCityWeather } from './lib/incidentEnrichment';
import { assessIncidentPreventability } from './lib/preventability';
import { Header } from './components/Header';
import { OfflineBanner } from './components/PWAInstallButton';
import { VancouverRoads } from './components/VancouverRoads';
import { IncidentsObservatoryView } from './components/IncidentsObservatoryView';
import { TreeOfObstaclesView } from './components/TreeOfObstaclesView';
import { DynamicsView } from './components/DynamicsView';
import { InstitutionsView } from './components/InstitutionsView';
import { SolutionsView } from './components/SolutionsView';
import { SimulatorView } from './components/SimulatorView';
import { ProgressView } from './components/ProgressView';
import { CommunityView } from './components/CommunityView';

const VANCOUVER_EVIDENCE: Partial<Record<ViewId, { label: string; detail: string; source: string; url: string }>> = {
  obstacles: {label: 'Obstacle evidence', detail: 'A conceptual systems map, not a measured ranking. Grey or unknown values are evidence gaps.', source: 'Vancouver Vision Zero Safe Mobility Plan', url: 'https://vancouver.ca/files/cov/vision-zero-safe-mobility-plan.pdf'},
  dynamics: {label: 'Feedback-loop evidence', detail: 'Illustrative causal hypotheses; local loop strengths and delays are not measured.', source: 'Vancouver Vision Zero Safe Mobility Plan', url: 'https://vancouver.ca/files/cov/vision-zero-safe-mobility-plan.pdf'},
  institutions: {label: 'Institutional evidence', detail: 'Proposed responsibilities and relationships; verify mandates and accountability before using this map operationally.', source: 'Vancouver Vision Zero Safe Mobility Plan', url: 'https://vancouver.ca/files/cov/vision-zero-safe-mobility-plan.pdf'},
  solutions: {label: 'Intervention evidence', detail: 'Candidate interventions and illustrative model values, not verified local effects, costs or commitments.', source: 'Vancouver Vision Zero Safe Mobility Plan', url: 'https://vancouver.ca/files/cov/vision-zero-safe-mobility-plan.pdf'},
  simulator: {label: 'Scenario evidence', detail: 'An exploratory model with assumed inputs, not a forecast of deaths, injuries or actual municipal spending.', source: 'Vancouver Vision Zero Safe Mobility Plan', url: 'https://vancouver.ca/files/cov/vision-zero-safe-mobility-plan.pdf'},
  progress: {label: 'Progress evidence', detail: 'Historical casualty aggregate only; no validated project outcomes or annual fatality trend in the release.', source: 'City collision injury data', url: 'https://vancouver.ca/streets-transportation/collision-injury-data.aspx'},
  community: {label: 'Community evidence', detail: 'Reports, imports and verification notes are stored on this device only. No shared reporting backend or seeded observations.', source: 'Vancouver Open Data', url: 'https://opendata.vancouver.ca/'},
};

function EvidenceNotice({view}: {view: ViewId}) {
  const entry = VANCOUVER_EVIDENCE[view];
  if (!entry) return null;
  return <aside aria-label={entry.label} className="border-b border-sky-400/20 bg-sky-950/30 px-4 py-2 text-xs text-slate-200">
    <strong>{entry.label}: </strong>{entry.detail}{' '}
    <a className="text-sky-300 underline" href={entry.url} target="_blank" rel="noopener noreferrer">{entry.source}</a>
  </aside>;
}

const DEFAULT_CONTEXT: SharedSelectionContext = {
  cityId: DEFAULT_CITY_ID,
  incidentId: null,
  obstacleId: null,
  locationId: null,
  controllerId: null,
  interventionId: null,
  projectId: null,
  atomId: null,
  year: 2026,
  hour: 17,
  month: 12,
};

function makeEmptyMeta(cityId: string): FeedStatusMetadata {
  return {
    cityId,
    currentAvailable: false,
    historicalAvailable: false,
    currentError: null,
    historicalError: null,
    lastSuccessfulFetchIso: null,
    lastAttemptIso: null,
    mostRecentIncidentUtc: null,
    reportingDelayMinutes: null,
    activeIncidentCount: 0,
    activeCollisionCount: 0,
    historicalTotalInArchive: null,
    historicalLoadedCount: 0,
    historicalLoadedCollisionCount: 0,
    usingCachedData: false,
    dataSourceLabel: getCityConfig(cityId).attribution,
    sourceLastModifiedHeader: null,
    currentPageOffset: 0,
  };
}

export default function App() {
  const [showRoads, setShowRoads] = useState(true);
  const [activeView, setActiveView] = useState<ViewId>('incidents');
  const [context, setContext] = useState<SharedSelectionContext>(DEFAULT_CONTEXT);

  const activeCity = getCityConfig(context.cityId);

  // Live observatory state
  const [currentIncidents, setCurrentIncidents] = useState<NormalizedIncident[]>([]);
  const [historicalIncidents, setHistoricalIncidents] = useState<NormalizedIncident[]>([]);
  const [feedMeta, setFeedMeta] = useState<FeedStatusMetadata>(() =>
    makeEmptyMeta(DEFAULT_CITY_ID)
  );
  const [weather, setWeather] = useState<ObservedWeather | null>(null);
  const [layers, setLayers] = useState<ContextualLayerData | null>(null);
  const [layersLoading, setLayersLoading] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [overrides, setOverrides] = useState<Map<string, PreventionOverrideRecord>>(
    () => new Map()
  );

  const activeIdsRef = useRef<Set<string>>(new Set());
  const overridesRef = useRef<Map<string, PreventionOverrideRecord>>(new Map());
  overridesRef.current = overrides;

  // Community / atoms persisted state
  const [reports, setReports] = useState<CommunityReport[]>(INITIAL_COMMUNITY_REPORTS);
  const [atoms, setAtoms] = useState<EmpiricalAtom[]>(INITIAL_ATOMS);
  const [followedIds, setFollowedIds] = useState<Set<string>>(new Set());

  const runCityRefresh = useCallback(async (cityId: string, resetOffset = true) => {
    const city = getCityConfig(cityId);
    setIsRefreshing(true);
    try {
      const [res, w] = await Promise.all([
        fetchCityIncidents(city, overridesRef.current, {
          historicalLimit: 500,
          historicalOffset: resetOffset ? 0 : undefined,
          previousActiveIds: activeIdsRef.current.size > 0 ? activeIdsRef.current : undefined,
        }),
        fetchCurrentCityWeather(city),
      ]);

      activeIdsRef.current = new Set(res.current.map((i) => i.id));
      setCurrentIncidents(res.current);
      setHistoricalIncidents(res.historical);
      setFeedMeta(res.meta);
      if (w) setWeather(w);
    } finally {
      setIsRefreshing(false);
    }
  }, []);

  // Boot hydration from IndexedDB + initial city refresh
  useEffect(() => {
    let active = true;
    (async () => {
      const [persistedReports, persistedAtoms, persistedFollowed, persistedOverrides] =
        await Promise.all([
          loadPersistedReports(),
          loadPersistedAtoms(),
          loadFollowedItems(),
          loadPreventionOverrides(),
        ]);

      if (!active) return;

      if (persistedOverrides.size > 0) {
        setOverrides(persistedOverrides);
        overridesRef.current = persistedOverrides;
      }

      if (persistedReports.length > 0) {
        const merged = new Map<string, CommunityReport>();
        INITIAL_COMMUNITY_REPORTS.forEach((r) => merged.set(r.id, r));
        persistedReports.filter(r => r.coordinates ? r.coordinates[0] >= -123.28 && r.coordinates[0] <= -123.01 && r.coordinates[1] >= 49.19 && r.coordinates[1] <= 49.33 : ['Downtown','West End','Kitsilano','Mount Pleasant','Grandview-Woodland','Kerrisdale','Marpole','Renfrew-Collingwood','Other Vancouver area'].includes(r.neighbourhood)).forEach((r) => merged.set(r.id, r));
        setReports(
          Array.from(merged.values()).sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          )
        );
      }

      if (persistedAtoms.length > 0) {
        const merged = new Map<string, EmpiricalAtom>();
        INITIAL_ATOMS.forEach((a) => merged.set(a.id, a));
        persistedAtoms.filter(a => a.municipalityId === 'vancouver').forEach((a) => merged.set(a.id, a));
        setAtoms(Array.from(merged.values()));
      }

      if (persistedFollowed.length > 0) {
        setFollowedIds(new Set(persistedFollowed.map((f) => f.id)));
      }

      void runCityRefresh(DEFAULT_CITY_ID, true);
    })();

    return () => {
      active = false;
    };
  }, [runCityRefresh]);

  // Auto-refresh active city every ~10 minutes while tab is active
  useEffect(() => {
    const city = getCityConfig(context.cityId);
    if (city.status !== 'active') return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void runCityRefresh(city.id, false);
      }
    }, city.updateIntervalMs);
    return () => window.clearInterval(id);
  }, [context.cityId, runCityRefresh]);

  const handleSelectCity = useCallback(
    (cityId: string) => {
      setShowRoads(true);
      setContext({ ...DEFAULT_CONTEXT, cityId });
      setLayers(null);
      setCurrentIncidents([]);
      setHistoricalIncidents([]);
      setFeedMeta(makeEmptyMeta(cityId));
      activeIdsRef.current = new Set();
      void runCityRefresh(cityId, true);
    },
    [runCityRefresh]
  );

  const handleLoadMoreHistorical = useCallback(async () => {
    if (isLoadingMore || activeCity.status !== 'active') return;
    setIsLoadingMore(true);
    try {
      const nextOffset = historicalIncidents.length;
      const older = await fetchHistoricalPage(activeCity, nextOffset, 500, overridesRef.current);
      if (older.length > 0) {
        setHistoricalIncidents((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          const merged = [...prev];
          for (const item of older) {
            if (!seen.has(item.id)) {
              seen.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
        setFeedMeta((prev) => ({
          ...prev,
          historicalLoadedCount: prev.historicalLoadedCount + older.length,
          currentPageOffset: nextOffset,
        }));
      }
    } catch {
      // Keep existing cached/loaded incidents unchanged
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, activeCity, historicalIncidents.length]);

  const handleRequestLayers = useCallback(async () => {
    if (layersLoading || layers || activeCity.status !== 'active') return;
    setLayersLoading(true);
    try {
      const data = await fetchContextualLayers(activeCity);
      if (data) setLayers(data);
    } finally {
      setLayersLoading(false);
    }
  }, [layersLoading, layers, activeCity]);

  const handleSaveOverride = useCallback((rec: PreventionOverrideRecord) => {
    void savePreventionOverride(rec);
    setOverrides((prev) => {
      const next = new Map(prev);
      next.set(rec.incidentId, rec);
      return next;
    });
    const apply = (inc: NormalizedIncident): NormalizedIncident =>
      inc.id === rec.incidentId
        ? { ...inc, preventability: assessIncidentPreventability(inc, rec) }
        : inc;
    setCurrentIncidents((prev) => prev.map(apply));
    setHistoricalIncidents((prev) => prev.map(apply));
  }, []);

  const handleSelectContext = useCallback((partial: Partial<SharedSelectionContext>) => {
    setContext((prev) => ({ ...prev, ...partial }));
  }, []);

  const handleClearContext = useCallback(() => {
    setContext((prev) => ({ ...DEFAULT_CONTEXT, cityId: prev.cityId }));
  }, []);

  const handleNavigate = useCallback((view: ViewId) => {
    setActiveView(view);
  }, []);

  const handleAddReport = useCallback((report: CommunityReport) => {
    setReports((prev) => [report, ...prev]);
    void saveReport(report);
  }, []);

  const handleCorroborate = useCallback((reportId: string) => {
    setReports((prev) =>
      prev.map((r) => {
        if (r.id !== reportId) return r;
        const nextCount = r.verificationCount + 1;
        const updated: CommunityReport = {
          ...r,
          verificationCount: nextCount,
          status: nextCount >= 5 ? 'corroborated' : r.status,
        };
        void saveReport(updated);
        return updated;
      })
    );
  }, []);

  const handleAddComment = useCallback(
    (reportId: string, text: string, isCorrection: boolean) => {
      setReports((prev) =>
        prev.map((r) => {
          if (r.id !== reportId) return r;
          const updated: CommunityReport = {
            ...r,
            comments: [
              ...r.comments,
              {
                id: `c-${Date.now()}`,
                author: 'Local reviewer',
                text,
                createdAt: new Date().toISOString(),
                isCorrection,
              },
            ],
          };
          void saveReport(updated);
          return updated;
        })
      );
    },
    []
  );

  const handleToggleFollow = useCallback(
    (item: { id: string; kind: string; label: string }) => {
      void toggleFollowedItem(item).then((nowFollowing) => {
        setFollowedIds((prev) => {
          const next = new Set(prev);
          if (nowFollowing) next.add(item.id);
          else next.delete(item.id);
          return next;
        });
      });
    },
    []
  );

  const handleAddAtom = useCallback((atom: EmpiricalAtom) => {
    setAtoms((prev) => [atom, ...prev]);
    void saveAtom({...atom, municipalityId:'vancouver'});
  }, []);

  const handleImportDataset = useCallback(
    (ds: {
      id: string;
      name: string;
      rowCount: number;
      importedAt: string;
      format: string;
      preview: Record<string, unknown>[];
    }) => {
      void saveImportedDataset(ds);
    },
    []
  );

  return (
    <div className="flex min-h-screen flex-col bg-[#070B14] text-slate-100">
      <Header
        activeView={activeView}
        context={context}
        onNavigate={handleNavigate}
        onSelectCity={handleSelectCity}
        onClearContext={handleClearContext}
      />

      <main className="relative flex-1 atlas-backdrop">
        <EvidenceNotice view={activeView} />
        {activeView === 'incidents' && activeCity.id === 'vancouver' && (
          <div className="flex items-center justify-center gap-4 py-2 text-sm">
            <button className="aria-pressed:text-cyan-300" aria-pressed={showRoads} onClick={() => setShowRoads(true)}>OSIN street map</button>
            <button className="aria-pressed:text-cyan-300" aria-pressed={!showRoads} onClick={() => setShowRoads(false)}>Path to Zero</button>
          </div>
        )}
        {activeView === 'incidents' && activeCity.id === 'vancouver' && showRoads ? (
          <VancouverRoads />
        ) : activeView === 'incidents' && (
          <IncidentsObservatoryView
            city={activeCity}
            currentIncidents={currentIncidents}
            historicalIncidents={historicalIncidents}
            feedMeta={feedMeta}
            weather={weather}
            layers={layers}
            layersLoading={layersLoading}
            isRefreshing={isRefreshing}
            isLoadingMore={isLoadingMore}
            reports={reports}
            context={context}
            onRefresh={() => void runCityRefresh(activeCity.id, false)}
            onLoadMoreHistorical={() => void handleLoadMoreHistorical()}
            onRequestLayers={() => void handleRequestLayers()}
            onSaveOverride={handleSaveOverride}
            onSelectContext={handleSelectContext}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'obstacles' && (
          <TreeOfObstaclesView
            atoms={atoms}
            interventions={INTERVENTIONS}
            context={context}
            onSelectContext={handleSelectContext}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'dynamics' && (
          <DynamicsView
            context={context}
            onSelectContext={handleSelectContext}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'institutions' && (
          <InstitutionsView
            context={context}
            onSelectContext={handleSelectContext}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'solutions' && (
          <SolutionsView
            interventions={INTERVENTIONS}
            context={context}
            onSelectContext={handleSelectContext}
            onNavigate={handleNavigate}
          />
        )}

        {activeView === 'simulator' && (
          <SimulatorView context={context} onNavigate={handleNavigate} />
        )}

        {activeView === 'progress' && (
          <ProgressView
            projects={INITIAL_ACCOUNTABILITY_PROJECTS}
            context={context}
            onSelectContext={handleSelectContext}
            onAddAtom={handleAddAtom}
          />
        )}

        {activeView === 'community' && (
          <CommunityView
            reports={reports}
            atoms={atoms}
            dataSources={DATA_SOURCES}
            followedIds={followedIds}
            context={context}
            onAddReport={handleAddReport}
            onCorroborate={handleCorroborate}
            onAddComment={handleAddComment}
            onToggleFollow={handleToggleFollow}
            onImportDataset={handleImportDataset}
            onNavigate={handleNavigate}
          />
        )}
      </main>

      <OfflineBanner />
    </div>
  );
}
