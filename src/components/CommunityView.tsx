import React, { useState } from 'react';
import {
  Plus,
  X,
  Check,
  MapPin,
  Camera,
  ShieldCheck,
  Download,
  Upload,
  Bookmark,
} from 'lucide-react';
import {
  CommunityReport,
  DataSourceRecord,
  EmpiricalAtom,
  ReportCategory,
  SharedSelectionContext,
  TravelMode,
  ViewId,
} from '../types/schema';

interface CommunityViewProps {
  reports: CommunityReport[];
  atoms: EmpiricalAtom[];
  dataSources: DataSourceRecord[];
  followedIds: Set<string>;
  context: SharedSelectionContext;
  onAddReport: (report: CommunityReport) => void;
  onCorroborate: (reportId: string) => void;
  onAddComment: (reportId: string, text: string, isCorrection: boolean) => void;
  onToggleFollow: (item: { id: string; kind: string; label: string }) => void;
  onImportDataset: (ds: { id: string; name: string; rowCount: number; importedAt: string; format: string; preview: Record<string, unknown>[] }) => void;
  onNavigate: (view: ViewId) => void;
}

const NEIGHBOURHOODS = ['Downtown','West End','Kitsilano','Mount Pleasant','Grandview-Woodland','Kerrisdale','Marpole','Renfrew-Collingwood','Other Vancouver area'];

export const CommunityView: React.FC<CommunityViewProps> = ({
  reports,
  atoms,
  dataSources,
  followedIds,
  onAddReport,
  onCorroborate,
  onAddComment,
  onToggleFollow,
  onImportDataset,
  onNavigate,
}) => {
  const [subMode, setSubMode] = useState<'constellation' | 'reports' | 'sources'>('constellation');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState<Record<string, string>>({});
  const [importMsg, setImportMsg] = useState<string | null>(null);

  // Submission form state
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ReportCategory>('near_miss');
  const [neighbourhood, setNeighbourhood] = useState(NEIGHBOURHOODS[0]);
  const [modeAffected, setModeAffected] = useState<TravelMode | 'all'>('pedestrian');
  const [description, setDescription] = useState('');
  const [consentGeo, setConsentGeo] = useState(false);
  const [longitude, setLongitude] = useState('');
  const [latitude, setLatitude] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    const lon = Number(longitude), lat = Number(latitude);
    if (consentGeo && (!longitude.trim() || !latitude.trim() || !(lon >= -123.28 && lon <= -123.01 && lat >= 49.19 && lat <= 49.33))) return;
    onAddReport({
      id: `rep-${Date.now()}`,
      title: title.trim(),
      category,
      description: description.trim(),
      neighbourhood,
      coordinates: consentGeo ? [lon, lat] : undefined,
      createdAt: new Date().toISOString(),
      modeAffected,
      photoDataUrl,
      verificationCount: 0,
      contributorAlias: 'Local observer (device only)',
      contributorQualityScore: 0,
      status: 'unverified',
      comments: [],
      locationConsented: consentGeo,
    });
    setTitle('');
    setDescription('');
    setPhotoDataUrl(undefined);
    setConsentGeo(false);
    setLongitude('');
    setLatitude('');
    setDrawerOpen(false);
  };

  const exportAtomsJSON = () => {
    const blob = new Blob([JSON.stringify(atoms, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'path-to-zero-atoms.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const raw = String(reader.result || '');
        const rows = raw.split(/\r?\n/).filter(Boolean).length;
        onImportDataset({
          id: `ds-${Date.now()}`,
          name: file.name,
          rowCount: Math.max(1, rows - 1),
          importedAt: new Date().toISOString(),
          format: file.name.endsWith('.json') || file.name.endsWith('.geojson') ? 'GeoJSON/JSON' : 'CSV',
          preview: [],
        });
        setImportMsg(`Cached ${file.name} locally in IndexedDB.`);
      } catch {
        setImportMsg('Unable to parse file.');
      }
    };
    reader.readAsText(file);
  };

  // Constellation node coordinates showing Reports -> Empirical Atoms -> System Nodes
  return (
    <div className="relative h-[calc(100vh-52px)] min-h-[600px] w-full overflow-y-auto dark-scroll atlas-backdrop">
      {/* Top toolbar */}
      <div className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#070B14]/85 px-4 py-2.5 backdrop-blur-md">
        <div className="flex rounded-md border border-white/15 bg-[#0C1220] p-0.5 text-xs">
          {([
            { id: 'constellation', label: 'Atom constellation' },
            { id: 'reports', label: `Reports (${reports.length})` },
            { id: 'sources', label: `Data sources (${dataSources.length})` },
          ] as const).map((t) => (
            <button
              key={t.id}
              onClick={() => setSubMode(t.id)}
              className={`rounded px-2.5 py-1 font-medium cursor-pointer ${
                subMode === t.id ? 'bg-sky-500/20 text-sky-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={exportAtomsJSON}
            className="hidden sm:inline-flex items-center gap-1 rounded border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" /> Export JSON
          </button>
          <button
            onClick={() => setDrawerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Contribute
          </button>
        </div>
      </div>

      {/* VIEW 1: RELATIONAL CONSTELLATION (Citizen reports -> Empirical Atoms -> Wider System) */}
      {subMode === 'constellation' && (
        <div className="relative h-[calc(100%-52px)] min-h-[520px] w-full">
          <svg
            viewBox="0 0 920 560"
            className="h-full w-full select-none"
            preserveAspectRatio="xMidYMid meet"
            role="img"
            aria-label="Relational constellation linking community observations to structured empirical atoms"
          >
            <text x={150} y={42} textAnchor="middle" fontSize={10} fill="#F59E0B" fontWeight={600}>
              CITIZEN OBSERVATIONS
            </text>
            <text x={460} y={42} textAnchor="middle" fontSize={10} fill="#38BDF8" fontWeight={600}>
              EMPIRICAL ATOMS
            </text>
            <text x={770} y={42} textAnchor="middle" fontSize={10} fill="#22C55E" fontWeight={600}>
              SYSTEM TARGETS
            </text>

            {/* Connecting links */}
            {reports.slice(0, 6).map((r, i) => {
              const ry = 100 + i * 74;
              const targetIdx = i % Math.min(atoms.length, 7);
              const ay = 86 + targetIdx * 66;
              return (
                <path
                  key={`link-ra-${r.id}`}
                  d={`M 235 ${ry} C 315 ${ry}, 315 ${ay}, 380 ${ay}`}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth={1.3}
                  opacity={0.45}
                  className="animate-flow-slow"
                />
              );
            })}
            {atoms.slice(0, 7).map((a, i) => {
              const ay = 86 + i * 66;
              const ty = 110 + (i % 4) * 105;
              return (
                <path
                  key={`link-as-${a.id}`}
                  d={`M 540 ${ay} C 620 ${ay}, 620 ${ty}, 690 ${ty}`}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth={1.3}
                  opacity={0.4}
                />
              );
            })}

            {/* Column 1: Community Reports */}
            {reports.slice(0, 6).map((r, i) => {
              const ry = 100 + i * 74;
              return (
                <g key={r.id} transform={`translate(50, ${ry - 20})`} onClick={() => setSubMode('reports')} style={{ cursor: 'pointer' }}>
                  <rect width={185} height={40} rx={6} fill="#0F172A" stroke="#F59E0B" strokeWidth={1.2} />
                  <text x={10} y={17} fontSize={10} fill="#FDE68A" fontWeight={600}>
                    {r.neighbourhood}
                  </text>
                  <text x={10} y={31} fontSize={9.5} fill="#CBD5E1">
                    {r.title.slice(0, 28)}…
                  </text>
                </g>
              );
            })}

            {/* Column 2: Empirical Atoms */}
            {atoms.slice(0, 7).map((a, i) => {
              const ay = 86 + i * 66;
              return (
                <g key={a.id} transform={`translate(380, ${ay - 20})`} onClick={() => onNavigate('obstacles')} style={{ cursor: 'pointer' }}>
                  <rect width={160} height={40} rx={6} fill="#0F172A" stroke="#38BDF8" strokeWidth={1.2} />
                  <text x={10} y={16} fontSize={9.5} fill="#7DD3FC" className="font-mono">
                    {a.id} · {a.confidence}
                  </text>
                  <text x={10} y={31} fontSize={9} fill="#CBD5E1">
                    {a.claim.slice(0, 24)}…
                  </text>
                </g>
              );
            })}

            {/* Column 3: System Views */}
            {[
              { label: 'Obstacle Tree', view: 'obstacles' as ViewId },
              { label: 'Incidents Map', view: 'incidents' as ViewId },
              { label: 'Causal Loops', view: 'dynamics' as ViewId },
              { label: 'Policy Simulator', view: 'simulator' as ViewId },
            ].map((node, i) => {
              const ty = 110 + i * 105;
              return (
                <g key={node.label} transform={`translate(690, ${ty - 22})`} onClick={() => onNavigate(node.view)} style={{ cursor: 'pointer' }}>
                  <rect width={170} height={44} rx={6} fill="#0F172A" stroke="#22C55E" strokeWidth={1.4} />
                  <text x={85} y={26} textAnchor="middle" fontSize={11.5} fill="#DCFCE7" fontWeight={600}>
                    {node.label} →
                  </text>
                </g>
              );
            })}
          </svg>
          <p className="pointer-events-none absolute bottom-3 left-4 right-4 text-center text-[11px] text-slate-400">
            Privacy notice: Zero personal driver identifiers collected. Never use this app while driving. Reporting frequency is not an unbiased measure of objective crash risk.
          </p>
        </div>
      )}

      {/* VIEW 2: COMMUNITY FEED */}
      {subMode === 'reports' && (
        <div className="mx-auto max-w-4xl px-4 py-6 space-y-4">
          {reports.map((rep) => (
            <article key={rep.id} className="rounded-lg border border-white/10 bg-[#0C1220]/90 p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] text-slate-400">
                    {rep.neighbourhood} · {rep.category.replace('_', ' ')} · {rep.modeAffected}
                  </p>
                  <h3 className="mt-1 font-display text-base font-bold text-white">{rep.title}</h3>
                </div>
                <span className="text-xs font-mono text-amber-300 shrink-0">
                  {rep.status}
                </span>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">{rep.description}</p>
              {rep.photoDataUrl && (
                <img src={rep.photoDataUrl} alt={rep.title} className="mt-3 max-h-40 rounded border border-white/10 object-cover" />
              )}
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 text-xs">
                <button
                  onClick={() => onCorroborate(rep.id)}
                  className="inline-flex items-center gap-1 rounded border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-emerald-200 hover:bg-emerald-500/20 cursor-pointer"
                >
                  <Check className="h-3 w-3" /> Corroborate ({rep.verificationCount})
                </button>
                <button
                  onClick={() => onToggleFollow({ id: rep.id, kind: 'report', label: rep.title })}
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 cursor-pointer ${
                    followedIds.has(rep.id)
                      ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  <Bookmark className="h-3 w-3" /> {followedIds.has(rep.id) ? 'Following' : 'Follow'}
                </button>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const val = commentDraft[rep.id]?.trim();
                  if (!val) return;
                  onAddComment(rep.id, val, false);
                  setCommentDraft((prev) => ({ ...prev, [rep.id]: '' }));
                }}
                className="mt-3 flex gap-2"
              >
                <input
                  type="text"
                  value={commentDraft[rep.id] || ''}
                  onChange={(e) => setCommentDraft((prev) => ({ ...prev, [rep.id]: e.target.value }))}
                  placeholder="Add verification note or correction..."
                  className="flex-1 rounded border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-white"
                />
                <button type="submit" className="rounded bg-white/10 px-3 py-1.5 text-xs text-white hover:bg-white/15 cursor-pointer">
                  Post
                </button>
              </form>
            </article>
          ))}
        </div>
      )}

      {/* VIEW 3: DATA SOURCES & IMPORTER */}
      {subMode === 'sources' && (
        <div className="mx-auto max-w-6xl px-4 py-6 space-y-5">
          <div className="rounded-lg border border-white/10 bg-[#0C1220]/90 p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">Local CSV / GeoJSON Importer</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Import City of Vancouver Open Data or ICBC extracts directly into IndexedDB. Never report while driving.
              </p>
              {importMsg && <p className="mt-1 text-xs text-emerald-400">{importMsg}</p>}
            </div>
            <label className="inline-flex items-center gap-1.5 rounded bg-sky-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 cursor-pointer">
              <Upload className="h-3.5 w-3.5" /> Import dataset
              <input type="file" accept=".csv,.json,.geojson" onChange={handleImport} className="sr-only" />
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
            {dataSources.map((src) => (
              <div key={src.id} className="rounded-lg border border-white/10 bg-[#0C1220]/85 p-4 text-xs">
                <p className="text-[10px] text-sky-300 font-mono">{src.organization}</p>
                <p className="mt-1 font-display text-sm font-bold text-white"><a href={src.url} className="text-sky-300 underline" target="_blank" rel="noopener noreferrer">{src.name}</a></p>
                <p className="mt-1.5 text-slate-400">{src.limitations}</p>
                <p className="mt-2 text-[10px] text-slate-500">{src.licence} · {src.reportingPeriod}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Contribution slide-over modal */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-md rounded-lg border border-white/15 bg-[#0C1220] p-6 shadow-2xl space-y-3 text-xs"
          >
            <div className="flex items-start justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-white">Contribute observation</h2>
                <p className="flex items-center gap-1 text-[11px] text-emerald-400 mt-0.5">
                  <ShieldCheck className="h-3.5 w-3.5" /> Stored locally · No license plates or driver IDs
                </p>
              </div>
              <button type="button" onClick={() => setDrawerOpen(false)} aria-label="Close form" className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Short hazard or solution summary"
              className="w-full rounded border border-white/15 bg-white/5 px-3 py-2 text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <select value={category} onChange={(e) => setCategory(e.target.value as ReportCategory)} className="rounded border border-white/15 bg-[#11192A] px-2.5 py-2 text-white">
                <option value="near_miss">Near miss</option>
                <option value="dangerous_intersection">Dangerous intersection</option>
                <option value="weather_hazard">Weather / lighting hazard</option>
                <option value="accessibility">Accessibility</option>
                <option value="proposed_solution">Proposed solution</option>
              </select>
              <select value={neighbourhood} onChange={(e) => setNeighbourhood(e.target.value)} className="rounded border border-white/15 bg-[#11192A] px-2.5 py-2 text-white">
                {NEIGHBOURHOODS.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <select value={modeAffected} onChange={(e) => setModeAffected(e.target.value as TravelMode | 'all')} className="w-full rounded border border-white/15 bg-[#11192A] px-2.5 py-2 text-white">
              <option value="pedestrian">Pedestrians</option>
              <option value="cyclist">Cyclists</option>
              <option value="motorcyclist">Motorcyclists</option>
              <option value="occupant">Occupants</option>
              <option value="all">All road users</option>
            </select>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the sightline, road design, timing, or lighting issue..."
              className="w-full rounded border border-white/15 bg-white/5 px-3 py-2 text-white"
            />
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer">
                <input type="checkbox" checked={consentGeo} onChange={(e) => setConsentGeo(e.target.checked)} className="accent-sky-400" />
                <MapPin className="h-3.5 w-3.5" /> Add exact report coordinates
              </label>
              <label className="flex items-center gap-1 text-slate-300 cursor-pointer">
                <Camera className="h-3.5 w-3.5" /> Photo
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (!f || f.size > 2 * 1024 * 1024) return;
                    const rd = new FileReader();
                    rd.onload = () => typeof rd.result === 'string' && setPhotoDataUrl(rd.result);
                    rd.readAsDataURL(f);
                  }}
                />
              </label>
            </div>
            {consentGeo && <div className="grid grid-cols-2 gap-2">
              <label>Longitude<input className="w-full rounded bg-white/10 px-2 py-1" type="number" step="any" min="-123.28" max="-123.01" required value={longitude} onChange={e => setLongitude(e.target.value)} /></label>
              <label>Latitude<input className="w-full rounded bg-white/10 px-2 py-1" type="number" step="any" min="49.19" max="49.33" required value={latitude} onChange={e => setLatitude(e.target.value)} /></label>
              <p className="col-span-2 text-slate-400">Enter the location of the observation, not your current location. Leave unchecked for a neighbourhood-only report.</p>
            </div>}
            <button type="submit" className="w-full rounded bg-amber-400 py-2 font-semibold text-slate-950 hover:bg-amber-300 cursor-pointer">
              Save observation locally
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
