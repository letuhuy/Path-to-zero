import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import {
  Search,
  RotateCcw,
  GitBranch,
  LayoutGrid,
  X,
  ArrowRight,
  Network,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  EmpiricalAtom,
  Intervention,
  ObstacleTreeNode,
  SharedSelectionContext,
  TreeEncoding,
  ViewId,
} from '../types/schema';
import {
  OBSTACLE_TREE_ROOT,
  TREE_CROSS_LINKS,
  TREE_ENCODINGS,
} from '../data/obstacleTreeData';
import { EvidenceLine } from './EvidenceBadge';

interface TreeOfObstaclesViewProps {
  atoms: EmpiricalAtom[];
  interventions: Intervention[];
  context: SharedSelectionContext;
  onSelectContext: (partial: Partial<SharedSelectionContext>) => void;
  onNavigate: (view: ViewId) => void;
}

function getEncodingColor(
  node: ObstacleTreeNode,
  encoding: TreeEncoding
): string {
  if (node.status === 'resolved') return '#22C55E';
  const raw = node[encoding];
  if (raw === null || raw === undefined || node.status === 'insufficient_evidence') {
    return '#64748B';
  }
  const meta = TREE_ENCODINGS.find((m) => m.id === encoding)!;
  const t = Math.max(0, Math.min(1, raw / 100));
  const risk = meta.higherIsBad ? t : 1 - t;
  const scale = d3
    .scaleLinear<string>()
    .domain([0, 0.35, 0.68, 1])
    .range(['#22C55E', '#38BDF8', '#F59E0B', '#F43F5E'])
    .clamp(true);
  return scale(risk);
}

function getNodeRadius(node: ObstacleTreeNode, encoding: TreeEncoding): number {
  if (node.kind === 'root') return 58;
  const val = node[encoding];
  if (val === null || val === undefined) {
    return node.kind === 'branch' ? 12 : node.kind === 'category' ? 8 : 6.5;
  }
  if (node.kind === 'branch') return 11 + (val / 100) * 9;
  if (node.kind === 'category') return 7 + (val / 100) * 6.5;
  return 5.5 + (val / 100) * 5;
}

export const TreeOfObstaclesView: React.FC<TreeOfObstaclesViewProps> = ({
  atoms,
  interventions,
  context,
  onSelectContext,
  onNavigate,
}) => {
  const [encoding, setEncoding] = useState<TreeEncoding>('fatalities');
  const [mode, setMode] = useState<'tree' | 'treemap'>('tree');
  const [showCrossLinks, setShowCrossLinks] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    context.obstacleId || null
  );
  const [hoveredNode, setHoveredNode] = useState<{
    node: ObstacleTreeNode;
    x: number;
    y: number;
  } | null>(null);
  const [dimensions, setDimensions] = useState({ width: 1200, height: 740 });

  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gZoomRef = useRef<SVGGElement>(null);
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 100 && height > 100) {
          setDimensions({ width: Math.floor(width), height: Math.floor(height) });
        }
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Build radial organic D3 tree geometry
  const { treeNodes, treeLinks, nodeById, treemapLeaves } = useMemo(() => {
    const rootHierarchy = d3.hierarchy<ObstacleTreeNode>(OBSTACLE_TREE_ROOT);
    const radius = Math.min(dimensions.width, dimensions.height) * 0.42;

    const cluster = d3
      .tree<ObstacleTreeNode>()
      .size([2 * Math.PI, Math.max(250, radius)])
      .separation((a, b) => (a.parent === b.parent ? 1.15 : 1.7) / Math.max(1, a.depth * 0.7));

    cluster(rootHierarchy);

    const nodes = rootHierarchy.descendants() as d3.HierarchyPointNode<ObstacleTreeNode>[];
    const links = rootHierarchy.links() as d3.HierarchyPointLink<ObstacleTreeNode>[];

    const lookup = new Map<string, d3.HierarchyPointNode<ObstacleTreeNode>>();
    nodes.forEach((n) => lookup.set(n.data.id, n));

    // Also compute Finviz rectangular treemap of all leaves for seamless mode switch
    const tmRoot = d3
      .hierarchy<ObstacleTreeNode>(OBSTACLE_TREE_ROOT)
      .sum((d) => {
        if (d.children && d.children.length > 0) return 0;
        const val = d[encoding];
        return val === null || val === undefined ? 32 : Math.max(14, val);
      })
      .sort((a, b) => (b.value || 0) - (a.value || 0));

    d3.treemap<ObstacleTreeNode>()
      .size([Math.max(300, dimensions.width - 32), Math.max(300, dimensions.height - 132)])
      .paddingOuter(4)
      .paddingInner(3)
      .paddingTop(20)
      .round(true)(tmRoot);

    return {
      treeNodes: nodes,
      treeLinks: links,
      nodeById: lookup,
      treemapLeaves: tmRoot.leaves() as d3.HierarchyRectangularNode<ObstacleTreeNode>[],
    };
  }, [dimensions, encoding]);

  // Set up pan/pinch/wheel D3 zoom
  useEffect(() => {
    if (mode !== 'tree' || !svgRef.current || !gZoomRef.current) return;
    const svg = d3.select(svgRef.current);
    const g = d3.select(gZoomRef.current);

    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.45, 3.5])
      .on('zoom', (event) => {
        g.attr('transform', event.transform.toString());
      });

    svg.call(zoom);
    // Initial centering transform
    svg.call(
      zoom.transform,
      d3.zoomIdentity.translate(dimensions.width / 2, dimensions.height / 2 - 10).scale(0.95)
    );
    zoomBehaviorRef.current = zoom;

    return () => {
      svg.on('.zoom', null);
    };
  }, [mode, dimensions.width, dimensions.height]);

  const zoomToNode = (node: d3.HierarchyPointNode<ObstacleTreeNode>) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    const svg = d3.select(svgRef.current);
    if (node.depth === 0) {
      resetZoom();
      return;
    }
    const angle = node.x - Math.PI / 2;
    const nx = node.y * Math.cos(angle);
    const ny = node.y * Math.sin(angle);
    const targetScale = node.depth === 1 ? 1.45 : node.depth === 2 ? 1.85 : 2.1;

    svg
      .transition()
      .duration(650)
      .ease(d3.easeCubicOut)
      .call(
        zoomBehaviorRef.current.transform,
        d3.zoomIdentity
          .translate(dimensions.width / 2 - nx * targetScale, dimensions.height / 2 - ny * targetScale)
          .scale(targetScale)
      );
  };

  const resetZoom = () => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current)
      .transition()
      .duration(550)
      .ease(d3.easeCubicOut)
      .call(
        zoomBehaviorRef.current.transform,
        d3.zoomIdentity.translate(dimensions.width / 2, dimensions.height / 2 - 10).scale(0.95)
      );
  };

  const handleStepZoom = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current).transition().duration(250).call(zoomBehaviorRef.current.scaleBy, factor);
  };

  const handleSelectNode = (data: ObstacleTreeNode, pointNode?: d3.HierarchyPointNode<ObstacleTreeNode>) => {
    if (data.kind === 'root') {
      setSelectedNodeId(null);
      resetZoom();
      return;
    }
    setSelectedNodeId(data.id);
    onSelectContext({
      obstacleId: data.id,
      locationId: data.locationId || context.locationId,
      controllerId: data.controllerId || context.controllerId,
      interventionId: data.interventionIds?.[0] || context.interventionId,
      projectId: data.projectId || context.projectId,
      atomId: data.atomIds?.[0] || context.atomId,
    });
    if (pointNode) zoomToNode(pointNode);
  };

  const selectedNode = selectedNodeId ? nodeById.get(selectedNodeId)?.data || null : null;
  const searchLower = searchQuery.trim().toLowerCase();

  const radialLinkGen = useMemo(
    () =>
      d3
        .linkRadial<unknown, d3.HierarchyPointNode<ObstacleTreeNode>>()
        .angle((d) => d.x)
        .radius((d) => d.y),
    []
  );

  const encodingMeta = TREE_ENCODINGS.find((e) => e.id === encoding)!;
  const linkedInterventions = selectedNode?.interventionIds
    ? interventions.filter((i) => selectedNode.interventionIds!.includes(i.id))
    : [];
  const linkedAtoms = selectedNode?.atomIds
    ? atoms.filter((a) => selectedNode.atomIds!.includes(a.id))
    : [];

  return (
    <div
      ref={containerRef}
      className="relative w-full h-[calc(100vh-52px)] min-h-[580px] overflow-hidden atlas-backdrop"
    >
      {/* Subtle floating top-left toolbar */}
      <div className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2">
        <div className="flex rounded-md border border-white/10 bg-[#0C1220]/85 p-0.5 backdrop-blur-md">
          <button
            onClick={() => setMode('tree')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'tree' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
            Tree
          </button>
          <button
            onClick={() => setMode('treemap')}
            className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
              mode === 'treemap' ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-white'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
            Treemap
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Find obstacle or intersection..."
            aria-label="Search obstacles"
            className="w-44 sm:w-56 rounded-md border border-white/10 bg-[#0C1220]/85 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 backdrop-blur-md focus:border-sky-400/60"
          />
        </div>

        {mode === 'tree' && (
          <button
            onClick={() => setShowCrossLinks((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium backdrop-blur-md transition-colors cursor-pointer ${
              showCrossLinks
                ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                : 'border-white/10 bg-[#0C1220]/85 text-slate-400 hover:text-white'
            }`}
          >
            <Network className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Cross-links</span>
          </button>
        )}
      </div>

      {/* Subtle top-right zoom controls */}
      {mode === 'tree' && (
        <div className="absolute right-3 top-3 z-20 flex items-center gap-1 rounded-md border border-white/10 bg-[#0C1220]/85 p-0.5 backdrop-blur-md">
          <button
            onClick={() => handleStepZoom(1.25)}
            aria-label="Zoom in"
            className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => handleStepZoom(0.8)}
            aria-label="Zoom out"
            className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={resetZoom}
            aria-label="Reset tree view"
            className="rounded p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Quiet verified baseline anchor in top-right below zoom on wide screens */}
      <div className="pointer-events-none hidden xl:flex flex-col items-end absolute right-4 top-14 z-10 font-mono text-[11px] tabular-nums text-slate-400">
        <span>Calgary archive (35ra-9556): <strong className="text-sky-300">66,818</strong> records</span>
        <span>2026 YTD incidents: <strong className="text-amber-300">7,978</strong></span>
        <span>City of Calgary Open Data (unofficial)</span>
      </div>

      {/* MODE 1: ORGANIC RADIAL BRANCHING TREE */}
      {mode === 'tree' && (
        <svg
          ref={svgRef}
          className="h-full w-full cursor-grab active:cursor-grabbing select-none"
          role="img"
          aria-label="Interactive Tree of Obstacles preventing Calgary from achieving Vision Zero"
          onClick={(e) => {
            if (e.target === svgRef.current) setSelectedNodeId(null);
          }}
        >
          <defs>
            <filter id="glow-soft" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            <radialGradient id="core-halo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#38BDF8" stopOpacity="0.28" />
              <stop offset="55%" stopColor="#1E3A8A" stopOpacity="0.14" />
              <stop offset="100%" stopColor="#070B14" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g ref={gZoomRef}>
            {/* Ambient core aura */}
            <circle cx={0} cy={0} r={195} fill="url(#core-halo)" pointerEvents="none" />

            {/* Subtle concentric depth rings */}
            <circle cx={0} cy={0} r={Math.min(dimensions.width, dimensions.height) * 0.145} fill="none" stroke="rgba(148,163,184,0.08)" strokeDasharray="3 5" />
            <circle cx={0} cy={0} r={Math.min(dimensions.width, dimensions.height) * 0.285} fill="none" stroke="rgba(148,163,184,0.07)" strokeDasharray="3 5" />

            {/* Cross-category optional relationship arcs */}
            {showCrossLinks &&
              TREE_CROSS_LINKS.map((link, i) => {
                const s = nodeById.get(link.source);
                const t = nodeById.get(link.target);
                if (!s || !t) return null;
                const sa = s.x - Math.PI / 2;
                const ta = t.x - Math.PI / 2;
                const sx = s.y * Math.cos(sa);
                const sy = s.y * Math.sin(sa);
                const tx = t.y * Math.cos(ta);
                const ty = t.y * Math.sin(ta);
                const cx = (sx + tx) * 0.22;
                const cy = (sy + ty) * 0.22;
                const highlight =
                  selectedNodeId && (selectedNodeId === link.source || selectedNodeId === link.target);

                return (
                  <path
                    key={i}
                    d={`M ${sx} ${sy} Q ${cx} ${cy} ${tx} ${ty}`}
                    fill="none"
                    stroke={highlight ? '#38BDF8' : 'rgba(56, 189, 248, 0.2)'}
                    strokeWidth={highlight ? 2 : 1.1}
                    strokeDasharray={link.uncertain ? '4 4' : '2 3'}
                    opacity={selectedNodeId && !highlight ? 0.15 : 0.9}
                    pointerEvents="none"
                  />
                );
              })}

            {/* Organic radial tree branches */}
            {treeLinks.map((link, i) => {
              const target = link.target.data;
              const col = getEncodingColor(target, encoding);
              const val = target[encoding];
              const strokeW = val === null ? 1.8 : 1.8 + (val / 100) * 5.2;
              const isMatch =
                !searchLower ||
                target.name.toLowerCase().includes(searchLower) ||
                target.description.toLowerCase().includes(searchLower);
              const isSelectedBranch =
                selectedNodeId === target.id ||
                selectedNodeId === link.source.data.id ||
                link.target.ancestors().some((a) => a.data.id === selectedNodeId);

              const d = radialLinkGen(link as never) || '';

              return (
                <path
                  key={i}
                  d={d}
                  fill="none"
                  stroke={col}
                  strokeWidth={target.kind === 'branch' ? strokeW : strokeW * 0.72}
                  strokeLinecap="round"
                  strokeDasharray={target.uncertainLink ? '6 5' : undefined}
                  opacity={
                    searchLower
                      ? isMatch
                        ? 0.95
                        : 0.1
                      : selectedNodeId
                      ? isSelectedBranch
                        ? 0.95
                        : 0.22
                      : 0.72
                  }
                  style={{ transition: 'opacity 250ms ease, stroke 250ms ease' }}
                />
              );
            })}

            {/* Tree nodes */}
            {treeNodes.map((pNode) => {
              const d = pNode.data;
              const isRoot = d.kind === 'root';
              const angle = pNode.x - Math.PI / 2;
              const x = isRoot ? 0 : pNode.y * Math.cos(angle);
              const y = isRoot ? 0 : pNode.y * Math.sin(angle);
              const r = getNodeRadius(d, encoding);
              const col = isRoot ? '#0EA5E9' : getEncodingColor(d, encoding);
              const isSelected = selectedNodeId === d.id;
              const isMatch =
                !searchLower ||
                d.name.toLowerCase().includes(searchLower) ||
                d.description.toLowerCase().includes(searchLower);

              // Label alignment radiating outward cleanly
              const flipLabel = pNode.x >= Math.PI;
              const labelRotate = isRoot ? 0 : (pNode.x * 180) / Math.PI - 90 + (flipLabel ? 180 : 0);
              const labelOffset = r + 8;

              return (
                <g
                  key={d.id}
                  transform={`translate(${x}, ${y})`}
                  opacity={searchLower && !isRoot && !isMatch ? 0.18 : 1}
                  style={{ cursor: 'pointer', transition: 'opacity 220ms ease' }}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleSelectNode(d, pNode);
                  }}
                  onMouseEnter={(e) => {
                    if (isRoot) return;
                    const rect = containerRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    setHoveredNode({
                      node: d,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }}
                  onMouseLeave={() => setHoveredNode(null)}
                >
                  {/* Subtle pulsing ring strictly for newly updated nodes */}
                  {d.status === 'newly_updated' && (
                    <circle
                      r={r + 6}
                      fill="none"
                      stroke={col}
                      strokeWidth={1.6}
                      className="node-pulse-ring"
                    />
                  )}

                  {isRoot ? (
                    <>
                      <circle
                        r={62}
                        fill="#0C1220"
                        stroke="rgba(56, 189, 248, 0.7)"
                        strokeWidth={1.8}
                        filter="url(#glow-soft)"
                      />
                      <circle
                        r={52}
                        fill="none"
                        stroke="rgba(148, 163, 184, 0.25)"
                        strokeWidth={1}
                        strokeDasharray="2 3"
                      />
                      <text
                        textAnchor="middle"
                        y={-4}
                        fill="#F8FAFC"
                        fontSize={12.5}
                        fontWeight={700}
                        letterSpacing="0.06em"
                        className="font-display"
                      >
                        PATH TO ZERO
                      </text>
                      <text textAnchor="middle" y={12} fill="#94A3B8" fontSize={7.8}>
                        What stands between
                      </text>
                      <text textAnchor="middle" y={22} fill="#94A3B8" fontSize={7.8}>
                        Calgary & zero deaths?
                      </text>
                    </>
                  ) : (
                    <>
                      <circle
                        r={r}
                        fill={isSelected ? col : '#0C1220'}
                        stroke={col}
                        strokeWidth={isSelected ? 3 : 2}
                        filter={isSelected || d.kind === 'branch' ? 'url(#glow-soft)' : undefined}
                      />
                      {d.kind === 'branch' && !isSelected && (
                        <circle r={r * 0.42} fill={col} opacity={0.85} />
                      )}
                      <text
                        transform={`rotate(${labelRotate}) translate(${flipLabel ? -labelOffset : labelOffset}, 4)`}
                        textAnchor={flipLabel ? 'end' : 'start'}
                        fontSize={d.kind === 'branch' ? 12 : d.kind === 'category' ? 10.5 : 10}
                        fontWeight={d.kind === 'branch' ? 700 : 500}
                        fill={isSelected ? '#FFFFFF' : d.kind === 'branch' ? '#F1F5F9' : '#CBD5E1'}
                        style={{ textShadow: '0 1px 4px rgba(7,11,20,0.95)' }}
                      >
                        {d.shortName || d.name}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        </svg>
      )}

      {/* MODE 2: DARK FINVIZ RECTANGULAR TREEMAP */}
      {mode === 'treemap' && (
        <div className="relative h-full w-full px-4 pt-14 pb-20">
          <div
            className="relative h-full w-full overflow-hidden rounded-lg border border-white/10 bg-[#05080F]"
            onMouseLeave={() => setHoveredNode(null)}
          >
            {treemapLeaves.map((leaf) => {
              const d = leaf.data;
              const w = Math.max(0, leaf.x1 - leaf.x0);
              const h = Math.max(0, leaf.y1 - leaf.y0);
              const col = getEncodingColor(d, encoding);
              const isSelected = selectedNodeId === d.id;
              const val = d[encoding];
              const isMatch =
                !searchLower ||
                d.name.toLowerCase().includes(searchLower) ||
                d.description.toLowerCase().includes(searchLower);

              return (
                <button
                  key={d.id}
                  onClick={() => handleSelectNode(d)}
                  onMouseMove={(e) => {
                    const rect = containerRef.current?.getBoundingClientRect();
                    if (!rect) return;
                    setHoveredNode({
                      node: d,
                      x: e.clientX - rect.left,
                      y: e.clientY - rect.top,
                    });
                  }}
                  style={{
                    position: 'absolute',
                    left: leaf.x0,
                    top: leaf.y0,
                    width: w,
                    height: h,
                    backgroundColor: col,
                    opacity: searchLower && !isMatch ? 0.16 : 0.88,
                  }}
                  className={`flex flex-col justify-between overflow-hidden border border-[#070B14] p-2.5 text-left text-white transition-all hover:opacity-100 hover:brightness-110 cursor-pointer ${
                    isSelected ? 'ring-2 ring-inset ring-white z-10' : ''
                  }`}
                >
                  {w > 64 && h > 34 && (
                    <div>
                      <p className="font-display text-xs sm:text-sm font-semibold leading-tight line-clamp-2 drop-shadow">
                        {w > 130 ? d.name : d.shortName || d.name}
                      </p>
                      {w > 135 && h > 72 && (
                        <p className="mt-0.5 text-[10px] leading-snug text-white/80 line-clamp-2">
                          {leaf.parent?.data.name}
                        </p>
                      )}
                    </div>
                  )}
                  {w > 54 && h > 48 && (
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-white/95">
                      {val === null ? 'n/a' : `${val}${encodingMeta.unit === '%' ? '%' : ''}`}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Floating hover readout */}
      {hoveredNode && (
        <div
          className="pointer-events-none absolute z-30 w-64 rounded-lg border border-white/15 bg-[#0C1220]/95 p-3 text-xs text-slate-100 shadow-2xl backdrop-blur-md"
          style={{
            left: Math.min(Math.max(hoveredNode.x + 14, 12), Math.max(dimensions.width - 275, 12)),
            top: Math.min(Math.max(hoveredNode.y + 14, 60), Math.max(dimensions.height - 150, 60)),
          }}
        >
          <p className="font-display text-sm font-semibold text-white leading-snug">
            {hoveredNode.node.name}
          </p>
          <p className="mt-1 text-[11px] text-slate-400 line-clamp-2">
            {hoveredNode.node.description}
          </p>
          <div className="mt-2 flex items-center justify-between font-mono text-[11px] tabular-nums border-t border-white/10 pt-1.5">
            <span className="text-slate-400">{encodingMeta.shortLabel}</span>
            <span className="text-white font-semibold">
              {hoveredNode.node[encoding] === null
                ? 'Unquantified (neutral)'
                : `${hoveredNode.node[encoding]}${encodingMeta.unit === '%' ? '%' : '/100'}`}
            </span>
          </div>
        </div>
      )}

      {/* Floating bottom-center minimal encoding switcher */}
      <div className="pointer-events-auto absolute bottom-3 left-1/2 z-20 -translate-x-1/2 flex max-w-[calc(100vw-24px)] items-center gap-1 overflow-x-auto no-scrollbar rounded-lg border border-white/10 bg-[#0C1220]/90 p-1 backdrop-blur-md shadow-xl">
        {TREE_ENCODINGS.map((enc) => {
          const active = encoding === enc.id;
          return (
            <button
              key={enc.id}
              onClick={() => setEncoding(enc.id)}
              className={`rounded px-2.5 sm:px-3 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                active ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              {enc.shortLabel}
            </button>
          );
        })}
      </div>

      {/* Slim legend bottom-left on desktop */}
      <div className="pointer-events-none hidden lg:flex items-center gap-3 absolute left-4 bottom-4 z-10 text-[10px] text-slate-400">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#22C55E]" /> Resolved / low
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#F59E0B]" /> Moderate
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#F43F5E]" /> High obstacle
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#64748B]" /> Unquantified
        </span>
      </div>

      {/* Slide-over Evidence & Cross-View Inspector */}
      {selectedNode && (
        <aside className="absolute right-0 top-0 bottom-0 z-30 w-full max-w-sm overflow-y-auto dark-scroll border-l border-white/10 bg-[#0B1120]/95 p-5 backdrop-blur-xl shadow-2xl">
          <div className="flex items-start justify-between gap-3">
            <div>
              <EvidenceLine
                origin={selectedNode.dataOrigin}
                extra={selectedNode.status ? selectedNode.status.replace('_', ' ') : selectedNode.kind}
              />
              <h2 className="mt-1.5 font-display text-xl font-bold text-white leading-snug">
                {selectedNode.name}
              </h2>
            </div>
            <button
              onClick={() => setSelectedNodeId(null)}
              aria-label="Close inspector"
              className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            {selectedNode.description}
          </p>

          {/* 6 encoding metrics grid */}
          <dl className="mt-5 grid grid-cols-2 gap-3 border-y border-white/10 py-4 text-xs">
            {TREE_ENCODINGS.map((enc) => {
              const val = selectedNode[enc.id];
              return (
                <div key={enc.id}>
                  <dt className="text-[10px] text-slate-400">{enc.shortLabel}</dt>
                  <dd className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-white">
                    {val === null ? (
                      <span className="text-slate-500 text-xs font-normal">Insufficient data</span>
                    ) : (
                      `${val}${enc.unit === '%' ? '%' : '/100'}`
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>

          {selectedNode.locations && selectedNode.locations.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold text-slate-200">Locations</p>
              <p className="mt-1 text-xs text-slate-400">{selectedNode.locations.join(' · ')}</p>
            </div>
          )}

          {selectedNode.responsibleInstitutions && selectedNode.responsibleInstitutions.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold text-slate-200">Responsible institutions</p>
              <p className="mt-1 text-xs text-slate-400">
                {selectedNode.responsibleInstitutions.join(' · ')}
              </p>
            </div>
          )}

          {linkedInterventions.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold text-slate-200">Related interventions</p>
              <ul className="mt-1 space-y-1">
                {linkedInterventions.map((intv) => (
                  <li key={intv.id}>
                    <button
                      onClick={() => {
                        onSelectContext({ interventionId: intv.id });
                        onNavigate('solutions');
                      }}
                      className="text-left text-xs text-sky-300 hover:text-sky-200 hover:underline cursor-pointer"
                    >
                      {intv.name} →
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {linkedAtoms.length > 0 && (
            <div className="mt-4">
              <p className="text-[11px] font-semibold text-slate-200">Empirical atoms</p>
              <ul className="mt-1.5 space-y-2">
                {linkedAtoms.map((atom) => (
                  <li key={atom.id} className="rounded bg-white/5 p-2.5 text-[11px] text-slate-300">
                    <span className="font-mono text-sky-300">{atom.id}</span> — {atom.claim}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {selectedNode.sourceLabel && (
            <p className="mt-4 text-[11px] text-slate-500">{selectedNode.sourceLabel}</p>
          )}

          {/* Cross-view contextual jump buttons */}
          <div className="mt-6 border-t border-white/10 pt-4">
            <p className="text-[10px] font-medium text-slate-400 mb-2">
              Open this selection across views
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onNavigate('incidents')}
                className="inline-flex items-center justify-between rounded border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                Incidents <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>
              <button
                onClick={() => onNavigate('dynamics')}
                className="inline-flex items-center justify-between rounded border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                Dynamics <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>
              <button
                onClick={() => onNavigate('institutions')}
                className="inline-flex items-center justify-between rounded border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                Institutions <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>
              <button
                onClick={() => onNavigate('solutions')}
                className="inline-flex items-center justify-between rounded border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                Solutions <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>
              <button
                onClick={() => onNavigate('progress')}
                className="inline-flex items-center justify-between rounded border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                Progress <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>
              <button
                onClick={() => onNavigate('community')}
                className="inline-flex items-center justify-between rounded border border-white/10 bg-white/5 px-2.5 py-2 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                Community <ArrowRight className="h-3 w-3 text-slate-400" />
              </button>
            </div>
          </div>
        </aside>
      )}
    </div>
  );
};
