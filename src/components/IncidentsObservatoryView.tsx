import { assetUrl } from '../lib/assetUrl';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import {
  RefreshCw,
  Layers,
  BarChart3,
  Play,
  Pause,
  ChevronUp,
  ChevronDown,
  CloudSnow,
  AlertTriangle,
  ExternalLink,
  Search,
  Database,
  Download,
} from 'lucide-react';
import { CityConfig } from '../config/cities';
import {
  ContextualLayerData,
  FeedStatusMetadata,
  NormalizedIncident,
  ObservedWeather,
  ObservatoryColorMode,
  ObservatorySortMode,
  ObservatoryTimeRange,
  PreventionOverrideRecord,
} from '../types/incidents';
import { CommunityReport, SharedSelectionContext, ViewId } from '../types/schema';
import { formatLocalDateTime, formatRelativeTime } from '../lib/incidentEnrichment';
import { PREVENTABILITY_META } from '../lib/preventability';
import { CollisionExplorerDrawer } from './CollisionExplorerDrawer';
import { PatternDiscoveryModal } from './PatternDiscoveryModal';

maplibregl.setWorkerUrl(
  typeof window !== 'undefined'
    ? new URL(assetUrl('maplibre-gl-worker.js'), window.location.origin).href
    : assetUrl('maplibre-gl-worker.js')
);

interface IncidentsObservatoryViewProps {
  city: CityConfig;
  currentIncidents: NormalizedIncident[];
  historicalIncidents: NormalizedIncident[];
  feedMeta: FeedStatusMetadata;
  weather: ObservedWeather | null;
  layers: ContextualLayerData | null;
  layersLoading: boolean;
  isRefreshing: boolean;
  isLoadingMore: boolean;
  reports: CommunityReport[];
  context: SharedSelectionContext;
  onRefresh: () => void;
  onLoadMoreHistorical: () => void;
  onRequestLayers: () => void;
  onSaveOverride: (rec: PreventionOverrideRecord) => void;
  onSelectContext: (partial: Partial<SharedSelectionContext>) => void;
  onNavigate: (view: ViewId) => void;
}

const SEVERITY_COLORS: Record<string, string> = {
  fatal: '#EF4444',
  serious_injury: '#F97316',
  injury: '#EAB308',
  minor: '#38BDF8',
  unknown: '#94A3B8',
};

const RECENCY_COLORS = {
  h24: '#EF4444',
  d7: '#F97316',
  d30: '#EAB308',
  older: '#38BDF8',
};

const CATEGORY_COLORS: Record<string, string> = {
  collision_pedestrian: '#EF4444',
  collision_cyclist: '#F97316',
  collision_multi_vehicle: '#EAB308',
  collision_two_vehicle: '#38BDF8',
  collision_rollover_single: '#A855F7',
  collision_general: '#94A3B8',
  non_collision_stalled: '#64748B',
  non_collision_closure: '#475569',
  non_collision_construction: '#F59E0B',
  non_collision_signal_hazard: '#06B6D4',
};

const SEVERITY_RANK: Record<string, number> = {
  fatal: 5,
  serious_injury: 4,
  injury: 3,
  minor: 2,
  unknown: 1,
};

const PREVENT_RANK: Record<string, number> = {
  strong: 5,
  likely: 4,
  plausible: 3,
  limited: 2,
  insufficient: 1,
};

function getRecencyTier(startUtc: string, nowMs: number): 3 | 2 | 1 | 0 {
  const ageHrs = (nowMs - new Date(startUtc).getTime()) / 3600000;
  if (ageHrs <= 24) return 3; // 3 rings
  if (ageHrs <= 24 * 7) return 2; // 2 rings
  if (ageHrs <= 24 * 30) return 1; // 1 ring
  return 0; // no rings
}

function getMarkerColor(inc: NormalizedIncident, mode: ObservatoryColorMode, nowMs: number): string {
  if (mode === 'preventability') return PREVENTABILITY_META[inc.preventability.level].color;
  if (mode === 'severity') return SEVERITY_COLORS[inc.severity] || '#94A3B8';
  if (mode === 'category') return CATEGORY_COLORS[inc.category] || '#94A3B8';
  const tier = getRecencyTier(inc.startUtc, nowMs);
  if (tier === 3) return RECENCY_COLORS.h24;
  if (tier === 2) return RECENCY_COLORS.d7;
  if (tier === 1) return RECENCY_COLORS.d30;
  return RECENCY_COLORS.older;
}

function getMarkerRadius(inc: NormalizedIncident): number {
  switch (inc.severity) {
    case 'fatal':
      return 14;
    case 'serious_injury':
      return 11;
    case 'injury':
      return 8.5;
    case 'minor':
      return 5.5;
    default:
      return 6.5;
  }
}

export const IncidentsObservatoryView: React.FC<IncidentsObservatoryViewProps> = ({
  city,
  currentIncidents,
  historicalIncidents,
  feedMeta,
  weather,
  layers,
  layersLoading,
  isRefreshing,
  isLoadingMore,
  reports,
  context,
  onRefresh,
  onLoadMoreHistorical,
  onRequestLayers,
  onSaveOverride,
  onSelectContext,
  onNavigate,
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const [colorMode, setColorMode] = useState<ObservatoryColorMode>('preventability');
  const [timeRange, setTimeRange] = useState<ObservatoryTimeRange>('30d');
  const [sortMode, setSortMode] = useState<ObservatorySortMode>('recency');
  const [showNonCollisions, setShowNonCollisions] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const [showLayersPanel, setShowLayersPanel] = useState(false);
  const [showPatterns, setShowPatterns] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const [activeLayers, setActiveLayers] = useState({
    heatmap: false,
    speedLimits: false,
    ctrain: false,
    schools: false,
    bikeways: false,
    truckRoutes: false,
    communities: false,
    communityReports: true,
  });

  // Historical playback state
  const [playbackActive, setPlaybackActive] = useState(false);
  const [playbackProgress, setPlaybackProgress] = useState(100); // 0..100 % of sorted time range

  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(context.incidentId);
  const feedRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  // Sync external selection context
  useEffect(() => {
    if (context.incidentId) {
      setSelectedIncidentId(context.incidentId);
    }
  }, [context.incidentId]);

  // Deduplicated combined incident pool (current takes precedence)
  const allIncidents = useMemo(() => {
    const map = new Map<string, NormalizedIncident>();
    for (const h of historicalIncidents) {
      map.set(`${h.startUtc.slice(0, 19)}_${h.latitude.toFixed(4)}_${h.longitude.toFixed(4)}`, h);
    }
    for (const c of currentIncidents) {
      map.set(`${c.startUtc.slice(0, 19)}_${c.latitude.toFixed(4)}_${c.longitude.toFixed(4)}`, c);
    }
    return Array.from(map.values());
  }, [currentIncidents, historicalIncidents]);

  const nowMs = useMemo(() => Date.now(), [allIncidents.length, feedMeta.lastAttemptIso]);

  const filteredIncidents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const startCustomMs = customStart ? new Date(`${customStart}T00:00:00`).getTime() : 0;
    const endCustomMs = customEnd ? new Date(`${customEnd}T23:59:59`).getTime() : Infinity;

    const base = allIncidents.filter((inc) => {
      if (!showNonCollisions && !inc.isCollision) return false;
      const t = new Date(inc.startUtc).getTime();

      if (timeRange === 'current' && !inc.isActiveFeed) return false;
      if (timeRange === '24h' && nowMs - t > 24 * 3600000) return false;
      if (timeRange === '7d' && nowMs - t > 7 * 86400000) return false;
      if (timeRange === '30d' && nowMs - t > 30 * 86400000) return false;
      if (timeRange === '1y' && nowMs - t > 365 * 86400000) return false;
      if (timeRange === 'custom' && (t < startCustomMs || t > endCustomMs)) return false;

      if (q && !`${inc.title} ${inc.description} ${inc.quadrant || ''}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    const sorted = [...base];
    sorted.sort((a, b) => {
      if (sortMode === 'severity') {
        const diff = (SEVERITY_RANK[b.severity] || 0) - (SEVERITY_RANK[a.severity] || 0);
        if (diff !== 0) return diff;
      } else if (sortMode === 'preventability') {
        const diff =
          (PREVENT_RANK[b.preventability.level] || 0) - (PREVENT_RANK[a.preventability.level] || 0);
        if (diff !== 0) return diff;
      } else if (sortMode === 'location') {
        return a.title.localeCompare(b.title);
      }
      return new Date(b.startUtc).getTime() - new Date(a.startUtc).getTime();
    });
    return sorted;
  }, [allIncidents, showNonCollisions, timeRange, customStart, customEnd, searchQuery, sortMode, nowMs]);

  // Apply playback cutoff when animating
  const visibleIncidents = useMemo(() => {
    if (playbackProgress >= 100 || filteredIncidents.length === 0) return filteredIncidents;
    const times = filteredIncidents.map((i) => new Date(i.startUtc).getTime());
    const minT = Math.min(...times);
    const maxT = Math.max(...times);
    const cutoff = minT + ((maxT - minT) * playbackProgress) / 100;
    return filteredIncidents.filter((i) => new Date(i.startUtc).getTime() <= cutoff);
  }, [filteredIncidents, playbackProgress]);

  useEffect(() => {
    if (!playbackActive) return;
    const timer = window.setInterval(() => {
      setPlaybackProgress((prev) => {
        if (prev >= 100) {
          setPlaybackActive(false);
          return 100;
        }
        return Math.min(100, prev + 2.5);
      });
    }, 180);
    return () => window.clearInterval(timer);
  }, [playbackActive]);

  const selectedIncident = useMemo(
    () => allIncidents.find((i) => i.id === selectedIncidentId) || null,
    [allIncidents, selectedIncidentId]
  );

  // GeoJSON for map markers
  const incidentsGeoJson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => {
    return {
      type: 'FeatureCollection',
      features: visibleIncidents.map((inc) => {
        const tier = getRecencyTier(inc.startUtc, nowMs);
        const radius = getMarkerRadius(inc);
        return {
          type: 'Feature',
          properties: {
            id: inc.id,
            color: getMarkerColor(inc, colorMode, nowMs),
            radius,
            isUnknown: inc.severity === 'unknown' ? 1 : 0,
            tier,
            isSelected: inc.id === selectedIncidentId ? 1 : 0,
            isActive: inc.isActiveFeed ? 1 : 0,
          },
          geometry: {
            type: 'Point',
            coordinates: [inc.longitude, inc.latitude],
          },
        };
      }),
    };
  }, [visibleIncidents, colorMode, nowMs, selectedIncidentId]);

  const reportsGeoJson = useMemo<GeoJSON.FeatureCollection<GeoJSON.Point>>(() => {
    return {
      type: 'FeatureCollection',
      features: reports
        .filter((r) => r.coordinates && r.locationConsented)
        .map((r) => ({
          type: 'Feature',
          properties: { id: r.id, title: r.title },
          geometry: { type: 'Point', coordinates: r.coordinates! },
        })),
    };
  }, [reports]);

  // Initialize MapLibre once
  useEffect(() => {
    if (!mapContainerRef.current) return;
    setMapUnavailable(false);
    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: mapContainerRef.current,
        style: {
          version: 8,
          sources: {
            carto: {
              type: 'raster',
              tiles: [
                'https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
                'https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
                'https://c.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}@2x.png',
              ],
              tileSize: 256,
              attribution: '&copy; OpenStreetMap &copy; CARTO',
            },
          },
          layers: [{ id: 'carto-dark', type: 'raster', source: 'carto' }],
        },
        center: city.center,
        zoom: city.defaultZoom,
        attributionControl: { compact: true },
      });
    } catch {
      setMapUnavailable(true);
      return;
    }

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      // Empty GeoJSON sources initialized up front
      const emptyFC: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
      map.addSource('incidents', { type: 'geojson', data: emptyFC });
      map.addSource('community-reports', { type: 'geojson', data: emptyFC });
      map.addSource('ctx-communities', { type: 'geojson', data: emptyFC });
      map.addSource('ctx-speed', { type: 'geojson', data: emptyFC });
      map.addSource('ctx-bikeways', { type: 'geojson', data: emptyFC });
      map.addSource('ctx-truck', { type: 'geojson', data: emptyFC });
      map.addSource('ctx-ctrain', { type: 'geojson', data: emptyFC });
      map.addSource('ctx-schools', { type: 'geojson', data: emptyFC });

      // Contextual layers underneath incidents
      map.addLayer({
        id: 'ctx-communities-line',
        type: 'line',
        source: 'ctx-communities',
        layout: { visibility: 'none' },
        paint: { 'line-color': '#475569', 'line-width': 0.8, 'line-opacity': 0.55 },
      });
      map.addLayer({
        id: 'ctx-truck-line',
        type: 'line',
        source: 'ctx-truck',
        layout: { visibility: 'none' },
        paint: { 'line-color': '#94A3B8', 'line-width': 2.2, 'line-opacity': 0.55 },
      });
      map.addLayer({
        id: 'ctx-speed-line',
        type: 'line',
        source: 'ctx-speed',
        layout: { visibility: 'none' },
        paint: {
          'line-color': [
            'case',
            ['>=', ['get', 'speed'], 80],
            '#EF4444',
            ['>=', ['get', 'speed'], 60],
            '#F97316',
            '#EAB308',
          ],
          'line-width': 2,
          'line-opacity': 0.7,
        },
      });
      map.addLayer({
        id: 'ctx-bikeways-line',
        type: 'line',
        source: 'ctx-bikeways',
        layout: { visibility: 'none' },
        paint: { 'line-color': '#22C55E', 'line-width': 1.8, 'line-opacity': 0.75 },
      });
      map.addLayer({
        id: 'ctx-ctrain-circle',
        type: 'circle',
        source: 'ctx-ctrain',
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': 4.5,
          'circle-color': '#38BDF8',
          'circle-stroke-width': 1.5,
          'circle-stroke-color': '#070B14',
        },
      });
      map.addLayer({
        id: 'ctx-schools-circle',
        type: 'circle',
        source: 'ctx-schools',
        layout: { visibility: 'none' },
        paint: {
          'circle-radius': 3.5,
          'circle-color': '#34D399',
          'circle-opacity': 0.85,
        },
      });

      // Heatmap layer
      map.addLayer({
        id: 'incidents-heat',
        type: 'heatmap',
        source: 'incidents',
        layout: { visibility: 'none' },
        paint: {
          'heatmap-weight': 1,
          'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 9, 0.8, 14, 2.2],
          'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 9, 14, 14, 34],
          'heatmap-opacity': 0.55,
          'heatmap-color': [
            'interpolate',
            ['linear'],
            ['heatmap-density'],
            0,
            'rgba(0,0,0,0)',
            0.25,
            'rgba(56,189,248,0.45)',
            0.55,
            'rgba(234,179,8,0.65)',
            0.85,
            'rgba(239,68,68,0.85)',
          ],
        },
      });

      // Recency Outer Ring 3 (past 24h)
      map.addLayer({
        id: 'inc-ring-3',
        type: 'circle',
        source: 'incidents',
        filter: ['>=', ['get', 'tier'], 3],
        paint: {
          'circle-radius': ['+', ['get', 'radius'], 17],
          'circle-color': 'transparent',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 1.2,
          'circle-stroke-opacity': 0.4,
        },
      });
      // Recency Outer Ring 2 (past 7d)
      map.addLayer({
        id: 'inc-ring-2',
        type: 'circle',
        source: 'incidents',
        filter: ['>=', ['get', 'tier'], 2],
        paint: {
          'circle-radius': ['+', ['get', 'radius'], 11],
          'circle-color': 'transparent',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 1.3,
          'circle-stroke-opacity': 0.55,
        },
      });
      // Recency Outer Ring 1 (past 30d)
      map.addLayer({
        id: 'inc-ring-1',
        type: 'circle',
        source: 'incidents',
        filter: ['>=', ['get', 'tier'], 1],
        paint: {
          'circle-radius': ['+', ['get', 'radius'], 5.5],
          'circle-color': 'transparent',
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 1.4,
          'circle-stroke-opacity': 0.72,
        },
      });

      // Core collision markers (neutral hollow ring when severity is unknown!)
      map.addLayer({
        id: 'incidents-core',
        type: 'circle',
        source: 'incidents',
        paint: {
          'circle-radius': ['get', 'radius'],
          'circle-color': ['case', ['==', ['get', 'isUnknown'], 1], 'rgba(7,11,20,0.65)', ['get', 'color']],
          'circle-stroke-color': ['case', ['==', ['get', 'isSelected'], 1], '#FFFFFF', ['get', 'color']],
          'circle-stroke-width': ['case', ['==', ['get', 'isSelected'], 1], 3, 2],
          'circle-opacity': 0.92,
        },
      });

      // Community observations layer (distinct diamond/amber marker look)
      map.addLayer({
        id: 'community-reports-circle',
        type: 'circle',
        source: 'community-reports',
        paint: {
          'circle-radius': 6,
          'circle-color': '#F59E0B',
          'circle-stroke-width': 2,
          'circle-stroke-color': '#070B14',
        },
      });

      map.on('mouseenter', 'incidents-core', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'incidents-core', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('click', 'incidents-core', (e) => {
        const id = e.features?.[0]?.properties?.id as string | undefined;
        if (!id) return;
        setSelectedIncidentId(id);
        onSelectContext({ incidentId: id });
        const el = feedRefs.current.get(id);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });

      setMapReady(true);
    });

    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
  }, [city.id]);

  // Update city view when switching city
  useEffect(() => {
    if (mapRef.current && mapReady) {
      mapRef.current.flyTo({ center: city.center, zoom: city.defaultZoom, duration: 900 });
    }
  }, [city.id, mapReady]);

  // Sync incidents GeoJSON
  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    const src = mapRef.current.getSource('incidents') as maplibregl.GeoJSONSource | undefined;
    src?.setData(incidentsGeoJson);
  }, [incidentsGeoJson, mapReady]);

  // Sync community reports GeoJSON
  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    const src = mapRef.current.getSource('community-reports') as maplibregl.GeoJSONSource | undefined;
    src?.setData(reportsGeoJson);
  }, [reportsGeoJson, mapReady]);

  // Sync contextual layers data when loaded
  useEffect(() => {
    if (!mapRef.current || !mapReady || !layers) return;
    const m = mapRef.current;
    (m.getSource('ctx-communities') as maplibregl.GeoJSONSource | undefined)?.setData(layers.communitiesGeoJson);
    (m.getSource('ctx-speed') as maplibregl.GeoJSONSource | undefined)?.setData(layers.speedLimitsGeoJson);
    (m.getSource('ctx-bikeways') as maplibregl.GeoJSONSource | undefined)?.setData(layers.bikewaysGeoJson);
    (m.getSource('ctx-truck') as maplibregl.GeoJSONSource | undefined)?.setData(layers.truckRoutesGeoJson);
    (m.getSource('ctx-ctrain') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: layers.ctrain.map((c) => ({
        type: 'Feature',
        properties: { name: c.name },
        geometry: { type: 'Point', coordinates: [c.lng, c.lat] },
      })),
    });
    (m.getSource('ctx-schools') as maplibregl.GeoJSONSource | undefined)?.setData({
      type: 'FeatureCollection',
      features: layers.schools.map((s) => ({
        type: 'Feature',
        properties: { name: s.name },
        geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
      })),
    });
  }, [layers, mapReady]);

  // Sync layer visibility flags
  useEffect(() => {
    if (!mapRef.current || !mapReady) return;
    const m = mapRef.current;
    const setVis = (id: string, on: boolean) => {
      if (m.getLayer(id)) m.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    };
    setVis('incidents-heat', activeLayers.heatmap);
    setVis('ctx-speed-line', activeLayers.speedLimits);
    setVis('ctx-ctrain-circle', activeLayers.ctrain);
    setVis('ctx-schools-circle', activeLayers.schools);
    setVis('ctx-bikeways-line', activeLayers.bikeways);
    setVis('ctx-truck-line', activeLayers.truckRoutes);
    setVis('ctx-communities-line', activeLayers.communities);
    setVis('community-reports-circle', activeLayers.communityReports);
  }, [activeLayers, mapReady]);

  const handleToggleLayer = (key: keyof typeof activeLayers) => {
    const next = !activeLayers[key];
    setActiveLayers((prev) => ({ ...prev, [key]: next }));
    if (
      next &&
      ['speedLimits', 'ctrain', 'schools', 'bikeways', 'truckRoutes', 'communities'].includes(key) &&
      !layers
    ) {
      onRequestLayers();
    }
  };

  const handleSelectFromFeed = (inc: NormalizedIncident) => {
    setSelectedIncidentId(inc.id);
    onSelectContext({ incidentId: inc.id, locationId: inc.title });
    mapRef.current?.flyTo({ center: [inc.longitude, inc.latitude], zoom: 14.2, duration: 750 });
  };

  const apiErrorMessage =
    city.status !== 'active'
      ? 'Vancouver live incident data unavailable. Use OSIN street map for ICBC historical aggregates.'
      : feedMeta.currentError && feedMeta.historicalError
        ? feedMeta.usingCachedData
          ? `Live API unreachable (${feedMeta.currentError}). Displaying last locally cached Vancouver retrieval.`
          : `Unable to reach Vancouver Open Data (${feedMeta.currentError}). No demonstration records substituted.`
        : null;

  const renderFeedList = (compact?: boolean) => (
    <div className={`overflow-y-auto dark-scroll ${compact ? 'max-h-[46vh]' : 'flex-1'}`}>
      {visibleIncidents.length === 0 ? (
        <div className="p-5 text-xs text-slate-400 space-y-2">
          <p className="font-semibold text-slate-200">
            {timeRange === 'current'
              ? 'No verified live collision feed available.'
              : 'No individual collision records available for this filter.'}
          </p>
          <p>
            Historical aggregate collision locations are available on the OSIN street map. Missing data does not indicate safety.
          </p>
          {timeRange !== '30d' && (
            <button
              onClick={() => setTimeRange('30d')}
              className="rounded border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-sky-200 hover:bg-sky-500/25 cursor-pointer"
            >
              Show past 30 days
            </button>
          )}
        </div>
      ) : (
        <div className="divide-y divide-white/5">
          {visibleIncidents.map((inc) => {
            const active = inc.id === selectedIncidentId;
            const prevColor = PREVENTABILITY_META[inc.preventability.level].color;
            const tier = getRecencyTier(inc.startUtc, nowMs);
            return (
              <button
                key={inc.id}
                ref={(el) => {
                  if (el) feedRefs.current.set(inc.id, el);
                  else feedRefs.current.delete(inc.id);
                }}
                onClick={() => handleSelectFromFeed(inc)}
                className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                  active ? 'bg-sky-500/15 border-l-2 border-sky-400' : 'hover:bg-white/[0.04]'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className="mt-1 inline-flex h-3 w-3 rounded-full shrink-0 border-2"
                    style={{
                      borderColor: getMarkerColor(inc, colorMode, nowMs),
                      backgroundColor:
                        inc.severity === 'unknown' ? 'transparent' : getMarkerColor(inc, colorMode, nowMs),
                      boxShadow: tier >= 3 ? `0 0 8px ${prevColor}88` : undefined,
                    }}
                    title={inc.severityLabel}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs font-semibold text-slate-100">{inc.title}</p>
                      <span className="font-mono text-[10px] text-slate-400 shrink-0 tabular-nums">
                        {formatRelativeTime(inc.startUtc, nowMs)}
                      </span>
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-400 leading-snug">
                      {inc.description}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono">
                      <span style={{ color: prevColor }}>
                        {PREVENTABILITY_META[inc.preventability.level].shortLabel}
                      </span>
                      <span className="text-slate-500">· {inc.severity === 'unknown' ? 'Sev. unk' : inc.severityLabel}</span>
                      {inc.isActiveFeed && <span className="text-rose-400">· ACTIVE</span>}
                      <span className="text-slate-500">
                        · {formatLocalDateTime(inc.startUtc, city.timeZone, { short: true })}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="relative flex h-[calc(100vh-52px)] w-full overflow-hidden bg-[#070B14]">
      {/* Desktop Chronological Incident Feed (USGS-inspired left rail) */}
      <aside className="hidden md:flex w-[345px] lg:w-[375px] shrink-0 flex-col border-r border-white/10 bg-[#080E1C]/95 backdrop-blur-md z-20">
        {/* Observatory Title Header */}
        <div className="border-b border-white/10 px-4 py-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-sky-400">
                PATH TO ZERO
              </p>
              <h1 className="font-display text-lg font-bold text-white leading-tight">
                {city.observatoryTitle}
              </h1>
            </div>
            <button
              onClick={onRefresh}
              disabled={isRefreshing || city.status !== 'active'}
              title="Refresh live Vancouver feed"
              className="rounded-md border border-white/15 bg-white/5 p-2 text-slate-300 hover:bg-white/10 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-sky-400' : ''}`} />
            </button>
          </div>
          <p className="mt-1 text-[11px] text-slate-400 leading-snug">{city.subtitle}</p>

          {/* Compact telemetry row explicitly requested */}
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-md border border-white/10 bg-[#070B14] px-2.5 py-2 text-[10px] font-mono">
            <div>
              <span className="text-slate-500 block">ACTIVE</span>
              <span className="text-rose-300 font-semibold tabular-nums">
                {feedMeta.activeCollisionCount} col. / {feedMeta.activeIncidentCount}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">LOADED</span>
              <span className="text-sky-300 font-semibold tabular-nums">
                {visibleIncidents.length}
                {feedMeta.historicalTotalInArchive ? ` / ${(feedMeta.historicalTotalInArchive / 1000).toFixed(1)}k` : ''}
              </span>
            </div>
            <div>
              <span className="text-slate-500 block">DELAY</span>
              <span className="text-slate-200 font-semibold tabular-nums">
                {feedMeta.reportingDelayMinutes !== null ? `${feedMeta.reportingDelayMinutes}m` : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* Filter & sort controls */}
        <div className="space-y-2 border-b border-white/10 px-3.5 py-2.5 text-[11px]">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-500 absolute left-2.5 top-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter location, corridor, description..."
              className="w-full rounded border border-white/10 bg-[#070B14] pl-8 pr-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <select
              aria-label="Time window filter"
              value={timeRange}
              onChange={(e) => setTimeRange(e.target.value as ObservatoryTimeRange)}
              className="rounded border border-white/10 bg-[#070B14] px-2 py-1 text-[11px] text-slate-200"
            >
              <option value="current">Active feed now</option>
              <option value="24h">Past 24 hours</option>
              <option value="7d">Past 7 days</option>
              <option value="30d">Past 30 days</option>
              <option value="1y">Past year (loaded)</option>
              <option value="custom">Custom dates</option>
              <option value="all">All loaded records</option>
            </select>

            <select
              aria-label="Sort incidents"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as ObservatorySortMode)}
              className="rounded border border-white/10 bg-[#070B14] px-2 py-1 text-[11px] text-slate-200"
            >
              <option value="recency">Sort: Most recent</option>
              <option value="severity">Sort: Severity</option>
              <option value="preventability">Sort: Prevention opp.</option>
              <option value="location">Sort: Location</option>
            </select>
          </div>

          {timeRange === 'custom' && (
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="date"
                value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                className="rounded border border-white/10 bg-[#070B14] px-2 py-1 text-[10px] text-slate-200"
              />
              <input
                type="date"
                value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                className="rounded border border-white/10 bg-[#070B14] px-2 py-1 text-[10px] text-slate-200"
              />
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={showNonCollisions}
                onChange={(e) => setShowNonCollisions(e.target.checked)}
                className="accent-sky-400"
              />
              Include non-collisions
            </label>
            <button
              onClick={onLoadMoreHistorical}
              disabled={isLoadingMore || city.status !== 'active'}
              className="inline-flex items-center gap-1 text-[10px] font-mono text-sky-400 hover:text-sky-300 disabled:opacity-40 cursor-pointer"
            >
              <Download className="h-3 w-3" />
              {isLoadingMore ? 'Loading...' : '+500 older'}
            </button>
          </div>
        </div>

        {/* Chronological list */}
        {renderFeedList(false)}

        {/* Feed metadata footer */}
        <div className="border-t border-white/10 bg-[#070B14]/90 px-3.5 py-2 text-[10px] font-mono text-slate-500 space-y-0.5">
          <div className="flex items-center justify-between">
            <span>
              {feedMeta.usingCachedData
                ? 'CACHE FALLBACK'
                : feedMeta.currentAvailable
                  ? '● LIVE API'
                  : '○ API OFFLINE'}
            </span>
            <a
              href={city.apis.currentIncidentsDocsUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-slate-400 hover:text-sky-300"
            >
              data.calgary.ca <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
          <p className="truncate">
            Updated: {feedMeta.lastSuccessfulFetchIso ? formatLocalDateTime(feedMeta.lastSuccessfulFetchIso, city.timeZone, { timeOnly: true }) : 'Never'}
            {feedMeta.mostRecentIncidentUtc ? ` · Latest: ${formatRelativeTime(feedMeta.mostRecentIncidentUtc, nowMs)}` : ''}
          </p>
        </div>
      </aside>

      {/* Main dominant MapLibre Canvas */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Keep feed warnings outside the map so they cannot cover playback controls. */}
        {apiErrorMessage && (
          <div className="flex shrink-0 items-center gap-2 border-b border-amber-400/40 bg-[#0A101E]/95 px-3.5 py-2 text-xs text-amber-200 backdrop-blur-md shadow-lg">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{apiErrorMessage}</span>
          </div>
        )}

        <div className="relative min-h-0 flex-1">
          <div ref={mapContainerRef} className="h-full w-full" />
          {mapUnavailable && <div role="alert" className="absolute inset-0 flex items-center justify-center p-8 text-center text-slate-200">Interactive map unavailable. This map requires WebGL2 and graphics acceleration. The incident list and other sections remain available.</div>}
        {/* Top-left floating mobile title (hidden on desktop) */}
        <div className="md:hidden absolute left-3 top-3 z-10 max-w-[75%] rounded-lg border border-white/10 bg-[#070B14]/85 px-3 py-2 backdrop-blur-md">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-sky-400">PATH TO ZERO</p>
          <p className="font-display text-sm font-bold text-white leading-tight">{city.observatoryTitle}</p>
        </div>

        {/* Top-right observatory controls strip (below map zoom controls) */}
        <div className="absolute left-3 top-3 hidden md:flex items-center gap-2 z-10">
          {weather && (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#080E1C]/88 px-2.5 py-1.5 text-[11px] backdrop-blur-md">
              <CloudSnow className={`h-3.5 w-3.5 ${weather.potentialSnowIce ? 'text-amber-300' : 'text-sky-400'}`} />
              <span className="font-mono text-slate-200 tabular-nums">
                {weather.temperatureC !== null ? `${weather.temperatureC.toFixed(0)}°C` : ''} {weather.conditionLabel}
              </span>
              {weather.potentialSnowIce && (
                <span className="text-[10px] font-mono text-amber-300">· ICE RISK</span>
              )}
            </div>
          )}

          <button
            onClick={() => setShowLayersPanel((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium backdrop-blur-md transition-colors cursor-pointer ${
              showLayersPanel
                ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                : 'border-white/15 bg-[#080E1C]/88 text-slate-200 hover:bg-white/10'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Layers
          </button>

          <button
            onClick={() => setShowPatterns(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#080E1C]/88 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10 backdrop-blur-md cursor-pointer"
          >
            <BarChart3 className="h-3.5 w-3.5 text-sky-400" />
            Patterns
          </button>

          <button
            onClick={() => {
              if (playbackActive) {
                setPlaybackActive(false);
              } else {
                if (playbackProgress >= 100) setPlaybackProgress(0);
                setPlaybackActive(true);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-[#080E1C]/88 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10 backdrop-blur-md cursor-pointer"
          >
            {playbackActive ? (
              <Pause className="h-3.5 w-3.5 text-amber-300" />
            ) : (
              <Play className="h-3.5 w-3.5 text-emerald-400" />
            )}
            {playbackActive ? 'Pause' : 'Animate'}
          </button>
        </div>

        {/* Layers popover panel */}
        {showLayersPanel && (
          <div className="absolute left-3 top-14 z-20 w-[265px] rounded-lg border border-white/15 bg-[#0A101E]/95 p-3.5 text-xs backdrop-blur-xl shadow-2xl space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Contextual Layers</span>
              <span className="font-mono text-[10px] text-slate-400">
                {layersLoading ? 'Fetching...' : layers ? 'Cached' : 'On demand'}
              </span>
            </div>
            {(
              [
                ['heatmap', 'Risk density heatmap', '#EF4444'],
                ['speedLimits', 'Speed limits ≥50 km/h (not connected)', '#F97316'],
                ['ctrain', 'Transit stations (not connected)', '#38BDF8'],
                ['schools', 'Schools (not connected)', '#34D399'],
                ['bikeways', 'On-street bikeways (not connected)', '#22C55E'],
                ['truckRoutes', 'Truck routes (not connected)', '#94A3B8'],
                ['communities', 'Community boundaries (not connected)', '#64748B'],
                ['communityReports', 'Community reports (amber)', '#F59E0B'],
              ] as [keyof typeof activeLayers, string, string][]
            ).map(([key, label, color]) => (
              <label key={key} className="flex items-center gap-2 cursor-pointer text-slate-200">
                <input
                  type="checkbox"
                  checked={activeLayers[key]}
                  onChange={() => handleToggleLayer(key)}
                  className="accent-sky-400"
                />
                <span className="inline-block h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: color }} />
                <span className="truncate">{label}</span>
              </label>
            ))}
            <p className="border-t border-white/10 pt-2 text-[10px] text-slate-500">
              <Database className="inline h-3 w-3 mr-1" />
              No verified Vancouver live feed or contextual layers connected. Use historical street atlas evidence.
            </p>
          </div>
        )}

        {/* Playback slider bar when active/partial */}
        {(playbackActive || playbackProgress < 100) && (
          <div className="absolute left-1/2 -translate-x-1/2 bottom-24 md:bottom-5 z-20 flex w-[min(420px,90%)] items-center gap-3 rounded-lg border border-white/15 bg-[#0A101E]/92 px-3.5 py-2 backdrop-blur-md shadow-xl">
            <button
              onClick={() => setPlaybackActive((v) => !v)}
              className="text-sky-300 hover:text-white cursor-pointer"
            >
              {playbackActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              value={playbackProgress}
              onChange={(e) => {
                setPlaybackActive(false);
                setPlaybackProgress(Number(e.target.value));
              }}
              className="atlas-slider flex-1"
            />
            <span className="font-mono text-[10px] text-slate-300 tabular-nums w-10 text-right">
              {Math.round(playbackProgress)}%
            </span>
          </div>
        )}

        {/* Compact USGS-style bottom-right Legend + Colour Encoding Switch */}
        <div className="hidden sm:block absolute right-3 bottom-7 z-10 w-[238px] rounded-lg border border-white/15 bg-[#080E1C]/90 p-3 text-[11px] backdrop-blur-md shadow-xl space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
              Color by
            </span>
            <select
              aria-label="Marker color encoding"
              value={colorMode}
              onChange={(e) => setColorMode(e.target.value as ObservatoryColorMode)}
              className="rounded border border-white/15 bg-[#070B14] px-1.5 py-0.5 text-[10px] text-slate-100"
            >
              <option value="preventability">Preventability</option>
              <option value="severity">Documented severity</option>
              <option value="recency">Recency</option>
              <option value="category">Incident category</option>
            </select>
          </div>

          <div className="space-y-1 text-[10px]">
            {colorMode === 'preventability' &&
              (['strong', 'likely', 'plausible', 'limited', 'insufficient'] as const).map((k) => (
                <div key={k} className="flex items-center gap-2 text-slate-300">
                  <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: PREVENTABILITY_META[k].color }} />
                  <span>{PREVENTABILITY_META[k].shortLabel}</span>
                </div>
              ))}
            {colorMode === 'severity' &&
              Object.entries(SEVERITY_COLORS).map(([k, col]) => (
                <div key={k} className="flex items-center gap-2 text-slate-300">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border"
                    style={{
                      borderColor: col,
                      backgroundColor: k === 'unknown' ? 'transparent' : col,
                    }}
                  />
                  <span className="capitalize">{k.replace('_', ' ')}</span>
                </div>
              ))}
            {colorMode === 'recency' && (
              <>
                <div className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full bg-red-500" />Past 24 hours (3 rings)</div>
                <div className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full bg-orange-500" />Past 7 days (2 rings)</div>
                <div className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full bg-yellow-500" />Past 30 days (1 ring)</div>
                <div className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full bg-sky-400" />Older (0 rings)</div>
              </>
            )}
            {colorMode === 'category' && (
              <>
                <div className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full bg-red-500" />Pedestrian</div>
                <div className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full bg-orange-500" />Cyclist</div>
                <div className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full bg-yellow-500" />Multi-vehicle</div>
                <div className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full bg-sky-400" />Two-vehicle</div>
                <div className="flex items-center gap-2 text-slate-300"><span className="h-2.5 w-2.5 rounded-full bg-slate-400" />General traffic</div>
              </>
            )}
          </div>

          <div className="border-t border-white/10 pt-1.5 text-[10px] text-slate-400 flex items-center justify-between">
            <span>Size = severity</span>
            <span>Rings = recency</span>
          </div>
        </div>

        {/* Mobile expandable bottom incident sheet */}
        <div className="md:hidden fixed inset-x-0 bottom-0 z-30 border-t border-white/15 bg-[#080E1C]/97 backdrop-blur-xl shadow-2xl">
          <button
            onClick={() => setMobileSheetOpen((v) => !v)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-xs font-semibold text-white cursor-pointer"
          >
            <span>
              {visibleIncidents.length} collisions · {feedMeta.activeCollisionCount} active
            </span>
            {mobileSheetOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
          {mobileSheetOpen && renderFeedList(true)}
        </div>
        </div>
      </div>

      {/* Individual Collision Explorer slide-over */}
      {selectedIncident && (
        <CollisionExplorerDrawer
          incident={selectedIncident}
          allHistorical={allIncidents}
          city={city}
          layers={layers}
          onClose={() => {
            setSelectedIncidentId(null);
            onSelectContext({ incidentId: null });
          }}
          onSaveOverride={onSaveOverride}
          onSelectContext={onSelectContext}
          onNavigate={onNavigate}
        />
      )}

      {/* Pattern Discovery Modal */}
      {showPatterns && (
        <PatternDiscoveryModal
          incidents={allIncidents}
          city={city}
          onClose={() => setShowPatterns(false)}
          onSelectLocation={(loc) => {
            setSearchQuery(loc);
            setTimeRange('all');
          }}
        />
      )}
    </div>
  );
};
