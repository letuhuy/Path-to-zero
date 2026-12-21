import { useEffect, useRef, useState } from 'react';
import { Map, NavigationControl, Popup } from 'maplibre-gl';

export function VancouverRoads() {
  const container = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState('Loading street geometry…');

  useEffect(() => {
    const controller = new AbortController();
    const map = new Map({
      container: container.current!,
      bounds: [[-123.23, 49.195], [-123.02, 49.315]],
      fitBoundsOptions: { padding: 24 },
      style: {
        version: 8,
        sources: {},
        layers: [{ id: 'ground', type: 'background', paint: { 'background-color': '#091421' } }],
      },
    });
    map.addControl(new NavigationControl({ showCompass: false }));
    const popup = new Popup({ maxWidth: '280px' });
    map.on('load', async () => {
      try {
        const response = await fetch('/vancouver.geojson', { signal: controller.signal });
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (controller.signal.aborted) return;
        let period = '';
        for (const { properties: p } of data.features) {
          if (!Number.isSafeInteger(p.ksi) || p.ksi < 0 || !p.source || !p.period) {
            p.ksi = null;
          } else {
            period = p.period;
          }
        }
        map.addSource('streets', {
          type: 'geojson', data,
          attribution: '<a href="https://opendata.vancouver.ca/explore/dataset/public-streets/">City of Vancouver · Public Streets</a>',
        });
        map.addLayer({
          id: 'roads', type: 'line', source: 'streets',
          paint: {
            'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.6, 13, 2, 17, 9],
            'line-color': ['case', ['==', ['get', 'ksi'], null], '#8995a4',
              ['step', ['number', ['get', 'ksi'], 0], '#38bdf8', 1, '#fbbf24', 2, '#fb7185']],
          },
        });
        map.on('click', event => {
          const { x, y } = event.point;
          const [road] = map.queryRenderedFeatures([[x-4, y-4], [x+4, y+4]], { layers: ['roads'] });
          if (!road) return;
          const p = road.properties;
          const detail = typeof p.ksi === 'number'
            ? `${p.ksi} killed or seriously injured · ${p.period} · ${p.source}`
            : 'No verified harm data';
          popup.setLngLat(event.lngLat).setText(`${p.name || 'Unnamed segment'} — ${detail}`).addTo(map);
        });
        setStatus(period ? `People killed or seriously injured · ${period}` : 'No verified segment totals available');
      } catch {
        if (!controller.signal.aborted) setStatus('Street data unavailable. Reload to retry.');
      }
    });
    return () => {
      controller.abort();
      map.remove();
    };
  }, []);

  return (
    <section className="flex h-[calc(100dvh-88px)] flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-y border-white/10 px-4 py-3 text-xs">
        <div>
          <h1 className="text-base font-semibold">Vancouver · Historical collision harm</h1>
          <p role="status" className="text-slate-300">{status}</p>
        </div>
        <div className="flex gap-3">
          <span className="text-slate-400">● Unknown</span>
          <span className="text-sky-400">● 0</span>
          <span className="text-amber-400">● 1</span>
          <span className="text-rose-400">● 2+</span>
        </div>
        <span>Zoom in and select a street for details</span>
      </div>
      <div ref={container} className="min-h-0 flex-1" />
    </section>
  );
}
