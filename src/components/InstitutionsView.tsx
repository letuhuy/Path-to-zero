import React, { useMemo, useState } from 'react';
import { X, ArrowRight } from 'lucide-react';
import {
  AdaptiveCapacity,
  ControllerNode,
  SharedSelectionContext,
  ViewId,
} from '../types/schema';
import { ADAPTIVE_CAPACITIES, CAUSAL_EDGES, CONTROLLERS } from '../data/systemsData';

interface InstitutionsViewProps {
  context: SharedSelectionContext;
  onSelectContext: (partial: Partial<SharedSelectionContext>) => void;
  onNavigate: (view: ViewId) => void;
}

const CAPACITY_COLORS: Record<AdaptiveCapacity, string> = {
  coordination: '#38BDF8',
  adaptability: '#22C55E',
  external_regulation: '#F59E0B',
  acquisition: '#F43F5E',
};

const TIER_ORDER: { tier: ControllerNode['tier']; label: string; y: number }[] = [
  { tier: 'regional_provincial', label: 'Provincial / Regional', y: 90 },
  { tier: 'municipal', label: 'Municipal Authority', y: 205 },
  { tier: 'enforcement_health', label: 'Enforcement & Health', y: 315 },
  { tier: 'market_civil', label: 'Market & Civil Society', y: 425 },
  { tier: 'road_users', label: 'Road Users', y: 530 },
];

const SANKEY_FLOWS = [
  { from: 'BC transportation ministry', to: 'City Council', kind: 'Authority', value: 38, color: '#38BDF8', y1: 110, y2: 120 },
  { from: 'BC transportation ministry', to: 'Vancouver Police Department', kind: 'Authority', value: 26, color: '#F59E0B', y1: 185, y2: 265 },
  { from: 'BC transportation ministry', to: 'Vancouver Engineering Services', kind: 'Funding', value: 32, color: '#22C55E', y1: 315, y2: 225 },
  { from: 'City Council', to: 'Vancouver Engineering Services', kind: 'Funding', value: 42, color: '#22C55E', y1: 155, y2: 210 },
  { from: 'BC Emergency Health Services / Insurers', to: 'Vancouver Engineering Services', kind: 'Information', value: 22, color: '#A78BFA', y1: 420, y2: 250 },
  { from: 'Vancouver Engineering Services', to: 'Safer Streets', kind: 'Design', value: 58, color: '#22C55E', y1: 230, y2: 235 },
  { from: 'Community Reports', to: 'City Council', kind: 'Information', value: 20, color: '#F59E0B', y1: 495, y2: 170 },
  { from: 'Throughput / Friction', to: 'City Council', kind: 'Constraint', value: 28, color: '#F43F5E', y1: 545, y2: 188 },
];

export const InstitutionsView: React.FC<InstitutionsViewProps> = ({
  context,
  onSelectContext,
  onNavigate,
}) => {
  const [layout, setLayout] = useState<'network' | 'hierarchy' | 'sankey'>('network');
  const [capacityFilter, setCapacityFilter] = useState<AdaptiveCapacity | 'all'>('all');
  const [selectedId, setSelectedId] = useState<string>(context.controllerId || 'ctrl-vancouver-council');

  const selected = CONTROLLERS.find((c) => c.id === selectedId) || CONTROLLERS[0];

  const networkPositions = useMemo(() => {
    const cx = 440;
    const cy = 295;
    const r = 215;
    const map = new Map<string, { node: ControllerNode; x: number; y: number }>();
    CONTROLLERS.forEach((node, idx) => {
      const angle = (idx / CONTROLLERS.length) * Math.PI * 2 - Math.PI / 2;
      map.set(node.id, { node, x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r });
    });
    return map;
  }, []);

  const hierarchyPositions = useMemo(() => {
    const map = new Map<string, { node: ControllerNode; x: number; y: number }>();
    TIER_ORDER.forEach(({ tier, y }) => {
      const group = CONTROLLERS.filter((c) => c.tier === tier);
      const pad = 110;
      const w = 880 - pad * 2;
      group.forEach((node, idx) => {
        const x = group.length === 1 ? 440 : pad + (w * idx) / (group.length - 1);
        map.set(node.id, { node, x, y });
      });
    });
    return map;
  }, []);

  const activePositions = layout === 'network' ? networkPositions : hierarchyPositions;

  const visibleEdges = CAUSAL_EDGES.filter(
    (e) => capacityFilter === 'all' || e.capacity === capacityFilter
  );

  const selectController = (id: string) => {
    setSelectedId(id);
    onSelectContext({ controllerId: id });
  };

  return (
    <div className="relative h-[calc(100vh-52px)] min-h-[580px] w-full overflow-hidden atlas-backdrop">
      {/* Top-left floating mode + capacity controls */}
      <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-white/15 bg-[#0C1220]/90 p-0.5 backdrop-blur-md text-xs">
          {([
            { id: 'network', label: 'Network' },
            { id: 'hierarchy', label: 'Hierarchy' },
            { id: 'sankey', label: 'Sankey flows' },
          ] as const).map((m) => (
            <button
              key={m.id}
              onClick={() => setLayout(m.id)}
              className={`rounded px-2.5 py-1.5 font-medium cursor-pointer ${
                layout === m.id ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="hidden sm:flex rounded-md border border-white/15 bg-[#0C1220]/90 p-0.5 backdrop-blur-md text-[11px]">
          <button
            onClick={() => setCapacityFilter('all')}
            className={`rounded px-2 py-1.5 cursor-pointer ${capacityFilter === 'all' ? 'bg-white/10 text-white' : 'text-slate-400'}`}
          >
            All
          </button>
          {(Object.entries(ADAPTIVE_CAPACITIES) as [AdaptiveCapacity, typeof ADAPTIVE_CAPACITIES.coordination][]).map(
            ([k, meta]) => (
              <button
                key={k}
                onClick={() => setCapacityFilter(capacityFilter === k ? 'all' : k)}
                className={`rounded px-2 py-1.5 cursor-pointer ${
                  capacityFilter === k ? 'bg-white/15 text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {meta.label}
              </button>
            )
          )}
        </div>
      </div>

      {/* Main full-viewport SVG stage */}
      {layout !== 'sankey' ? (
        <svg
          viewBox="0 0 880 595"
          className="h-full w-full select-none pr-0 lg:pr-80"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`Institutional responsibility ${layout} map`}
        >
          {layout === 'hierarchy' &&
            TIER_ORDER.map((t) => (
              <g key={t.tier}>
                <line x1={30} y1={t.y} x2={850} y2={t.y} stroke="rgba(148,163,184,0.1)" strokeDasharray="3 5" />
                <text x={32} y={t.y - 30} fontSize={10} fill="#64748B" fontWeight={600}>
                  {t.label}
                </text>
              </g>
            ))}

          {layout === 'network' && (
            <circle cx={440} cy={295} r={215} fill="none" stroke="rgba(56,189,248,0.1)" strokeDasharray="3 6" />
          )}

          {/* Institutional links */}
          {visibleEdges.map((edge) => {
            const s = activePositions.get(edge.source);
            const t = activePositions.get(edge.target);
            if (!s || !t) return null;
            const col = edge.polarity === 'broken' ? '#F43F5E' : CAPACITY_COLORS[edge.capacity];
            const focused = edge.source === selectedId || edge.target === selectedId;
            const mx = layout === 'network' ? 440 : (s.x + t.x) / 2;
            const my = layout === 'network' ? 295 : (s.y + t.y) / 2;

            return (
              <path
                key={edge.id}
                d={`M ${s.x} ${s.y} Q ${mx} ${my} ${t.x} ${t.y}`}
                fill="none"
                stroke={col}
                strokeWidth={focused ? 2.4 : 1.1}
                strokeDasharray={edge.polarity === 'broken' ? '5 4' : undefined}
                opacity={focused ? 0.92 : 0.24}
                className={focused && edge.polarity !== 'broken' ? 'animate-flow' : undefined}
              />
            );
          })}

          {/* Institution nodes */}
          {Array.from(activePositions.values()).map(({ node, x, y }) => {
            const isSel = selectedId === node.id;
            const col = CAPACITY_COLORS[node.primaryCapacity];
            const faded = capacityFilter !== 'all' && node.primaryCapacity !== capacityFilter;

            return (
              <g
                key={node.id}
                transform={`translate(${x}, ${y})`}
                opacity={faded ? 0.28 : 1}
                onClick={() => selectController(node.id)}
                style={{ cursor: 'pointer', transition: 'opacity 200ms ease' }}
              >
                <circle
                  r={isSel ? 18 : 11}
                  fill={isSel ? col : '#0C1220'}
                  stroke={col}
                  strokeWidth={isSel ? 3 : 2}
                />
                <text
                  y={layout === 'hierarchy' ? 28 : y > 295 ? 27 : -18}
                  textAnchor="middle"
                  fontSize={isSel ? 11.5 : 10}
                  fontWeight={isSel ? 700 : 500}
                  fill={isSel ? '#FFFFFF' : '#CBD5E1'}
                  style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}
                >
                  {node.shortName}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        /* SANKEY-STYLE FLOW VIEW */
        <svg
          viewBox="0 0 880 595"
          className="h-full w-full select-none pr-0 lg:pr-80"
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Sankey-style flow diagram of authority, funding, and information across institutions"
        >
          <text x={80} y={55} fill="#94A3B8" fontSize={11} fontWeight={600}>SOURCES OF AUTHORITY & INPUTS</text>
          <text x={600} y={55} fill="#94A3B8" fontSize={11} fontWeight={600}>EXECUTION & OUTCOMES</text>

          {SANKEY_FLOWS.map((fl, i) => (
            <g key={i}>
              <path
                d={`M 250 ${fl.y1} C 430 ${fl.y1}, 430 ${fl.y2}, 605 ${fl.y2}`}
                fill="none"
                stroke={fl.color}
                strokeWidth={fl.value * 0.48}
                opacity={0.34}
              />
              <path
                d={`M 250 ${fl.y1} C 430 ${fl.y1}, 430 ${fl.y2}, 605 ${fl.y2}`}
                fill="none"
                stroke={fl.color}
                strokeWidth={1.6}
                className="animate-flow"
                opacity={0.85}
              />
              <rect x={80} y={fl.y1 - 13} width={170} height={26} rx={4} fill="#0F172A" stroke={fl.color} strokeWidth={1.2} />
              <text x={92} y={fl.y1 + 4} fill="#F1F5F9" fontSize={11} fontWeight={600}>{fl.from}</text>

              <rect x={605} y={fl.y2 - 13} width={180} height={26} rx={4} fill="#0F172A" stroke={fl.color} strokeWidth={1.2} />
              <text x={617} y={fl.y2 + 4} fill="#F1F5F9" fontSize={11} fontWeight={600}>{fl.to}</text>

              <text x={428} y={(fl.y1 + fl.y2) / 2 - 4} textAnchor="middle" fill="#CBD5E1" fontSize={9.5}>
                {fl.kind}
              </text>
            </g>
          ))}
        </svg>
      )}

      {/* Right glass dossier panel */}
      <aside className="absolute right-0 top-0 bottom-0 z-20 hidden lg:block w-80 overflow-y-auto dark-scroll border-l border-white/10 bg-[#0B1120]/94 p-5 backdrop-blur-xl">
        <p className="text-[11px] font-medium" style={{ color: CAPACITY_COLORS[selected.primaryCapacity] }}>
          {ADAPTIVE_CAPACITIES[selected.primaryCapacity].label}
        </p>
        <h2 className="mt-1 font-display text-xl font-bold text-white leading-snug">
          {selected.name}
        </h2>

        <div className="mt-4 space-y-4 border-t border-white/10 pt-4 text-xs leading-relaxed">
          <div>
            <p className="font-semibold text-slate-200">Authority & mandate</p>
            <p className="mt-1 text-slate-400">{selected.authority}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-200">Resources</p>
            <p className="mt-1 text-slate-400">{selected.resources}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-200">Key actions</p>
            <p className="mt-1 text-slate-400">{selected.actions.join(' · ')}</p>
          </div>
          <div>
            <p className="font-semibold text-rose-300">Unresolved constraints</p>
            <p className="mt-1 text-rose-200/85">{selected.constraints.join(' · ')}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-200">Connected actors ({visibleEdges.filter((e) => e.source === selected.id || e.target === selected.id).length})</p>
            <ul className="mt-1.5 space-y-1.5">
              {visibleEdges
                .filter((e) => e.source === selected.id || e.target === selected.id)
                .map((e) => (
                  <li key={e.id} className="rounded bg-white/5 p-2 text-[11px]">
                    <span className={e.polarity === 'broken' ? 'text-rose-300 font-medium' : 'text-slate-200'}>
                      {e.label}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2 border-t border-white/10 pt-4">
          <button
            onClick={() => onNavigate('dynamics')}
            className="inline-flex items-center justify-between rounded border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            Dynamics <ArrowRight className="h-3 w-3" />
          </button>
          <button
            onClick={() => onNavigate('progress')}
            className="inline-flex items-center justify-between rounded border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            Progress <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </aside>

      {/* Mobile compact bottom readout */}
      <div className="lg:hidden absolute bottom-3 left-3 right-3 z-20 rounded-lg border border-white/15 bg-[#0C1220]/94 p-3 backdrop-blur-md">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[10px]" style={{ color: CAPACITY_COLORS[selected.primaryCapacity] }}>
              {ADAPTIVE_CAPACITIES[selected.primaryCapacity].label}
            </p>
            <p className="font-display text-sm font-bold text-white">{selected.name}</p>
            <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">{selected.authority}</p>
          </div>
          <button onClick={() => onNavigate('dynamics')} className="text-sky-300 text-xs shrink-0 flex items-center gap-1 cursor-pointer">
            Loops <X className="hidden" /> <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>
    </div>
  );
};
