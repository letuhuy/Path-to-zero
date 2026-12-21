import React from 'react';
import { DataOrigin, EvidenceType } from '../types/schema';

const EVIDENCE_META: Record<EvidenceType, { label: string; colorClass: string }> = {
  direct_observation: { label: 'Direct observation', colorClass: 'text-sky-300' },
  causal_evidence: { label: 'Causal evidence', colorClass: 'text-emerald-400' },
  statistical_association: { label: 'Statistical association', colorClass: 'text-indigo-300' },
  expert_assessment: { label: 'Expert assessment', colorClass: 'text-slate-300' },
  citizen_report: { label: 'Citizen report', colorClass: 'text-amber-300' },
  hypothesis: { label: 'Hypothesis', colorClass: 'text-amber-400' },
  model_prediction: { label: 'Model prediction', colorClass: 'text-sky-400' },
};

const ORIGIN_META: Record<DataOrigin, { label: string; colorClass: string }> = {
  published_report: { label: 'Published source', colorClass: 'text-emerald-400' },
  open_data: { label: 'Open data', colorClass: 'text-emerald-300' },
  demonstration_dataset: { label: 'Demo dataset', colorClass: 'text-amber-300' },
  community_submission: { label: 'Community', colorClass: 'text-amber-400' },
  modeled_scenario: { label: 'Demo scenario', colorClass: 'text-sky-300' },
};

export const EvidenceLine: React.FC<{
  evidenceType?: EvidenceType;
  origin?: DataOrigin;
  confidence?: string;
  extra?: string;
  className?: string;
}> = ({ evidenceType, origin, confidence, extra, className = '' }) => {
  const parts: React.ReactNode[] = [];

  if (evidenceType) {
    const meta = EVIDENCE_META[evidenceType];
    parts.push(
      <span key="ev" className={`font-medium ${meta.colorClass}`}>
        {meta.label}
      </span>
    );
  }
  if (origin) {
    const meta = ORIGIN_META[origin];
    parts.push(
      <span key="or" className={meta.colorClass}>
        {meta.label}
      </span>
    );
  }
  if (confidence) {
    parts.push(
      <span key="co" className="text-slate-400">
        {confidence} confidence
      </span>
    );
  }
  if (extra) {
    parts.push(
      <span key="ex" className="text-slate-400">
        {extra}
      </span>
    );
  }

  return (
    <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] ${className}`}>
      {parts.map((part, i) => (
        <React.Fragment key={i}>
          {i > 0 && (
            <span className="text-slate-600" aria-hidden="true">
              ·
            </span>
          )}
          {part}
        </React.Fragment>
      ))}
    </div>
  );
};
