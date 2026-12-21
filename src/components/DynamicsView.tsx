import React, { useMemo, useState } from 'react';
import { AlertTriangle, X, ArrowRight } from 'lucide-react';
import {
  AdaptiveCapacity,
  SharedSelectionContext,
  ViewId,
} from '../types/schema';
import {
  ADAPTIVE_CAPACITIES,
  CAUSAL_EDGES,
  CONTROLLERS,
  FEEDBACK_LOOPS,
} from '../data/systemsData';

interface DynamicsViewProps {
  context: SharedSelectionContext;
  onSelectContext: (partial: Partial<SharedSelectionContext>) => void;
  onNavigate: (view: ViewId) => void;
}

// Carefully arranged circular-orbital EMCT system layout for dramatic legible causal flow
const SYSTEM_VARIABLES = [
  { id: 'v-design', controllerId: 'ctrl-calgary-mobility', label: 'Road design & width', x: 185, y: 140 },
  { id: 'v-speed', controllerId: 'ctrl-drivers', label: 'Driving speed & behaviour', x: 430, y: 80 },
  { id: 'v-weather', controllerId: 'ctrl-calgary-mobility', label: 'Snow, ice & darkness', x: 685, y: 140 },
  { id: 'v-volume', controllerId: 'ctrl-transit', label: 'Traffic & freight volume', x: 785, y: 290 },
  { id: 'v-fatal', controllerId: 'ctrl-pedestrians', label: 'Collisions & harm', x: 675, y: 445 },
  { id: 'v-opinion', controllerId: 'ctrl-community', label: 'Community reports', x: 430, y: 505 },
  { id: 'v-politics', controllerId: 'ctrl-calgary-council', label: 'Council decisions', x: 185, y: 445 },
  { id: 'v-funding', controllerId: 'ctrl-calgary-council', label: 'Capital & SNIC budget', x: 95, y: 295 },
  { id: 'v-enforce', controllerId: 'ctrl-alberta-gov', label: 'Automated enforcement', x: 430, y: 230 },
  { id: 'v-data', controllerId: 'ctrl-ems', label: 'Severity & trauma data', x: 430, y: 365 },
];

const SYSTEM_FLOWS = [
  { id: 'f1', source: 'v-design', target: 'v-speed', type: 'reinforcing' as const, documented: true, label: 'Wide arterials cue higher speeds', capacity: 'adaptability' as AdaptiveCapacity },
  { id: 'f2', source: 'v-speed', target: 'v-fatal', type: 'reinforcing' as const, documented: true, label: 'Kinetic energy escalates lethality', capacity: 'external_regulation' as AdaptiveCapacity },
  { id: 'f3', source: 'v-weather', target: 'v-fatal', type: 'reinforcing' as const, documented: true, label: 'Chinook freeze–thaw & darkness', capacity: 'external_regulation' as AdaptiveCapacity },
  { id: 'f4', source: 'v-volume', target: 'v-fatal', type: 'reinforcing' as const, documented: true, label: 'Exposure drives crash frequency', capacity: 'external_regulation' as AdaptiveCapacity },
  { id: 'f5', source: 'v-fatal', target: 'v-opinion', type: 'balancing' as const, documented: true, label: 'Harm sparks citizen reporting', capacity: 'adaptability' as AdaptiveCapacity },
  { id: 'f6', source: 'v-opinion', target: 'v-politics', type: 'balancing' as const, documented: false, label: 'Safety vs. throughput trade-offs', capacity: 'coordination' as AdaptiveCapacity },
  { id: 'f7', source: 'v-politics', target: 'v-funding', type: 'broken' as const, documented: true, label: 'Budget backlog delays redesign', capacity: 'acquisition' as AdaptiveCapacity, breakNote: 'Vast suburban lane-km network competes for Safer Mobility retrofit dollars.' },
  { id: 'f8', source: 'v-funding', target: 'v-design', type: 'balancing' as const, documented: true, label: 'Capital builds safer crossings', capacity: 'acquisition' as AdaptiveCapacity },
  { id: 'f9', source: 'v-enforce', target: 'v-speed', type: 'broken' as const, documented: true, label: 'Alberta restricts photo radar', capacity: 'coordination' as AdaptiveCapacity, breakNote: 'Provincial Traffic Safety Act rules restrict corridor-wide automated speed enforcement.' },
  { id: 'f10', source: 'v-fatal', target: 'v-data', type: 'broken' as const, documented: true, label: 'Camera-to-trauma severity gap', capacity: 'adaptability' as AdaptiveCapacity, breakNote: '35ra-9556 open feed lacks linked injury severity, speed, and TrafficCounts denominators.' },
  { id: 'f11', source: 'v-data', target: 'v-politics', type: 'balancing' as const, documented: true, label: 'Assessment informs motions', capacity: 'coordination' as AdaptiveCapacity },
  { id: 'f12', source: 'v-politics', target: 'v-enforce', type: 'broken' as const, documented: true, label: 'Statutory gate blocks local action', capacity: 'coordination' as AdaptiveCapacity, breakNote: 'Calgary Council cannot override provincial automated enforcement restrictions.' },
];

export const DynamicsView: React.FC<DynamicsViewProps> = ({
  context,
  onSelectContext,
  onNavigate,
}) => {
  const [selectedVarId, setSelectedVarId] = useState<string>('v-fatal');
  const [activeLoopId, setActiveLoopId] = useState<string>(FEEDBACK_LOOPS[0].id);
  const [selectedBreakId, setSelectedBreakId] = useState<string | null>('f7');
  const [flowFilter, setFlowFilter] = useState<'all' | 'reinforcing' | 'balancing' | 'broken'>('all');

  const nodeMap = useMemo(() => {
    const m = new Map<string, (typeof SYSTEM_VARIABLES)[number]>();
    SYSTEM_VARIABLES.forEach((v) => m.set(v.id, v));
    return m;
  }, []);

  // Upstream & downstream highlighting for selected variable
  const { upstreamSet, downstreamSet } = useMemo(() => {
    const up = new Set<string>();
    const down = new Set<string>();
    SYSTEM_FLOWS.forEach((f) => {
      if (f.target === selectedVarId) up.add(f.source);
      if (f.source === selectedVarId) down.add(f.target);
    });
    return { upstreamSet: up, downstreamSet: down };
  }, [selectedVarId]);

  const activeLoop = FEEDBACK_LOOPS.find((l) => l.id === activeLoopId) || FEEDBACK_LOOPS[0];
  const selectedBreak = SYSTEM_FLOWS.find((f) => f.id === selectedBreakId) || null;
  const selectedVar = nodeMap.get(selectedVarId);

  return (
    <div className="relative h-[calc(100vh-52px)] min-h-[580px] w-full overflow-hidden atlas-backdrop">
      {/* Top-left filter pill strip */}
      <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-white/15 bg-[#0C1220]/90 p-0.5 backdrop-blur-md text-[11px]">
          {([
            { id: 'all', label: 'All flows' },
            { id: 'reinforcing', label: 'Reinforcing' },
            { id: 'balancing', label: 'Balancing' },
            { id: 'broken', label: 'Broken loops' },
          ] as const).map((t) => (
            <button
              key={t.id}
              onClick={() => setFlowFilter(t.id)}
              className={`rounded px-2.5 py-1.5 font-medium cursor-pointer ${
                flowFilter === t.id ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Subtle top-right key */}
      <div className="pointer-events-none hidden md:flex items-center gap-4 absolute right-4 top-4 z-20 text-[11px] text-slate-300">
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-sky-400" /> Balancing</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 bg-amber-400" /> Reinforcing</span>
        <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 border-t-2 border-dashed border-rose-500" /> Broken feedback</span>
      </div>

      {/* Full-viewport animated causal SVG */}
      <svg
        viewBox="0 0 880 575"
        className="h-full w-full select-none pb-20"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label="Animated EMCT causal dynamics network showing flowing relationships and broken feedback loops"
      >
        <defs>
          <filter id="dyn-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <marker id="m-bal" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#38BDF8" />
          </marker>
          <marker id="m-rei" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#F59E0B" />
          </marker>
          <marker id="m-brk" viewBox="0 0 10 10" refX="26" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#F43F5E" />
          </marker>
        </defs>

        {/* Directional animated flows */}
        {SYSTEM_FLOWS.filter((f) => flowFilter === 'all' || f.type === flowFilter).map((flow) => {
          const s = nodeMap.get(flow.source)!;
          const t = nodeMap.get(flow.target)!;
          const isRelated = flow.source === selectedVarId || flow.target === selectedVarId;
          const color = flow.type === 'broken' ? '#F43F5E' : flow.type === 'balancing' ? '#38BDF8' : '#F59E0B';
          const marker = flow.type === 'broken' ? 'url(#m-brk)' : flow.type === 'balancing' ? 'url(#m-bal)' : 'url(#m-rei)';

          const mx = (s.x + t.x) / 2;
          const my = (s.y + t.y) / 2 - (s.x < t.x ? 22 : -22);
          const d = `M ${s.x} ${s.y} Q ${mx} ${my} ${t.x} ${t.y}`;
          const breakX = 0.25 * s.x + 0.5 * mx + 0.25 * t.x;
          const breakY = 0.25 * s.y + 0.5 * my + 0.25 * t.y;

          return (
            <g key={flow.id} opacity={isRelated || flowFilter === flow.type ? 0.95 : 0.3}>
              {/* Base faint path */}
              <path
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={isRelated ? 2.2 : 1.3}
                opacity={0.32}
                markerEnd={marker}
              />
              {/* Flowing directional pulse */}
              <path
                d={d}
                fill="none"
                stroke={color}
                strokeWidth={isRelated ? 2.8 : 1.6}
                className={flow.type === 'broken' ? 'animate-flow-slow' : 'animate-flow'}
                filter={isRelated ? 'url(#dyn-glow)' : undefined}
              />
              {/* Visually interrupt broken feedback loops */}
              {flow.type === 'broken' && (
                <g
                  transform={`translate(${breakX}, ${breakY})`}
                  onClick={() => setSelectedBreakId(flow.id)}
                  style={{ cursor: 'pointer' }}
                >
                  <circle r={11} fill="#070B14" stroke="#F43F5E" strokeWidth={2} className="node-pulse-ring" />
                  <circle r={8} fill="#4C0519" stroke="#F43F5E" strokeWidth={1.6} />
                  <line x1={-3.5} y1={-3.5} x2={3.5} y2={3.5} stroke="#FDA4AF" strokeWidth={1.8} />
                  <line x1={3.5} y1={-3.5} x2={-3.5} y2={3.5} stroke="#FDA4AF" strokeWidth={1.8} />
                </g>
              )}
            </g>
          );
        })}

        {/* System variable nodes */}
        {SYSTEM_VARIABLES.map((v) => {
          const isSelected = selectedVarId === v.id;
          const isUp = upstreamSet.has(v.id);
          const isDown = downstreamSet.has(v.id);
          const stroke = isSelected
            ? '#FFFFFF'
            : isUp
            ? '#38BDF8'
            : isDown
            ? '#F59E0B'
            : 'rgba(148,163,184,0.45)';
          const r = v.id === 'v-fatal' ? 24 : 19;

          return (
            <g
              key={v.id}
              transform={`translate(${v.x}, ${v.y})`}
              onClick={() => {
                setSelectedVarId(v.id);
                onSelectContext({ controllerId: v.controllerId });
              }}
              style={{ cursor: 'pointer' }}
            >
              {(isSelected || v.id === 'v-fatal') && (
                <circle r={r + 8} fill="none" stroke={v.id === 'v-fatal' ? '#F43F5E' : '#38BDF8'} strokeWidth={1.2} opacity={0.45} className="node-pulse-ring" />
              )}
              <circle
                r={r}
                fill={isSelected ? '#1E293B' : '#0C1220'}
                stroke={stroke}
                strokeWidth={isSelected ? 3 : 2}
                filter={isSelected ? 'url(#dyn-glow)' : undefined}
              />
              <text
                y={r + 16}
                textAnchor="middle"
                fontSize={11}
                fontWeight={isSelected ? 700 : 500}
                fill={isSelected ? '#FFFFFF' : '#CBD5E1'}
                style={{ textShadow: '0 2px 6px rgba(0,0,0,0.9)' }}
              >
                {v.label}
              </text>
              {(isUp || isDown) && !isSelected && (
                <text y={4} textAnchor="middle" fontSize={8.5} fontWeight={600} fill={isUp ? '#38BDF8' : '#F59E0B'}>
                  {isUp ? 'IN' : 'OUT'}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {/* Bottom floating Feedback Loop Sequence Inspector */}
      <div className="absolute bottom-3 left-3 right-3 z-20 mx-auto max-w-5xl rounded-lg border border-white/15 bg-[#0C1220]/92 px-4 py-3 backdrop-blur-xl shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {FEEDBACK_LOOPS.map((loop) => (
              <button
                key={loop.id}
                onClick={() => setActiveLoopId(loop.id)}
                className={`rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap cursor-pointer ${
                  activeLoopId === loop.id
                    ? 'bg-sky-500/20 text-sky-200'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                {loop.name.split(' → ')[0]} loop
              </button>
            ))}
          </div>
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            {ADAPTIVE_CAPACITIES[activeLoop.capacity].label} · {activeLoop.evidenceStatus}
          </span>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar text-xs">
          {activeLoop.steps.map((st, idx) => (
            <React.Fragment key={idx}>
              <button
                onClick={() => {
                  onSelectContext({ controllerId: st.controllerId });
                  onNavigate('institutions');
                }}
                className={`rounded border px-2.5 py-1.5 text-left whitespace-nowrap shrink-0 text-[11px] cursor-pointer ${
                  st.status === 'broken'
                    ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                    : st.status === 'delayed'
                    ? 'border-amber-400/50 bg-amber-500/10 text-amber-200'
                    : 'border-white/10 bg-white/5 text-slate-200'
                }`}
              >
                {st.status === 'broken' && <AlertTriangle className="inline h-3 w-3 mr-1" />}
                {st.stage}
              </button>
              {idx < activeLoop.steps.length - 1 && (
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
              )}
            </React.Fragment>
          ))}
        </div>
      </div>

      {/* Slim right drawer when clicking a broken loop gap */}
      {selectedBreak && (
        <aside className="absolute right-3 top-14 z-30 w-72 rounded-lg border border-rose-500/35 bg-[#0C1220]/95 p-4 backdrop-blur-xl shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[10px] font-semibold text-rose-400 uppercase tracking-wider">
              Broken feedback loop
            </span>
            <button
              onClick={() => setSelectedBreakId(null)}
              aria-label="Close break note"
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <h3 className="mt-1 font-display text-sm font-bold text-white">{selectedBreak.label}</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">{selectedBreak.breakNote}</p>
          <p className="mt-2 text-[11px] text-slate-400">
            Selected variable: <strong className="text-white">{selectedVar?.label}</strong>
          </p>
          <button
            onClick={() => {
              onSelectContext({ controllerId: CONTROLLERS[0].id });
              onNavigate('institutions');
            }}
            className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded bg-rose-500/20 border border-rose-500/40 py-1.5 text-xs font-medium text-rose-200 hover:bg-rose-500/30 cursor-pointer"
          >
            Inspect responsible actor <ArrowRight className="h-3 w-3" />
          </button>
        </aside>
      )}
    </div>
  );
};
