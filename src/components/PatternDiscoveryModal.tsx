import React, { useMemo } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { X, Info } from 'lucide-react';
import { CityConfig } from '../config/cities';
import { NormalizedIncident } from '../types/incidents';
import { getLocalDateParts } from '../lib/incidentEnrichment';
import { PREVENTABILITY_META } from '../lib/preventability';

interface PatternDiscoveryModalProps {
  incidents: NormalizedIncident[];
  city: CityConfig;
  onClose: () => void;
  onSelectLocation: (title: string) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const PatternDiscoveryModal: React.FC<PatternDiscoveryModalProps> = ({
  incidents,
  city,
  onClose,
  onSelectLocation,
}) => {
  const collisions = useMemo(() => incidents.filter((i) => i.isCollision), [incidents]);

  const stats = useMemo(() => {
    const byHour = Array.from({ length: 24 }, (_, h) => ({ label: `${h}h`, count: 0 }));
    const byWeekday = WEEKDAYS.map((label) => ({ label, count: 0 }));
    const byMonth = MONTHS.map((label, idx) => ({
      label,
      count: 0,
      isWinter: [11, 12, 1, 2, 3].includes(idx + 1),
    }));
    const byQuadrant: Record<string, number> = {};
    const byPrevent: Record<string, number> = {};
    const byLocation: Record<string, number> = {};
    let winterCount = 0;
    let summerCount = 0;
    let darknessCount = 0;

    for (const inc of collisions) {
      const p = getLocalDateParts(inc.startUtc, city.timeZone);
      byHour[p.hour].count += 1;
      byWeekday[p.weekday].count += 1;
      byMonth[p.month - 1].count += 1;

      if ([11, 12, 1, 2, 3].includes(p.month)) winterCount += 1;
      else summerCount += 1;

      if (inc.solar.daylightState === 'darkness' || inc.solar.daylightState === 'twilight') {
        darknessCount += 1;
      }

      const q = inc.quadrant || 'Unk';
      byQuadrant[q] = (byQuadrant[q] || 0) + 1;

      const pv = inc.preventability.level;
      byPrevent[pv] = (byPrevent[pv] || 0) + 1;

      byLocation[inc.title] = (byLocation[inc.title] || 0) + 1;
    }

    const topLocations = Object.entries(byLocation)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));

    const quadrantData = Object.entries(byQuadrant)
      .sort((a, b) => b[1] - a[1])
      .map(([label, count]) => ({ label, count }));

    const preventData = (['strong', 'likely', 'plausible', 'limited', 'insufficient'] as const).map(
      (k) => ({
        key: k,
        label: PREVENTABILITY_META[k].shortLabel,
        color: PREVENTABILITY_META[k].color,
        count: byPrevent[k] || 0,
      })
    );

    return {
      byHour,
      byWeekday,
      byMonth,
      topLocations,
      quadrantData,
      preventData,
      winterCount,
      summerCount,
      darknessCount,
    };
  }, [collisions, city.timeZone]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Historical pattern discovery"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0B1222] shadow-2xl">
        <div className="flex items-start justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">
              Historical Pattern Discovery · {city.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Computed directly from <span className="font-mono text-sky-300">{collisions.length}</span> loaded real collision records ({city.timeZone} local time).
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close pattern discovery"
            className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto dark-scroll p-6 space-y-6">
          {/* Caveat notice */}
          <div className="flex items-start gap-2.5 rounded-lg border border-amber-400/30 bg-amber-500/10 p-3 text-xs text-amber-200">
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <p>
              Showing raw collision <strong>frequency</strong> from loaded City of Vancouver camera-feed records. Frequency is not per-trip <strong>risk</strong> without corridor traffic/pedestrian exposure denominators (see Vancouver TrafficCounts). Load older batches in the feed to expand seasonal coverage.
            </p>
          </div>

          {/* Summary KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <p className="text-slate-400">Loaded collisions</p>
              <p className="mt-1 font-mono text-xl font-bold text-white tabular-nums">
                {collisions.length}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <p className="text-slate-400">Darkness / twilight</p>
              <p className="mt-1 font-mono text-xl font-bold text-indigo-300 tabular-nums">
                {collisions.length ? `${Math.round((stats.darknessCount / collisions.length) * 100)}%` : '—'}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <p className="text-slate-400">Winter season (Nov–Mar)</p>
              <p className="mt-1 font-mono text-xl font-bold text-sky-300 tabular-nums">
                {stats.winterCount}
              </p>
            </div>
            <div className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
              <p className="text-slate-400">Warm season (Apr–Oct)</p>
              <p className="mt-1 font-mono text-xl font-bold text-amber-300 tabular-nums">
                {stats.summerCount}
              </p>
            </div>
          </div>

          {/* Charts grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-lg border border-white/10 bg-[#070B14] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3">
                Time of day ({city.timeZone})
              </h3>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.byHour}>
                    <CartesianGrid stroke="rgba(148,163,184,0.1)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 10 }} interval={2} />
                    <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} width={28} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0C1220', borderColor: '#334155', fontSize: 12 }}
                    />
                    <Bar dataKey="count" fill="#38BDF8" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#070B14] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3">
                Day of week
              </h3>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.byWeekday}>
                    <CartesianGrid stroke="rgba(148,163,184,0.1)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                    <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} width={28} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0C1220', borderColor: '#334155', fontSize: 12 }}
                    />
                    <Bar dataKey="count" fill="#818CF8" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#070B14] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3">
                Monthly distribution (blue = Nov–Mar winter season)
              </h3>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.byMonth}>
                    <CartesianGrid stroke="rgba(148,163,184,0.1)" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                    <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} width={28} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0C1220', borderColor: '#334155', fontSize: 12 }}
                    />
                    <Bar dataKey="count" radius={[3, 3, 0, 0]}>
                      {stats.byMonth.map((entry) => (
                        <Cell key={entry.label} fill={entry.isWinter ? '#38BDF8' : '#F59E0B'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#070B14] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3">
                Prevention opportunity clusters
              </h3>
              <div className="h-[190px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.preventData} layout="vertical">
                    <CartesianGrid stroke="rgba(148,163,184,0.1)" horizontal={false} />
                    <XAxis type="number" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                    <YAxis type="category" dataKey="label" tick={{ fill: '#CBD5E1', fontSize: 10 }} width={115} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0C1220', borderColor: '#334155', fontSize: 12 }}
                    />
                    <Bar dataKey="count" radius={[0, 3, 3, 0]}>
                      {stats.preventData.map((entry) => (
                        <Cell key={entry.key} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recurring locations & quadrants */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 rounded-lg border border-white/10 bg-[#070B14] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3">
                Most frequently logged locations (click to focus on map)
              </h3>
              <div className="space-y-1.5">
                {stats.topLocations.map((loc) => (
                  <button
                    key={loc.name}
                    onClick={() => {
                      onSelectLocation(loc.name);
                      onClose();
                    }}
                    className="flex w-full items-center justify-between rounded border border-white/5 bg-white/[0.02] px-3 py-2 text-left text-xs hover:border-sky-400/40 hover:bg-sky-500/10 transition-colors cursor-pointer"
                  >
                    <span className="truncate text-slate-200 pr-4">{loc.name}</span>
                    <span className="font-mono font-semibold text-sky-300 tabular-nums shrink-0">
                      {loc.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-white/10 bg-[#070B14] p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-3">
                Quadrant split
              </h3>
              <div className="space-y-2.5 text-xs">
                {stats.quadrantData.map((q) => {
                  const pct = collisions.length ? Math.round((q.count / collisions.length) * 100) : 0;
                  return (
                    <div key={q.label}>
                      <div className="flex justify-between mb-1">
                        <span className="font-mono text-slate-200">{q.label}</span>
                        <span className="font-mono text-slate-400 tabular-nums">
                          {q.count} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full bg-sky-400" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
