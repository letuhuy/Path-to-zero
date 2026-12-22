import { assetUrl } from '../lib/assetUrl';
import { useState } from 'react';
import { group, summary, type MunicipalIndex, type RequestAtom } from './municipal';

export type Selection = { kind: 'street'; id: string } | { kind: 'site'; id: string } | { kind: 'areas' };
export type Street = { name: string; ksi: number | null; period?: string; source?: string };

function Comparison({ groups }: { groups: Map<string, RequestAtom[]> }) {
  const rows = Array.from(groups, ([label, cases]) => ({ label, ...summary(cases) }));
  return (
    <table className="my-3 w-full text-right text-xs tabular-nums">
      <thead className="text-slate-400"><tr><th className="text-left">Group</th><th>Total</th><th>Open</th><th>Timed</th><th>Days</th></tr></thead>
      <tbody>{rows.sort((a,b) => b.total-a.total).map(r =>
        <tr className="border-t border-white/10" key={r.label}>
          <td className="py-1.5 text-left">{r.label}</td><td>{r.total}</td><td>{r.open}</td>
          <td>{r.timed}</td><td>{r.median ?? '—'}</td>
        </tr>)}</tbody>
    </table>
  );
}

function Analysis({ data }: { data: MunicipalIndex }) {
  const [category, setCategory] = useState('');
  const categories = group(data.rows, r => r.observation.category);
  const selected = categories.get(category) ?? data.rows;
  const repeats = [...data.streets.values()].flatMap(rows =>
    [...group(rows, r => r.observation.category).values()].filter(list => list.length >= 2));
  const { total, open, median } = summary(data.rows);
  return <>
    <h2 className="text-lg font-semibold">311 · Vancouver 2025</h2>
    <p className="my-2 text-sky-200">{total.toLocaleString('en-CA')} requests · {open} open · {median} days median to closure</p>
    <p>Days show the median calendar days to administrative closure for timed cases. First response and repair dates are unavailable. Open cases are excluded from medians.</p>
    <Comparison groups={group(data.rows, r => r.observation.category.replace(/ Case$/, ''))} />
    <h3 className="font-semibold text-violet-200">Repeated reports</h3>
    <p>{repeats.length} street and category combinations have at least two reports. Multiple people may report the same issue. Only inferred street links are included.</p>
    <h3 className="mt-4 font-semibold text-violet-200">Local area comparison</h3>
    <p>Reporting patterns, case mix and infrastructure vary. Raw counts and closure times alone cannot establish unequal service.</p>
    <select aria-label="Compare request type" className="mt-2 w-full rounded bg-slate-800 p-2" value={category} onChange={e => setCategory(e.target.value)}>
      <option value="">All four categories</option>
      {[...categories.keys()].sort().map(c => <option key={c}>{c}</option>)}
    </select>
    <Comparison groups={category ? group(selected, r => r.observation.area ?? 'Unspecified') : data.areas} />
    <p>{selected.filter(r => !r.location).length} requests in this comparison lack coordinates. These remain in totals.</p>
  </>;
}

const localDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Vancouver', dateStyle: 'medium' });

export function Passport({ selection, streets, data, error, select, harm }: {
  selection: Selection; streets: Map<string, Street>; data?: MunicipalIndex; error: boolean;
  select: (next: Selection | null) => void; harm: boolean;
}) {
  const street = selection.kind === 'street' ? streets.get(selection.id) : undefined;
  const isStreet = selection.kind === 'street';
  const rows = selection.kind === 'areas' ? [] :
    (selection.kind === 'street' ? data?.streets : data?.sites)?.get(selection.id) ?? [];
  const stats = summary(rows);
  return (
    <aside aria-label="OSIN details" className="absolute bottom-4 left-3 z-10 max-h-[75%] w-[min(23rem,calc(100%_-_4rem))] overflow-y-auto rounded-xl border border-white/15 bg-[#0b1829]/98 p-4 text-xs leading-relaxed text-slate-200 shadow-xl">
      <button className="float-right rounded bg-white/10 px-3 py-1" onClick={() => select(null)}>Close</button>
      {selection.kind !== 'areas' && <>
        <p className="font-mono uppercase tracking-widest text-sky-300">{selection.kind === 'street' ? 'Street passport' : '311 location'}</p>
        <h2 className="text-base font-semibold">{street?.name ?? (selection.kind === 'site' ? rows[0]?.observation.area ?? 'Area unknown' : 'Street')}</h2>
        {street && selection.kind === 'street' && <details><summary>Street ID</summary><code className="break-all">{selection.id}</code></details>}
        {street && harm && <p>{street.ksi === null ? 'No verified fatal or serious injury total' :
          `${street.ksi} killed or seriously injured · ${street.period} · ${street.source}`}</p>}
      </>}
      {!data ? <p role="status">{error ? '311 data unavailable. Reload to retry.' : 'Loading 311 requests…'}</p> :
        selection.kind === 'areas' ? <Analysis data={data} /> : <>
          <p className="my-2 text-violet-200">2025 · {stats.total} {isStreet ? 'inferred street link' : 'report'}{stats.total !== 1 && 's'}{!isStreet && ' at this point'} · {stats.open} open</p>
          {!rows.length ? <p>No linked requests in this sample. Conditions are unknown.</p> : <>
            <p>Median days to closure · {stats.median ?? 'Unknown'} ({stats.timed} timed)</p>
            <p>Administrative closure does not verify a repair. First response is unknown.</p>
            {rows.length > 1 && <Comparison groups={group(rows, r => r.observation.category.replace(/ Case$/, ''))} />}
            {rows.map(({ id, timestamps, observation: o, relationships, uncertainty }) => {
              const link = relationships[0];
              return <article key={id} className="mt-3 border-t border-white/10 pt-2">
                <h3 className="font-semibold">{o.category} · {localDate.format(new Date(timestamps.start))}</h3>
                <p>{o.department} · {o.status === 'Close' ? 'Closed' : o.status ?? 'Status unknown'} {timestamps.end} {o.closureDays !== null && `· ${o.closureDays} days`}</p>
                <p>{o.closureReason ?? 'Reason unavailable'}</p>
                {link && !isStreet ? <button className="text-sky-300 underline" onClick={() => select({kind:'street', id:link.target})}>
                  Street passport · {streets.get(link.target)?.name ?? 'Inferred link'}
                </button> : <p className="text-slate-400">{uncertainty}{link && ` · ${link.distanceM} m from line`}</p>}
                <details><summary>Evidence</summary><p className="break-all">City of Vancouver 311 · {id} · Updated {timestamps.updated ?? 'unknown'}</p></details>
              </article>;
            })}
          </>}
        </>}
      <a className="mt-3 block text-sky-300 underline" href={assetUrl('osin/v1/manifest.json')} target="_blank" rel="noreferrer">OSIN sources and data</a>
    </aside>
  );
}
