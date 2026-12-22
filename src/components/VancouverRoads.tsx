import { useEffect, useRef, useState } from 'react';
import { Map, NavigationControl, Popup, type GeoJSONSource } from 'maplibre-gl';

const grey = '#8995a4';
const period = '2021–2025';

export function VancouverRoads() {
  const container = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<{ map: Map; popup: Popup }>();
  const [crashes, setCrashes] = useState(true);
  const [harm, setHarm] = useState(false);
  const [streetStatus, setStreetStatus] = useState('Loading streets…');
  const [crashStatus, setCrashStatus] = useState('Loading ICBC locations…');
  const [harmPeriod, setHarmPeriod] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const map = new Map({
      container: container.current!,
      bounds: [[-123.23, 49.195], [-123.02, 49.322]],
      fitBoundsOptions: { padding: 24 },
      style: {
        version: 8, sources: {},
        layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#091421' } }],
      },
    });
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
        await map.getSource<GeoJSONSource>(source)!.setData(data);
        if (controller.signal.aborted) return;
        if (source === 'streets') {
          setHarmPeriod(years);
          setStreetStatus('');
        } else {
          setCrashStatus(`${total.toLocaleString('en-CA')} crashes involving injury or death · Larger dots indicate more crashes`);
        }
      }
      load('streets', '/vancouver.geojson').catch(() => {
        if (!controller.signal.aborted) setStreetStatus('Street data unavailable');
      });
      load('icbc', '/icbc-2021-2025.geojson').catch(() => {
        if (!controller.signal.aborted) setCrashStatus('ICBC data unavailable');
      });
    });
    return () => {
      controller.abort();
      map.remove();
    };
  }, []);

  useEffect(() => {
    if (!view) return;
    const { map, popup } = view;
    popup.remove();
    map.setLayoutProperty('casualties', 'visibility', crashes ? 'visible' : 'none');
    map.setPaintProperty('roads', 'line-color', harm
      ? ['case', ['==', ['get', 'ksi'], null], grey,
        ['step', ['number', ['get', 'ksi'], 0], '#38bdf8', 1, '#fbbf24', 2, '#fb7185']]
      : grey);
    const click = map.on('click', event => {
      const { x, y } = event.point;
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
      const detail = typeof p.ksi === 'number'
        ? `${p.ksi} killed or seriously injured · ${p.period} · ${p.source}`
        : 'No verified fatal or serious injury total';
      popup.setLngLat(event.lngLat).setText(
        (p.name || 'Unnamed segment') + (harm ? ' — ' + detail : '')
      ).addTo(map);
    });
    return () => click.unsubscribe();
  }, [view, crashes, harm]);

  return (
    <section className="flex h-[calc(100dvh-88px)] flex-col">
      <div className="border-y border-white/10 px-4 py-2 text-xs">
        <h1 className="text-base font-semibold">Vancouver · Historical collision harm</h1>
        <div className="grid gap-2 py-2 md:grid-cols-2">
          <div>
            <label className="flex cursor-pointer items-center gap-2 font-semibold text-teal-300">
              <input type="checkbox" checked={crashes} onChange={e => setCrashes(e.target.checked)} />
              Historical casualty crashes · ICBC {period}
            </label>
            {crashes && <p role="status" className="mt-1 text-slate-300">{crashStatus}</p>}
          </div>
          <div>
            <label className="flex cursor-pointer items-center gap-2 font-semibold">
              <input type="checkbox" checked={harm} onChange={e => setHarm(e.target.checked)} />
              Fatal and serious injury harm
            </label>
            {harm && !streetStatus && <p role="status" className="mt-1 text-slate-300">
              {harmPeriod ? <>People killed or seriously injured · {harmPeriod} · Grey unknown ·
                <span className="text-sky-400"> 0 </span><span className="text-amber-400"> 1 </span>
                <span className="text-rose-400"> 2+</span></> : 'No verified severity-specific totals. Grey roads indicate unknown harm.'}
            </p>}
          </div>
        </div>
        {streetStatus && <p role="status">{streetStatus}</p>}
        <details className="text-slate-400">
          <summary className="cursor-pointer">Sources and limits · Select a dot or street for details</summary>
          <div className="max-h-24 overflow-auto py-1">
            <a className="underline" href="https://public.tableau.com/app/profile/icbc/viz/LowerMainlandCrashes/LMDashboard">ICBC Lower Mainland Crashes</a>
            {' '}includes all injury severities. Locations are self-reported and mid-block points approximate.
            Parking lots, parked vehicles and crashes without usable coordinates are excluded.
            All analysis, inferences, opinions, and conclusions drawn in this map are those of the authors,
            and do not reflect the opinions, position or policies of ICBC.
          </div>
        </details>
      </div>
      <div ref={container} className="min-h-0 flex-1" />
    </section>
  );
}
