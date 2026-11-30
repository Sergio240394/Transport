import maplibregl, { Map as MapLibreMap, Marker, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { isStale } from '../../application/fleetState';
import type { Reading, Vehicle } from '../../domain/types';

interface Props {
  vehicles: Vehicle[];
  selectedRef: string | null;
  trail: Reading[];
  theme: 'dark' | 'light';
  now: number;
  onSelect: (ref: string) => void;
}

// OpenStreetMap standard tiles: free and keyless (CARTO basemaps now require an API key).
// Fine for a demo; for production traffic use a hosted provider or your own tile server.
const OSM_TILES = ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'];

function styleFor(theme: 'dark' | 'light'): StyleSpecification {
  return {
    version: 8,
    sources: {
      base: {
        type: 'raster',
        tiles: OSM_TILES,
        tileSize: 256,
        maxzoom: 19,
        attribution: '© OpenStreetMap contributors',
      },
    },
    layers: [
      {
        id: 'base',
        type: 'raster',
        source: 'base',
        // Dark theme: dim and desaturate the standard tiles instead of using a second tile provider.
        paint:
          theme === 'dark'
            ? { 'raster-brightness-max': 0.42, 'raster-saturation': -0.35, 'raster-contrast': 0.1 }
            : { 'raster-saturation': -0.15 },
      },
    ],
  };
}

const TRAIL_SRC = 'trail';

/** On desktop the side panel and the chart dock float over the map, so keep the focus point clear of them. */
function viewPadding(): maplibregl.PaddingOptions {
  return window.innerWidth > 860
    ? { top: 70, bottom: 330, left: 430, right: 60 }
    : { top: 40, bottom: 40, left: 40, right: 40 };
}

function markerElement(): HTMLDivElement {
  const el = document.createElement('div');
  el.className = 'veh-marker';
  el.innerHTML = '<span class="pulse"></span><span class="mdot"></span><span class="mtag"></span>';
  return el;
}

export default function FleetMap({ vehicles, selectedRef, trail, theme, now, onSelect }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibreMap | null>(null);
  const markers = useRef(new Map<string, Marker>());
  const fitted = useRef(false);
  const lastSelected = useRef<string | null>(null);
  const trailRef = useRef<Reading[]>([]);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  // --- create the map once
  useEffect(() => {
    if (!container.current) return;
    const m = new maplibregl.Map({
      container: container.current,
      style: styleFor(theme),
      center: [-74.07, 4.65],
      zoom: 11,
      attributionControl: { compact: true },
    });
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    m.on('style.load', () => drawTrail(m, trailRef.current));
    map.current = m;
    const mk = markers.current;
    return () => {
      mk.forEach((x) => x.remove());
      mk.clear();
      m.remove();
      map.current = null;
      fitted.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- theme switch
  useEffect(() => {
    map.current?.setStyle(styleFor(theme));
  }, [theme]);

  // --- markers follow the live data
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    const seen = new Set<string>();
    for (const v of vehicles) {
      seen.add(v.ref);
      let marker = markers.current.get(v.ref);
      if (!marker) {
        const el = markerElement();
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          onSelectRef.current(v.ref);
        });
        marker = new maplibregl.Marker({ element: el }).setLngLat([v.longitude, v.latitude]).addTo(m);
        markers.current.set(v.ref, marker);
      }
      marker.setLngLat([v.longitude, v.latitude]);
      const el = marker.getElement();
      el.classList.toggle('is-selected', v.ref === selectedRef);
      el.classList.toggle('is-alert', v.fuelAlert);
      el.classList.toggle('is-stale', isStale(v, now));
      (el.querySelector('.mtag') as HTMLElement).textContent = v.name;
    }
    markers.current.forEach((marker, ref) => {
      if (!seen.has(ref)) {
        marker.remove();
        markers.current.delete(ref);
      }
    });

    if (!fitted.current && vehicles.length > 0) {
      const b = new maplibregl.LngLatBounds();
      vehicles.forEach((v) => b.extend([v.longitude, v.latitude]));
      m.fitBounds(b, { padding: viewPadding(), maxZoom: 14, duration: 0 });
      fitted.current = true;
    }
  }, [vehicles, selectedRef, now]);

  // --- fly to the vehicle when selection changes
  useEffect(() => {
    const m = map.current;
    if (!m || !selectedRef || selectedRef === lastSelected.current) return;
    lastSelected.current = selectedRef;
    const v = vehicles.find((x) => x.ref === selectedRef);
    if (v) {
      m.flyTo({
        center: [v.longitude, v.latitude],
        zoom: Math.max(m.getZoom(), 13),
        duration: 800,
        padding: viewPadding(),
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedRef]);

  // --- route trail of the selected vehicle
  useEffect(() => {
    trailRef.current = trail;
    const m = map.current;
    if (m && m.isStyleLoaded()) drawTrail(m, trail);
  }, [trail]);

  return <div ref={container} className="map" />;
}

function drawTrail(m: MapLibreMap, trail: Reading[]) {
  const data: GeoJSON.Feature<GeoJSON.LineString> = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'LineString', coordinates: trail.map((r) => [r.longitude, r.latitude]) },
  };
  const src = m.getSource(TRAIL_SRC) as maplibregl.GeoJSONSource | undefined;
  if (src) {
    src.setData(data);
    return;
  }
  m.addSource(TRAIL_SRC, { type: 'geojson', data });
  m.addLayer({
    id: 'trail-glow',
    type: 'line',
    source: TRAIL_SRC,
    paint: { 'line-color': '#16a34a', 'line-width': 8, 'line-opacity': 0.2, 'line-blur': 4 },
    layout: { 'line-cap': 'round', 'line-join': 'round' },
  });
  m.addLayer({
    id: 'trail-line',
    type: 'line',
    source: TRAIL_SRC,
    paint: { 'line-color': '#16a34a', 'line-width': 3, 'line-opacity': 0.9 },
    layout: { 'line-cap': 'round', 'line-join': 'round' },
  });
}
