import React, { useMemo, useRef, useState, useEffect } from 'react';
import * as d3 from 'd3';
import { LayoutGrid, CircleDot, X, ArrowRight, ExternalLink } from 'lucide-react';
import { Intervention, SharedSelectionContext, ViewId } from '../types/schema';
import { EvidenceLine } from './EvidenceBadge';

interface SolutionsViewProps {
  interventions: Intervention[];
  context: SharedSelectionContext;
  onSelectContext: (partial: Partial<SharedSelectionContext>) => void;
  onNavigate: (view: ViewId) => void;
}

type AxisKey = 'cost' | 'livesSaved' | 'time' | 'feasibility' | 'costEff';

const AXIS_OPTIONS: { id: AxisKey; label: string; unit: string; format: (v: number) => string }[] = [
  { id: 'cost', label: 'Implementation cost', unit: '$M CAD', format: (v) => `$${v.toFixed(1)}M` },
  { id: 'livesSaved', label: 'Est. severe cases saved/yr', unit: '/yr', format: (v) => `${v.toFixed(1)}/yr` },
  { id: 'time', label: 'Implementation time', unit: 'months', format: (v) => `${Math.round(v)} mo` },
  { id: 'feasibility', label: 'Political feasibility', unit: '/100', format: (v) => `${Math.round(v)}/100` },
  { id: 'costEff', label: 'Cost-effectiveness index', unit: 'ratio', format: (v) => `${v.toFixed(2)}` },
];

function getVal(i: Intervention, axis: AxisKey): number {
  switch (axis) {
    case 'cost':
      return i.costMidpoint;
    case 'livesSaved':
      return i.preventedMidpoint;
    case 'time':
      return (i.implementationMonths[0] + i.implementationMonths[1]) / 2;
    case 'feasibility':
      return 100 - i.implementationDifficulty;
    case 'costEff':
      return i.preventedMidpoint / Math.max(0.8, i.costMidpoint);
  }
}

function getEvidenceColor(q: Intervention['evidenceQuality']): string {
  if (q === 'strong') return '#22C55E';
  if (q === 'moderate') return '#38BDF8';
  return '#F59E0B';
}

export const SolutionsView: React.FC<SolutionsViewProps> = ({
  interventions,
  context,
  onSelectContext,
  onNavigate,
}) => {
  const [viewMode, setViewMode] = useState<'bubbles' | 'treemap'>('bubbles');
  const [xAxis, setXAxis] = useState<AxisKey>('cost');
  const [yAxis, setYAxis] = useState<AxisKey>('livesSaved');
  const [selectedId, setSelectedId] = useState<string | null>(context.interventionId || null);
  const [dims, setDims] = useState({ width: 1100, height: 640 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) {
        if (e.contentRect.width > 120 && e.contentRect.height > 120) {
          setDims({ width: Math.floor(e.contentRect.width), height: Math.floor(e.contentRect.height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const selected = selectedId ? interventions.find((i) => i.id === selectedId) || null : null;

  const { xScale, yScale, pad, treemapLeaves } = useMemo(() => {
    const padding = { top: 72, right: selected ? 340 : 48, bottom: 72, left: 68 };
    const xVals = interventions.map((i) => getVal(i, xAxis));
    const yVals = interventions.map((i) => getVal(i, yAxis));

    const xs =
      xAxis === 'cost'
        ? d3.scaleLog().domain([Math.max(0.8, d3.min(xVals)! * 0.7), d3.max(xVals)! * 1.25]).range([padding.left, Math.max(padding.left + 200, dims.width - padding.right)])
        : d3.scaleLinear().domain([Math.min(0, d3.min(xVals)! * 0.9), d3.max(xVals)! * 1.15]).range([padding.left, Math.max(padding.left + 200, dims.width - padding.right)]);

    const ys = d3
      .scaleLinear()
      .domain([0, d3.max(yVals)! * 1.18])
      .range([Math.max(padding.top + 180, dims.height - padding.bottom), padding.top]);

    // Treemap leaves sized by prevented midpoint
    const root = d3
      .hierarchy<{ name: string; children?: Intervention[] } | Intervention>({
        name: 'interventions',
        children: interventions,
      })
      .sum((d) => ('preventedMidpoint' in d ? d.preventedMidpoint : 0))
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    d3.treemap<{ name: string; children?: Intervention[] } | Intervention>()
      .size([Math.max(300, dims.width - 32), Math.max(280, dims.height - 130)])
      .paddingInner(3)
      .round(true)(root);

    return {
      xScale: xs,
      yScale: ys,
      pad: padding,
      treemapLeaves: root.leaves() as d3.HierarchyRectangularNode<Intervention>[],
    };
  }, [interventions, xAxis, yAxis, dims, selected]);

  const xMeta = AXIS_OPTIONS.find((a) => a.id === xAxis)!;
  const yMeta = AXIS_OPTIONS.find((a) => a.id === yAxis)!;

  return (
    <div ref={containerRef} className="relative h-[calc(100vh-52px)] min-h-[580px] w-full overflow-hidden atlas-backdrop">
      {/* Top-left floating toolbar */}
      <div className="absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-white/15 bg-[#0C1220]/90 p-0.5 backdrop-blur-md text-xs">
          <button
            onClick={() => setViewMode('bubbles')}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-medium cursor-pointer ${
              viewMode === 'bubbles' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            <CircleDot className="h-3.5 w-3.5" /> Landscape
          </button>
          <button
            onClick={() => setViewMode('treemap')}
            className={`inline-flex items-center gap-1 rounded px-2.5 py-1.5 font-medium cursor-pointer ${
              viewMode === 'treemap' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" /> Treemap
          </button>
        </div>

        {viewMode === 'bubbles' && (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <select
              value={xAxis}
              onChange={(e) => setXAxis(e.target.value as AxisKey)}
              aria-label="Horizontal axis"
              className="rounded-md border border-white/15 bg-[#0C1220]/90 px-2.5 py-1.5 text-slate-200 backdrop-blur-md"
            >
              {AXIS_OPTIONS.map((a) => (
                <option key={a.id} value={a.id}>X: {a.label}</option>
              ))}
            </select>
            <select
              value={yAxis}
              onChange={(e) => setYAxis(e.target.value as AxisKey)}
              aria-label="Vertical axis"
              className="rounded-md border border-white/15 bg-[#0C1220]/90 px-2.5 py-1.5 text-slate-200 backdrop-blur-md"
            >
              {AXIS_OPTIONS.map((a) => (
                <option key={a.id} value={a.id}>Y: {a.label}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Evidence legend */}
      <div className="pointer-events-none hidden sm:flex items-center gap-3 absolute right-4 top-4 z-10 text-[11px] text-slate-300">
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#22C55E]" /> Strong evidence</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#38BDF8]" /> Moderate</span>
        <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B]" /> Emerging</span>
      </div>

      {/* MODE 1: INTERACTIVE BUBBLE LANDSCAPE */}
      {viewMode === 'bubbles' && (
        <svg className="h-full w-full select-none" role="img" aria-label="Interactive intervention opportunity bubble landscape">
          {/* Promising opportunity quadrant highlight when cost vs lives saved */}
          {xAxis === 'cost' && yAxis === 'livesSaved' && (
            <rect
              x={pad.left}
              y={pad.top}
              width={Math.max(40, xScale(12) - pad.left)}
              height={Math.max(40, yScale(3.5) - pad.top)}
              fill="rgba(34, 197, 94, 0.08)"
              stroke="rgba(34, 197, 94, 0.35)"
              strokeDasharray="4 4"
            />
          )}
          {xAxis === 'cost' && yAxis === 'livesSaved' && (
            <text x={pad.left + 10} y={pad.top + 18} fill="#4ADE80" fontSize={10.5} fontWeight={600}>
              High-impact, lower-cost opportunities
            </text>
          )}

          {/* Subtle horizontal & vertical gridlines */}
          {yScale.ticks(5).map((t) => (
            <g key={`yt-${t}`}>
              <line x1={pad.left} x2={Math.max(pad.left + 200, dims.width - pad.right)} y1={yScale(t)} y2={yScale(t)} stroke="rgba(148,163,184,0.12)" strokeDasharray="3 4" />
              <text x={pad.left - 10} y={yScale(t) + 4} textAnchor="end" fontSize={10} fill="#94A3B8" className="font-mono">
                {t}
              </text>
            </g>
          ))}
          {(xAxis === 'cost' ? [1, 2, 5, 10, 25, 50, 120] : xScale.ticks(5)).map((t) => (
            <g key={`xt-${t}`}>
              <line y1={pad.top} y2={Math.max(pad.top + 180, dims.height - pad.bottom)} x1={xScale(t)} x2={xScale(t)} stroke="rgba(148,163,184,0.09)" />
              <text x={xScale(t)} y={Math.max(pad.top + 180, dims.height - pad.bottom) + 18} textAnchor="middle" fontSize={10} fill="#94A3B8" className="font-mono">
                {xAxis === 'cost' ? `$${t}M` : t}
              </text>
            </g>
          ))}

          {/* Axis captions */}
          <text
            x={(pad.left + Math.max(pad.left + 200, dims.width - pad.right)) / 2}
            y={dims.height - 18}
            textAnchor="middle"
            fontSize={11}
            fill="#CBD5E1"
          >
            {xMeta.label} ({xMeta.unit}) — demo planning estimates
          </text>
          <text
            transform={`translate(22, ${(pad.top + dims.height - pad.bottom) / 2}) rotate(-90)`}
            textAnchor="middle"
            fontSize={11}
            fill="#CBD5E1"
          >
            {yMeta.label} ({yMeta.unit})
          </text>

          {/* Uncertainty interval whiskers for selected intervention */}
          {selected && yAxis === 'livesSaved' && (
            <g>
              <line
                x1={xScale(getVal(selected, xAxis))}
                x2={xScale(getVal(selected, xAxis))}
                y1={yScale(selected.preventedSeriousRange[0])}
                y2={yScale(selected.preventedSeriousRange[1])}
                stroke="#FFFFFF"
                strokeWidth={2}
                opacity={0.75}
              />
              <line
                x1={xScale(getVal(selected, xAxis)) - 6}
                x2={xScale(getVal(selected, xAxis)) + 6}
                y1={yScale(selected.preventedSeriousRange[0])}
                y2={yScale(selected.preventedSeriousRange[0])}
                stroke="#FFFFFF"
                strokeWidth={2}
              />
              <line
                x1={xScale(getVal(selected, xAxis)) - 6}
                x2={xScale(getVal(selected, xAxis)) + 6}
                y1={yScale(selected.preventedSeriousRange[1])}
                y2={yScale(selected.preventedSeriousRange[1])}
                stroke="#FFFFFF"
                strokeWidth={2}
              />
            </g>
          )}

          {/* Intervention bubbles */}
          {interventions.map((intv) => {
            const cx = xScale(getVal(intv, xAxis));
            const cy = yScale(getVal(intv, yAxis));
            const r = 10 + (intv.evidenceScore / 100) * 18;
            const col = getEvidenceColor(intv.evidenceQuality);
            const isSel = selectedId === intv.id;

            return (
              <g
                key={intv.id}
                transform={`translate(${cx}, ${cy})`}
                onClick={() => {
                  setSelectedId(intv.id);
                  onSelectContext({ interventionId: intv.id });
                }}
                style={{ cursor: 'pointer', transition: 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)' }}
              >
                <circle
                  r={r}
                  fill={col}
                  fillOpacity={isSel ? 0.85 : 0.48}
                  stroke={isSel ? '#FFFFFF' : col}
                  strokeWidth={isSel ? 2.5 : 1.5}
                />
                {(isSel || intv.neglectedOpportunity || intv.preventedMidpoint >= 7) && (
                  <text
                    y={-r - 6}
                    textAnchor="middle"
                    fontSize={10}
                    fontWeight={isSel ? 700 : 500}
                    fill={isSel ? '#FFFFFF' : '#E2E8F0'}
                    style={{ textShadow: '0 1px 5px rgba(7,11,20,0.95)' }}
                  >
                    {intv.name.split(' (')[0].slice(0, 26)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}

      {/* MODE 2: DARK TREEMAP PORTFOLIO */}
      {viewMode === 'treemap' && (
        <div className="h-full w-full px-4 pt-16 pb-8">
          <div className="relative h-full w-full overflow-hidden rounded-lg border border-white/10 bg-[#05080F]">
            {treemapLeaves.map((leaf) => {
              const item = leaf.data;
              const w = Math.max(0, leaf.x1 - leaf.x0);
              const h = Math.max(0, leaf.y1 - leaf.y0);
              const col = getEvidenceColor(item.evidenceQuality);
              const isSel = selectedId === item.id;

              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSelectedId(item.id);
                    onSelectContext({ interventionId: item.id });
                  }}
                  style={{
                    position: 'absolute',
                    left: leaf.x0,
                    top: leaf.y0,
                    width: w,
                    height: h,
                    backgroundColor: col,
                    opacity: 0.78,
                  }}
                  className={`flex flex-col justify-between overflow-hidden border border-[#070B14] p-2.5 text-left text-white hover:opacity-100 transition-opacity cursor-pointer ${
                    isSel ? 'ring-2 ring-inset ring-white z-10' : ''
                  }`}
                >
                  {w > 64 && h > 34 && (
                    <span className="font-display text-xs sm:text-sm font-semibold leading-tight line-clamp-2 drop-shadow">
                      {item.name}
                    </span>
                  )}
                  {w > 70 && h > 52 && (
                    <span className="font-mono text-[11px] tabular-nums text-white/90">
                      ${item.costMidpoint}M · {item.preventedMidpoint}/yr
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Right glass dossier drawer */}
      {selected && (
        <aside className="absolute right-0 top-0 bottom-0 z-30 w-full max-w-xs overflow-y-auto dark-scroll border-l border-white/10 bg-[#0B1120]/95 p-5 backdrop-blur-xl shadow-2xl">
          <div className="flex items-start justify-between gap-2">
            <div>
              <EvidenceLine origin={selected.dataOrigin} extra={`${selected.evidenceQuality} evidence`} />
              <h2 className="mt-1 font-display text-lg font-bold text-white leading-snug">
                {selected.name}
              </h2>
            </div>
            <button onClick={() => setSelectedId(null)} aria-label="Close intervention panel" className="text-slate-400 hover:text-white cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-2.5 text-xs leading-relaxed text-slate-300">{selected.summary}</p>

          <dl className="mt-4 grid grid-cols-2 gap-3 border-y border-white/10 py-3.5 text-xs">
            <div>
              <dt className="text-slate-400">Est. saved/yr</dt>
              <dd className="font-mono font-semibold tabular-nums text-emerald-400">
                {selected.preventedSeriousRange[0]}–{selected.preventedSeriousRange[1]}
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Cost envelope</dt>
              <dd className="font-mono font-semibold tabular-nums text-white">
                ${selected.costMillionsCad[0]}–{selected.costMillionsCad[1]}M
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Target reduction</dt>
              <dd className="font-mono font-semibold tabular-nums text-sky-300">
                {selected.effectivenessPercent[0]}–{selected.effectivenessPercent[1]}%
              </dd>
            </div>
            <div>
              <dt className="text-slate-400">Timeline</dt>
              <dd className="font-mono font-semibold tabular-nums text-slate-200">
                {selected.implementationMonths[0]}–{selected.implementationMonths[1]} mo
              </dd>
            </div>
          </dl>

          <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-300">
            <div>
              <p className="font-semibold text-white">Scientific evidence</p>
              <p className="mt-1 text-slate-400">{selected.scientificEvidence}</p>
              <div className="mt-1.5 space-y-1">
                {selected.sources.map((src, i) =>
                  src.url ? (
                    <a key={i} href={src.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sky-300 hover:underline">
                      {src.label} <ExternalLink className="h-3 w-3" />
                    </a>
                  ) : (
                    <p key={i} className="text-slate-400">{src.label}</p>
                  )
                )}
              </div>
            </div>
            <div>
              <p className="font-semibold text-white">Applicable locations</p>
              <p className="mt-0.5 text-slate-400">{selected.applicableLocations.join(' · ')}</p>
            </div>
            <div>
              <p className="font-semibold text-rose-300">Obstacles</p>
              <p className="mt-0.5 text-rose-200/85">{selected.obstacles.join(' · ')}</p>
            </div>
          </div>

          <button
            onClick={() => onNavigate('simulator')}
            className="mt-5 inline-flex w-full items-center justify-center gap-1.5 rounded bg-sky-500 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer"
          >
            Test in Simulator <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </aside>
      )}
    </div>
  );
};
