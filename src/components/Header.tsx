import React from 'react';
import { RotateCcw } from 'lucide-react';
import { SharedSelectionContext, ViewId } from '../types/schema';
import { CITY_CONFIGS, getCityConfig } from '../config/cities';

interface HeaderProps {
  activeView: ViewId;
  context: SharedSelectionContext;
  onNavigate: (view: ViewId) => void;
  onSelectCity: (cityId: string) => void;
  onClearContext: () => void;
}

const TABS: { id: ViewId; label: string }[] = [
  { id: 'incidents', label: 'Street map' },
  { id: 'obstacles', label: 'Obstacles' },
  { id: 'dynamics', label: 'Dynamics' },
  { id: 'institutions', label: 'Institutions' },
  { id: 'solutions', label: 'Solutions' },
  { id: 'simulator', label: 'Simulator' },
  { id: 'progress', label: 'Progress' },
  { id: 'community', label: 'Community' },
];

export const Header: React.FC<HeaderProps> = ({
  activeView,
  context,
  onNavigate,
  onSelectCity,
  onClearContext,
}) => {
  const activeCity = getCityConfig(context.cityId);
  const hasSelection = Boolean(
    context.incidentId ||
      context.obstacleId ||
      context.locationId ||
      context.controllerId ||
      context.interventionId ||
      context.projectId
  );

  return (
    <header className="sticky top-0 z-40 h-[52px] border-b border-white/10 bg-[#070B14]/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1680px] items-center justify-between gap-3 px-3 sm:px-5">
        {/* Zone 1: Minimal luminous wordmark */}
        <button
          title="Open Street Intelligence Network"
          onClick={() => onNavigate('incidents')}
          className="font-display text-sm sm:text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer hover:text-sky-300 transition-colors"
        >
          OSIN
        </button>

        {/* Zone 2: Persistent 8-tab rail (horizontally scrollable on mobile) */}
        <nav
          aria-label="Primary observatory views"
          className="flex min-w-0 flex-1 items-center justify-start gap-0.5 sm:gap-1 overflow-x-auto overflow-y-hidden no-scrollbar px-1"
        >
          {TABS.map((tab) => {
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                aria-pressed={active}
                onClick={() => onNavigate(tab.id)}
                className={`relative rounded px-2.5 sm:px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-white bg-white/10' : 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                }`}
              >
                {tab.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 -bottom-[10px] h-[2px] bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.85)]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: City selector & reset focus */}
        <div className="flex items-center gap-2 shrink-0">
          {hasSelection && (
            <button
              onClick={onClearContext}
              title="Clear shared selection across views"
              className="inline-flex items-center gap-1 rounded border border-sky-400/35 bg-sky-500/10 px-2 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/20 transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span className="hidden lg:inline">Reset</span>
            </button>
          )}
          <select
            aria-label="Select pilot city"
            value={activeCity.id}
            onChange={(e) => onSelectCity(e.target.value)}
            className="max-sm:max-w-24 rounded border border-white/15 bg-[#0C1220] px-2 py-1 font-mono text-[11px] text-slate-200 hover:border-sky-400/40 cursor-pointer"
          >
            {CITY_CONFIGS.map((city) => (
              <option key={city.id} value={city.id}>
                {city.shortName}
                {city.id !== 'vancouver' && city.status === 'expansion_ready' ? ' (adapter)' : ''}
              </option>
            ))}
          </select>
        </div>
      </div>
    </header>
  );
};
