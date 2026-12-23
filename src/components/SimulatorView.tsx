import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { Sparkles, RotateCcw } from 'lucide-react';
import { SharedSelectionContext, ViewId } from '../types/schema';

interface SimulatorViewProps {
  context?: SharedSelectionContext;
  onNavigate: (view: ViewId) => void;
}

const LEVERS = [
  { key: 'speed', label: '30–40 km/h speed limits', maxCost: 6, maxRed: 0.22 },
  { key: 'ase', label: 'Automated speed cameras', maxCost: 8, maxRed: 0.20 },
  { key: 'ped', label: 'Crossings & LPIs', maxCost: 18, maxRed: 0.18 },
  { key: 'light', label: 'High-CRI LED lighting', maxCost: 15, maxRed: 0.13 },
  { key: 'intersections', label: 'Protected intersections', maxCost: 60, maxRed: 0.26 },
  { key: 'bike', label: 'Protected bike lanes', maxCost: 52, maxRed: 0.12 },
] as const;

type LeverKey = (typeof LEVERS)[number]['key'];

export const SimulatorView: React.FC<SimulatorViewProps> = () => {
  const [budgetCapM, setBudgetCapM] = useState(50);
  const [values, setValues] = useState<Record<LeverKey, number>>({
    speed: 85,
    ase: 65,
    ped: 75,
    light: 60,
    intersections: 30,
    bike: 35,
  });

  const stats = useMemo(() => {
    let totalCost = 0;
    let surviving = 1;
    LEVERS.forEach((l) => {
      const share = values[l.key] / 100;
      totalCost += l.maxCost * share;
      surviving *= 1 - l.maxRed * share;
    });
    const red = 1 - surviving;
    const baseFatal = 13;
    const prevented = baseFatal * red;
    const remaining = Math.max(0, baseFatal - prevented);
    const lowRem = Math.max(0, baseFatal * (1 - Math.min(0.92, red * 1.18)));
    const highRem = Math.min(baseFatal, baseFatal * (1 - red * 0.68));

    const years = [2024, 2025, 2026, 2027, 2028, 2029, 2030, 2031, 2032];
    const trajectory = years.map((yr, idx) => {
      const t = idx / (years.length - 1);
      const ease = 1 - Math.pow(1 - t, 1.8);
      return {
        year: yr,
        current: Number((baseFatal + (idx % 2 === 0 ? 0.6 : -0.5)).toFixed(1)),
        alt: Number((baseFatal - prevented * ease).toFixed(1)),
        bandHigh: Number((baseFatal - (baseFatal - highRem) * ease).toFixed(1)),
        bandLow: Number((baseFatal - (baseFatal - lowRem) * ease).toFixed(1)),
      };
    });

    return {
      totalCost,
      redPct: red * 100,
      prevented,
      remaining,
      lowRem,
      highRem,
      overBudget: totalCost > budgetCapM,
      trajectory,
    };
  }, [values, budgetCapM]);

  const optimize = () => {
    const sorted = [...LEVERS].sort((a, b) => b.maxRed / b.maxCost - a.maxRed / a.maxCost);
    let rem = budgetCapM;
    const next: Record<LeverKey, number> = {
      speed: 0,
      ase: 0,
      ped: 0,
      light: 0,
      intersections: 0,
      bike: 0,
    };
    for (const l of sorted) {
      if (rem <= 0) break;
      const share = Math.min(1, rem / l.maxCost);
      next[l.key] = Math.round(share * 100);
      rem -= share * l.maxCost;
    }
    setValues(next);
  };

  return (
    <div className="relative h-[calc(100vh-52px)] min-h-[600px] w-full overflow-y-auto dark-scroll atlas-backdrop px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-[1440px] flex flex-col h-full justify-between gap-4">
        {/* Top headline comparison: Current Trajectory vs Alternative Future */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-[11px] text-amber-300">
              Hypothetical demonstration model · Multiplicative overlap dampening (not a forecast)
            </p>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-white">
              Alternative futures for Vancouver
            </h1>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={optimize}
              className="inline-flex items-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5" /> Optimize within ${budgetCapM}M
            </button>
            <button
              onClick={() =>
                setValues({ speed: 85, ase: 65, ped: 75, light: 60, intersections: 30, bike: 35 })
              }
              className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>

        {/* Dual Future Parallel Readouts */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
          <div className="lg:col-span-3 flex flex-col justify-between rounded-lg border border-rose-500/25 bg-[#0C1220]/80 p-5">
            <div>
              <p className="text-[11px] font-medium text-rose-400">Baseline assumption</p>
              <p className="mt-2 font-mono text-4xl font-bold tabular-nums text-white">13</p>
              <p className="text-xs text-slate-400">annual severe-harm index (illustrative baseline)</p>
            </div>
            <div className="mt-6 border-t border-white/10 pt-3 text-xs text-slate-400">
              Hypothetical scenario model demonstrating overlapping Safe Systems levers. Not an official Vancouver fatality forecast.
            </div>
          </div>

          {/* Center live animated trajectory chart */}
          <div className="lg:col-span-6 rounded-lg border border-white/10 bg-[#0C1220]/80 p-4 min-h-[260px]">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={stats.trajectory} margin={{ top: 12, right: 12, left: -16, bottom: 0 }}>
                <defs>
                  <linearGradient id="altGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22C55E" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#22C55E" stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <YAxis domain={[0, 16]} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0C1220',
                    borderColor: 'rgba(148,163,184,0.2)',
                    fontSize: 12,
                    borderRadius: 6,
                    color: '#F1F5F9',
                  }}
                />
                <Area type="monotone" dataKey="current" name="Baseline assumption" stroke="#F43F5E" strokeWidth={2} strokeDasharray="5 4" fill="none" />
                <Area type="monotone" dataKey="bandHigh" name="Illustrative upper scenario" stroke="rgba(34,197,94,0.25)" fill="rgba(34,197,94,0.08)" />
                <Area type="monotone" dataKey="alt" name="Alternative policy scenario" stroke="#22C55E" strokeWidth={3} fill="url(#altGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="lg:col-span-3 flex flex-col justify-between rounded-lg border border-emerald-500/30 bg-[#0C1220]/80 p-5">
            <div>
              <p className="text-[11px] font-medium text-emerald-400">Alternative scenario</p>
              <p className="mt-2 font-mono text-4xl font-bold tabular-nums text-emerald-400">
                {stats.remaining.toFixed(1)}
              </p>
              <p className="text-xs text-slate-300">
                illustrative harm index ({stats.lowRem.toFixed(1)}–{stats.highRem.toFixed(1)} sensitivity range)
              </p>
            </div>
            <div className="mt-6 space-y-1 border-t border-white/10 pt-3 font-mono text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-slate-400">Index reduction</span>
                <span className="text-emerald-300">{stats.prevented.toFixed(1)} ({stats.redPct.toFixed(0)}%)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Envelope cost</span>
                <span className={stats.overBudget ? 'text-rose-400 font-bold' : 'text-white'}>
                  ${stats.totalCost.toFixed(1)}M / ${budgetCapM}M
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Sleek bottom interactive slider console */}
        <div className="rounded-lg border border-white/10 bg-[#0C1220]/90 p-4 backdrop-blur-xl">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div className="flex items-center gap-4 w-full sm:w-auto flex-1 max-w-sm">
              <span className="text-xs font-medium text-slate-200 whitespace-nowrap">
                Budget cap: <strong className="font-mono text-sky-300">${budgetCapM}M</strong>
              </span>
              <input
                type="range"
                min={10}
                max={160}
                step={5}
                value={budgetCapM}
                onChange={(e) => setBudgetCapM(Number(e.target.value))}
                className="atlas-slider"
              />
            </div>
            {stats.overBudget && (
              <span className="text-xs font-medium text-rose-400">
                Exceeds budget cap — click Optimize to reallocate
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
            {LEVERS.map((l) => (
              <div key={l.key}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">{l.label}</span>
                  <span className="font-mono tabular-nums text-slate-400">
                    {values[l.key]}% · ${((l.maxCost * values[l.key]) / 100).toFixed(1)}M
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={values[l.key]}
                  onChange={(e) =>
                    setValues((prev) => ({ ...prev, [l.key]: Number(e.target.value) }))
                  }
                  className="atlas-slider"
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
