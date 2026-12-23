import React, { useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Sparkles, X, CheckCircle2, AlertCircle } from 'lucide-react';
import { AccountabilityProject, EmpiricalAtom, SharedSelectionContext } from '../types/schema';

interface ProgressViewProps {
  projects: AccountabilityProject[];
  context: SharedSelectionContext;
  onSelectContext: (partial: Partial<SharedSelectionContext>) => void;
  onAddAtom: (atom: EmpiricalAtom) => void;
}

const FLOW_STAGES = [
  'Identified',
  'Proposed',
  'Approved',
  'Funded',
  'Implemented',
  'Evaluated',
] as const;

function mapProjectStageIndex(proj: AccountabilityProject): number {
  if (proj.status === 'completed') return 4;
  if (proj.status === 'in_progress') return 3;
  if (proj.status === 'delayed') return 2;
  if (proj.status === 'stalled') return 1;
  return 0; // unfunded
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  projects,
  context,
  onSelectContext,
  onAddAtom,
}) => {
  const [selectedProjId, setSelectedProjId] = useState<string>(context.projectId || projects[0].id);
  const [showExtractor, setShowExtractor] = useState(false);

  // Optional AI extraction state (preserved from original backend)
  const [sourceTitle, setSourceTitle] = useState('');
  const [sourceUrl, setSourceUrl] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<{ claim: string; responsibleAuthority: string; evidenceType: EmpiricalAtom['evidenceType']; confidence: EmpiricalAtom['confidence']; verificationNotes: string }[]>([]);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const selected = projects.find((p) => p.id === selectedProjId) || projects[0];

  const timelineData = [{year:'2021–2025', observed:37525, pedestrians:null, projection:null}];

  const handleExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtractError(null);
    setCandidates([]);
    setSavedNotice(null);
    if (sourceText.trim().length < 20) {
      setExtractError('Provide at least 20 characters from council minutes or a report.');
      return;
    }
    if (import.meta.env.VITE_OSIN_STATIC_ONLY === 'true') {
      setExtractError('AI extraction requires an optional server. It is not available on the free static GitHub Pages deployment.');
      return;
    }
    setExtracting(true);
    try {
      const res = await fetch('/api/extract-atom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceTitle, sourceUrl, sourceText }),
      });
      const data = await res.json();
      if (!res.ok) setExtractError(data.error || 'AI extraction is unavailable.');
      else setCandidates(Array.isArray(data.extractedAtoms) ? data.extractedAtoms : []);
    } catch {
      setExtractError('Could not reach the optional AI endpoint.');
    } finally {
      setExtracting(false);
    }
  };

  return (
    <div className="relative h-[calc(100vh-52px)] min-h-[600px] w-full overflow-y-auto dark-scroll atlas-backdrop px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-[1440px] space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="font-mono text-[11px] text-slate-400">
              ICBC Vancouver · 2021–2025 aggregate casualty crashes · Annual trend unavailable
            </p>
            <h1 className="mt-0.5 font-display text-2xl sm:text-3xl font-bold text-white">
              Vancouver progress & commitments
            </h1>
          </div>
          <button
            disabled={import.meta.env.VITE_OSIN_STATIC_ONLY === 'true'}
            onClick={() => setShowExtractor(true)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-white/10 cursor-pointer"
          >
            <Sparkles className="h-3.5 w-3.5" /> {import.meta.env.VITE_OSIN_STATIC_ONLY === 'true' ? 'Council minutes extraction unavailable on static hosting' : 'Extract council minutes'}
          </button>
        </div>

        {/* Dramatic historical timeline */}
        <div className="rounded-lg border border-white/10 bg-[#0C1220]/85 p-4">
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={timelineData} margin={{ top: 8, right: 14, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C1220',
                    borderColor: 'rgba(148,163,184,0.2)',
                    fontSize: 12,
                    borderRadius: 6,
                    color: '#F1F5F9',
                  }}
                />
                <Bar dataKey="observed" name="Reported casualty crashes" fill="#F43F5E" radius={[3, 3, 0, 0]} />
                <Bar dataKey="pedestrians" name="Pedestrians" fill="#38BDF8" radius={[3, 3, 0, 0]} />
                <Line type="monotone" dataKey="projection" name="Illustrative projection*" stroke="#22C55E" strokeWidth={2.5} strokeDasharray="5 4" dot={{ r: 3, fill: '#22C55E' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Interactive 6-Stage Project Pipeline Flow */}
        <div className="rounded-lg border border-white/10 bg-[#0C1220]/85 p-4 overflow-x-auto">
          <p className="text-xs font-semibold text-slate-200 mb-3">
            Initiative progression pipeline (click any project to inspect delays & dependencies)
          </p>

          <div className="grid min-w-[780px] grid-cols-6 gap-2">
            {FLOW_STAGES.map((stage, idx) => {
              const stageProjects = projects.filter((p) => mapProjectStageIndex(p) === idx);
              return (
                <div key={stage} className="rounded-md border border-white/10 bg-white/[0.02] p-2.5">
                  <p className="font-mono text-[10px] uppercase tracking-wider text-slate-400 mb-2">
                    {idx + 1}. {stage}
                  </p>
                  <div className="space-y-2">
                    {stageProjects.length === 0 ? (
                      <p className="text-[11px] text-slate-600 italic">—</p>
                    ) : (
                      stageProjects.map((proj) => {
                        const active = proj.id === selected.id;
                        const col =
                          proj.status === 'completed'
                            ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-100'
                            : proj.status === 'stalled' || proj.status === 'unfunded'
                            ? 'border-rose-500/50 bg-rose-500/15 text-rose-100'
                            : proj.status === 'delayed'
                            ? 'border-amber-400/50 bg-amber-500/15 text-amber-100'
                            : 'border-sky-400/40 bg-sky-500/15 text-sky-100';

                        return (
                          <button
                            key={proj.id}
                            onClick={() => {
                              setSelectedProjId(proj.id);
                              onSelectContext({ projectId: proj.id });
                            }}
                            className={`w-full rounded border p-2 text-left text-[11px] leading-snug cursor-pointer transition-all ${col} ${
                              active ? 'ring-2 ring-white' : 'opacity-85 hover:opacity-100'
                            }`}
                          >
                            <p className="font-semibold line-clamp-2">{proj.title}</p>
                            <p className="mt-1 font-mono text-[10px] opacity-80">{proj.fundingLabel}</p>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Selected Project Compact Readout */}
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 rounded-lg border border-white/10 bg-[#0C1220]/85 p-5 text-xs">
          <div>
            <p className="text-slate-400">{selected.responsibleInstitution} · {selected.deadline}</p>
            <h2 className="mt-1 font-display text-lg font-bold text-white">{selected.title}</h2>
            <p className="mt-1.5 text-slate-300 leading-relaxed">{selected.announcedCommitment}</p>
            <ul className="mt-2 space-y-1">{selected.supportingDocs.map(doc => <li key={doc.title}>{doc.url ? <a className="text-sky-300 underline" href={doc.url} target="_blank" rel="noopener noreferrer">{doc.title}</a> : doc.title}</li>)}</ul>
          </div>
          <div className="space-y-2">
            <div>
              <p className="font-semibold text-rose-300">Unresolved obstacles</p>
              <p className="mt-0.5 text-rose-200/85">{selected.unresolvedObstacles.join(' · ')}</p>
            </div>
            <div>
              <p className="font-semibold text-emerald-300">Measured outcomes</p>
              <p className="mt-0.5 text-slate-300">{selected.measuredOutcomes}</p>
            </div>
          </div>
          <div>
            <p className="font-semibold text-sky-300">Next required action</p>
            <p className="mt-1 text-slate-200">{selected.nextRequiredAction}</p>
            <div className="mt-3 space-y-1 text-[11px] text-slate-400">
              {selected.timeline.map((t, i) => (
                <p key={i}>
                  <span className="font-mono text-slate-300">{t.date}</span> — {t.event}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Optional AI Council Minutes Extractor Modal */}
      {showExtractor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xl rounded-lg border border-white/15 bg-[#0C1220] p-6 shadow-2xl max-h-[90vh] overflow-y-auto dark-scroll">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Extract obstacles from council minutes
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {import.meta.env.VITE_OSIN_STATIC_ONLY === 'true' ? 'Optional AI server not available on static hosting.' : 'Optional server-side assistant · Requires human verification before saving locally'}
                </p>
              </div>
              <button onClick={() => setShowExtractor(false)} aria-label="Close modal" className="text-slate-400 hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleExtract} className="mt-4 space-y-3 text-xs">
              <input
                type="text"
                value={sourceTitle}
                onChange={(e) => setSourceTitle(e.target.value)}
                placeholder="Document title"
                className="w-full rounded border border-white/15 bg-white/5 px-3 py-2 text-white"
              />
              <input
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="Source URL"
                className="w-full rounded border border-white/15 bg-white/5 px-3 py-2 text-white"
              />
              <textarea
                rows={4}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder="Paste excerpt from council minutes or budget report..."
                className="w-full rounded border border-white/15 bg-white/5 px-3 py-2 text-white"
              />
              <button
                type="submit"
                disabled={extracting}
                className="rounded bg-sky-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50 cursor-pointer"
              >
                {extracting ? 'Extracting...' : 'Draft empirical atoms'}
              </button>
            </form>

            {extractError && (
              <div className="mt-3 flex gap-2 rounded border border-amber-400/30 bg-amber-500/10 p-2.5 text-xs text-amber-200">
                <AlertCircle className="h-4 w-4 shrink-0" /> {extractError}
              </div>
            )}
            {savedNotice && (
              <p className="mt-3 flex items-center gap-1.5 text-xs text-emerald-400">
                <CheckCircle2 className="h-4 w-4" /> {savedNotice}
              </p>
            )}

            {candidates.map((c, idx) => (
              <div key={idx} className="mt-3 rounded border border-white/10 bg-white/5 p-3 text-xs">
                <p className="text-white font-medium">{c.claim}</p>
                <p className="text-slate-400 mt-1">{c.responsibleAuthority} · {c.verificationNotes}</p>
                <button
                  onClick={() => {
                    const id = `ATOM-${Date.now().toString().slice(-5)}-${idx}`;
                    onAddAtom({
                      id,
                      claim: c.claim,
                      dateTime: new Date().toISOString().slice(0, 10),
                      actors: [c.responsibleAuthority],
                      affectedPopulations: ['General road users'],
                      relatedObstacles: [],
                      relatedInterventions: [],
                      responsibleAuthority: c.responsibleAuthority,
                      sourceTitle: sourceTitle || 'Extracted report',
                      sourceUrl: sourceUrl || undefined,
                      evidenceType: c.evidenceType,
                      confidence: c.confidence,
                      verificationStatus: 'provisional',
                      dataOrigin: 'open_data',
                      revisionHistory: [{ date: new Date().toISOString().slice(0, 10), note: 'Verified extraction', author: 'local-reviewer' }],
                    });
                    setSavedNotice(`Saved ${id} locally to IndexedDB.`);
                  }}
                  className="mt-2 rounded bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-emerald-200 cursor-pointer"
                >
                  Verify & save locally
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
