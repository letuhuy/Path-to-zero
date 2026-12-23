import { assetUrl } from '../lib/assetUrl';
import { addMunicipalLayers, indexRequests, type MunicipalIndex, type RequestAtom } from '../osin/municipal';
import { Passport, type Selection, type Street } from '../osin/Passport';
import { useEffect, useRef, useState } from 'react';
import { Map as MapLibre, NavigationControl, Popup, type GeoJSONSource } from 'maplibre-gl';

const grey = '#8995a4';
const period = '2021–2025';

export function VancouverRoads() {
  const container = useRef<HTMLDivElement>(null);
  const [mapUnavailable, setMapUnavailable] = useState(false);
  const [view, setView] = useState<{ map: MapLibre; popup: Popup }>();
  const [problems, setProblems] = useState(false);
  const [response, setResponse] = useState(false);
  const [selection, select] = useState<Selection | null>(null);
  const [municipal, setMunicipal] = useState<MunicipalIndex>();
  const [failed, setFailed] = useState(false);
  const streets = useRef(new Map<string, Street>());
  const needCases = problems || response || !!selection;
  const [crashes, setCrashes] = useState(true);
  const [harm, setHarm] = useState(false);
  const [streetStatus, setStreetStatus] = useState('Loading streets…');
  const [crashStatus, setCrashStatus] = useState('Loading ICBC locations…');
  const [harmPeriod, setHarmPeriod] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    let map: MapLibre;
    try {
      map = new MapLibre({
        container: container.current!,
        bounds: [[-123.23, 49.195], [-123.02, 49.322]],
        fitBoundsOptions: { padding: 24 },
        style: {
          version: 8, sources: {},
          layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#091421' } }],
        },
      });
    } catch {
      controller.abort();
      setMapUnavailable(true);
      setStreetStatus('');
      setCrashStatus('Interactive crash map unavailable on this device.');
      return;
    }
    map.addControl(new NavigationControl({ showCompass: false }));
    const popup = new Popup({ maxWidth: '280px' });
    map.on('load', () => {
      const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
      map.addSource('streets', {
        type: 'geojson', data: empty,
        attribution: '<a href="https://opendata.vancouver.ca/explore/dataset/public-streets/">City of Vancouver · Public Streets</a>',
      });
      map.addSource('icbc', {
        type: 'geojson', data: empty,
        attribution: '<a href="https://www.icbc.com/policies/open-data-licence">Contains information licensed under ICBC’s Open Data Licence.</a>',
      });
      map.addLayer({
        id: 'roads', type: 'line', source: 'streets',
        paint: {
          'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 13, 2, 17, 9],
          'line-color': grey,
        },
      });
      map.addLayer({
        id: 'selection', type: 'line', source: 'streets',
        filter: ['==', ['get', 'segment'], ''],
        paint: { 'line-color': '#ffffff', 'line-width': 2, 'line-gap-width': 5 },
      });
      map.addLayer({
        id: 'casualties', type: 'circle', source: 'icbc',
        layout: { visibility: 'none', 'circle-sort-key': ['get', 'count'] },
        paint: {
          'circle-color': '#2dd4bf', 'circle-opacity': 0.82,
          'circle-stroke-color': '#09212c', 'circle-stroke-width': 0.6,
          'circle-radius': ['interpolate', ['linear'], ['zoom'],
            9, ['step', ['get', 'count'], 1, 5, 2, 20, 3],
            14, ['step', ['get', 'count'], 4, 5, 7, 20, 11]],
        },
      });
      setView({ map, popup });

      async function load(source: 'streets' | 'icbc', url: string) {
        const response = await fetch(url, { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted || !data.features?.length) throw new Error();
        let years = '';
        let total = 0;
        for (const { properties: p } of data.features) {
          if (source === 'icbc') {
            if (!Number.isSafeInteger(p.count) || p.count <= 0 || !p.site) throw new Error();
            total += p.count;
          } else if (Number.isSafeInteger(p.ksi) && p.ksi >= 0 && p.source && p.period) {
            years = p.period;
          } else {
            p.ksi = null;
          }
        }
        if (source === 'icbc' && total !== 37525) throw new Error();
        if (source === 'streets') {
          for (const { properties: p } of data.features) {
            streets.current.set('ca.vancouver:street:' + p.segment, p);
          }
        }
        await map.getSource<GeoJSONSource>(source)!.setData(data);
        if (controller.signal.aborted) return;
        if (source === 'streets') {
          setHarmPeriod(years);
          setStreetStatus('');
        } else {
          setCrashStatus(`${total.toLocaleString('en-CA')} crashes involving injury or death · Larger dots indicate more crashes`);
        }
      }
      load('streets', assetUrl('vancouver.geojson')).catch(() => {
        if (!controller.signal.aborted) setStreetStatus('Street data unavailable');
      });
      load('icbc', assetUrl('icbc-2021-2025.geojson')).catch(() => {
        if (!controller.signal.aborted) setCrashStatus('ICBC data unavailable');
      });
    });
    return () => {
      controller.abort();
      map.remove();
    };
  }, []);

  useEffect(() => {
    const segment = selection?.kind === 'street' ? selection.id.split(':').pop() : '';
    view?.map.setFilter('selection', ['==', ['get', 'segment'], segment ?? '']);
  }, [selection, view]);

  useEffect(() => {
    if ((!view && !mapUnavailable) || !needCases || municipal || failed) return;
    const controller = new AbortController();
    const map = view?.map;
    async function loadRequests() {
      const result = await fetch(assetUrl('osin/v1/vancouver311.json'), { signal: controller.signal });
      if (!result.ok) throw new Error();
      const rows: RequestAtom[] = await result.json();
      if (controller.signal.aborted) return;
      if (rows.length !== 11165 || rows.some(r => r.observation.type !== 'service-request')) throw new Error();
      const index = indexRequests(rows);
      if (map) addMunicipalLayers(map, index);
      setMunicipal(index);
    }
    loadRequests().catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [needCases, view, municipal, failed, mapUnavailable]);

  useEffect(() => {
    if (!view) return;
    const { map, popup } = view;
    popup.remove();
    const active: string[] = [];
    if (municipal) {
      map.setLayoutProperty('problems', 'visibility', problems ? 'visible' : 'none');
      map.setLayoutProperty('response', 'visibility', response ? 'visible' : 'none');
      if (problems) active.push('problems');
      if (response) active.push('response');
    }
    map.setLayoutProperty('casualties', 'visibility', crashes ? 'visible' : 'none');
    map.setPaintProperty('roads', 'line-color', harm
      ? ['case', ['==', ['get', 'ksi'], null], grey,
        ['step', ['number', ['get', 'ksi'], 0], '#38bdf8', 1, '#fbbf24', 2, '#fb7185']]
      : grey);
    const click = map.on('click', event => {
      const { x, y } = event.point;
      if (active.length) {
        const [report] = map.queryRenderedFeatures(event.point, { layers: active });
        if (report) {
          popup.remove();
          select({ kind: 'site', id: report.properties.key });
          return;
        }
      }
      select(null);
      const [point] = crashes ? map.queryRenderedFeatures(event.point, { layers: ['casualties'] }) : [];
      if (point) {
        const { count, site } = point.properties;
        popup.setLngLat(event.lngLat).setText(
          `ICBC · ${period} · ${count} casualty ${count === 1 ? 'crash' : 'crashes'} — ${site}. Reported location. Mid-block points are approximate.`
        ).addTo(map);
        return;
      }
      const [road] = map.queryRenderedFeatures([[x-4, y-4], [x+4, y+4]], { layers: ['roads'] });
      if (!road) return;
      const p = road.properties;
      popup.remove();
      select({ kind: 'street', id: 'ca.vancouver:street:' + p.segment });
    });
    return () => click.unsubscribe();
  }, [view, crashes, harm, municipal, problems, response]);

  return (
    <section className="flex h-[calc(100dvh-88px)] flex-col">
      <div className="max-h-[45dvh] overflow-y-auto border-y border-white/10 bg-[#0b1525] px-4 py-2 text-xs">
        <h1 className="text-base font-semibold">Vancouver <span className="ml-2 text-xs font-normal text-slate-400">Open Street Intelligence Network</span></h1>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 py-1">
          <strong>311 · 2025</strong>
          <label className="flex items-center gap-2 text-violet-300">
            <input type="checkbox" disabled={mapUnavailable} checked={problems} onChange={e => {
              setProblems(e.target.checked);
              if (!e.target.checked && !response && selection?.kind === 'site') select(null);
            }} />
            Infrastructure problems
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" disabled={mapUnavailable} checked={response} onChange={e => {
              setResponse(e.target.checked);
              if (!e.target.checked && !problems && selection?.kind === 'site') select(null);
            }} />
            Municipal responsiveness
          </label>
          <button className="rounded border border-sky-400/40 px-2 py-1 text-sky-200" onClick={() => {
            view?.popup.remove();
            select({ kind: 'areas' });
          }}>Compare areas</button>
        </div>
        {(problems || response) && <p role="status" className="text-slate-300">
          {failed ? '311 data unavailable' : !municipal ? 'Loading 311 requests…' : <>
            {problems && <span className="text-violet-300">● Reported problems · 4 request types · </span>}
            {response && <>Median days to closure by location · <span className="text-blue-400">≤7</span> · <span className="text-amber-400">&gt;7–30</span> · <span className="text-rose-400">&gt;30</span> · Grey unknown. Repair unverified.</>}
          </>}
        </p>}
        <div className="grid gap-2 py-1 md:grid-cols-2">
          <div>
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-teal-300">
              <input type="checkbox" disabled={mapUnavailable} checked={crashes} onChange={e => setCrashes(e.target.checked)} />
              Traffic safety · Casualty crashes · ICBC {period}
            </label>
            {crashes && <p role="status" className="mt-1 text-slate-300">{crashStatus}</p>}
          </div>
          <div>
            <label className="flex cursor-pointer items-center gap-2 font-semibold">
              <input type="checkbox" disabled={mapUnavailable || !harmPeriod} checked={harm} onChange={e => setHarm(e.target.checked)} />
              Fatal and serious injury harm
            </label>
            {(!harmPeriod || harm) && <p role="status" className="mt-1 text-slate-300">
              {harmPeriod ? <>People killed or seriously injured · {harmPeriod} · Grey unknown ·
                <span className="text-sky-400"> 0 </span><span className="text-amber-400"> 1 </span>
                <span className="text-rose-400"> 2+</span></> : <>No verified street-level fatal or serious injury counts in this release. Unknown is not zero. Use ICBC casualty crashes for all injury severities.{' '}<a className="underline text-sky-300" href="https://vancouver.ca/streets-transportation/collision-injury-data.aspx">City collision injury data</a></>}
            </p>}
          </div>
        </div>
        {streetStatus && <p role="status">{streetStatus}</p>}
        <details className="text-slate-400">
          <summary className="cursor-pointer">Sources and limits · Select a dot or street for details</summary>
          <div className="max-h-24 overflow-auto py-1">
            Contains information licensed under the Open Government Licence – Vancouver. City 311 covers potholes,
            street lights out, sidewalk repairs and street repairs opened in 2025. Links use address and proximity.{' '}
            <a className="underline" href="https://public.tableau.com/app/profile/icbc/viz/LowerMainlandCrashes/LMDashboard">ICBC Lower Mainland Crashes</a>
            {' '}includes all injury severities. Locations are self-reported and mid-block points approximate.
            Parking lots, parked vehicles and crashes without usable coordinates are excluded.
            All analysis, inferences, opinions, and conclusions drawn in this map are those of the authors,
            and do not reflect the opinions, position or policies of ICBC.
          </div>
        </details>
      </div>
      <div className="relative min-h-0 flex-1">
        <div ref={container} className="h-full w-full" />
        {mapUnavailable && <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-slate-200">
          <h2 className="text-lg font-semibold">Interactive map unavailable</h2>
          <p>This map requires a WebGL2-capable browser with graphics acceleration enabled. You can still compare Vancouver areas and explore the other sections.</p>
          <a className="text-sky-300 underline" href={assetUrl('osin/v1/manifest.json')}>View data sources and metadata</a>
        </div>}
        {selection && <Passport key={selection.kind + ('id' in selection ? selection.id : '')}
          selection={selection} streets={streets.current} data={municipal} error={failed} select={select} harm={harm} />}
      </div>
    </section>
  );
}
