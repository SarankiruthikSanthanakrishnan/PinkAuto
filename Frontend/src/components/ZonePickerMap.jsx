import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CircleDot, Loader2, LocateFixed, Move } from 'lucide-react';
import {
  getGoogleMapsMapId,
  loadGoogleMaps,
  reverseGeocode,
} from '../lib/googleMaps.js';
import { cn, estimateDistanceKm } from '../lib/utils.js';
import { PlaceSearchInput } from './PlaceSearchInput.jsx';

const DEFAULT_CENTER = { lat: 10.8551067, lng: 78.6717481 };

function parseCoord(val) {
  const num = Number(val);
  return Number.isFinite(num) && Math.abs(num) > 0.0001 ? num : null;
}

function offsetEastLng(lat, lng, km) {
  const cosLat = Math.max(0.2, Math.cos((Number(lat) * Math.PI) / 180));
  return Number((Number(lng) + Number(km) / (111.32 * cosLat)).toFixed(6));
}

function createZonePinElement(label, variant) {
  const el = document.createElement('div');
  el.className = cn(
    'flex cursor-grab items-center justify-center rounded-full border-2 border-white text-xs font-semibold shadow-md active:cursor-grabbing',
    variant === 'center'
      ? 'h-9 w-9 bg-rose-600 text-white ring-2 ring-[#ffb7c5]'
      : 'h-7 w-7 bg-slate-900 text-white ring-2 ring-white'
  );
  el.textContent = label;
  return el;
}

function extractLatLng(position) {
  if (!position) return null;
  const lat = typeof position.lat === 'function' ? position.lat() : position.lat;
  const lng = typeof position.lng === 'function' ? position.lng() : position.lng;
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
  return {
    lat: Number(Number(lat).toFixed(6)),
    lng: Number(Number(lng).toFixed(6)),
  };
}

/**
 * Dedicated Admin Service Zone Pin Picker Map:
 * - Center Pin (Z): sets zone center coordinates (click map or drag pin)
 * - Boundary Pin (R): drag outward/inward to resize zone radius live using Haversine formula
 */
export function ZonePickerMap({
  centerLat,
  centerLng,
  radiusKm = 15,
  isActive = true,
  existingZones = [],
  onChangeCenter,
  onChangeRadius,
  heightClass = 'h-80 sm:h-[430px]',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const libsRef = useRef({ maps: null, AdvancedMarkerElement: null });
  const centerMarkerRef = useRef(null);
  const edgeMarkerRef = useRef(null);
  const previewCircleRef = useRef(null);
  const existingCirclesRef = useRef([]);
  const pinModeRef = useRef('center');
  const callbacksRef = useRef({ onChangeCenter, onChangeRadius });
  const centerRef = useRef({ lat: centerLat, lng: centerLng, radiusKm });

  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [pinMode, setPinMode] = useState('center');
  const [searchQuery, setSearchQuery] = useState('');
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    callbacksRef.current = { onChangeCenter, onChangeRadius };
  }, [onChangeCenter, onChangeRadius]);

  useEffect(() => {
    centerRef.current = { lat: Number(centerLat), lng: Number(centerLng), radiusKm: Number(radiusKm) };
  }, [centerLat, centerLng, radiusKm]);

  useEffect(() => {
    pinModeRef.current = pinMode;
  }, [pinMode]);

  const cLat = parseCoord(centerLat) ?? DEFAULT_CENTER.lat;
  const cLng = parseCoord(centerLng) ?? DEFAULT_CENTER.lng;
  const safeRadiusKm = Math.max(0.5, Number(radiusKm) || 15);

  // Initialize map once
  useEffect(() => {
    let cancelled = false;
    let clickListener = null;

    loadGoogleMaps()
      .then(async (maps) => {
        if (cancelled || !containerRef.current) return;
        const { Map } = await maps.importLibrary('maps');
        const { AdvancedMarkerElement } = await maps.importLibrary('marker');
        if (cancelled || !containerRef.current) return;

        libsRef.current = { maps, AdvancedMarkerElement };

        const map = new Map(containerRef.current, {
          center: { lat: cLat, lng: cLng },
          zoom: 11,
          mapId: getGoogleMapsMapId(),
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: true,
        });

        clickListener = map.addListener('click', async (event) => {
          const lat = Number(event.latLng.lat().toFixed(6));
          const lng = Number(event.latLng.lng().toFixed(6));

          if (pinModeRef.current === 'edge') {
            const dist = estimateDistanceKm(
              centerRef.current.lat,
              centerRef.current.lng,
              lat,
              lng
            );
            const nextRadius = Math.max(0.5, Math.min(200, Number(dist.toFixed(2))));
            callbacksRef.current.onChangeRadius?.(nextRadius);
            return;
          }

          setResolving(true);
          try {
            const address = await reverseGeocode(lat, lng);
            callbacksRef.current.onChangeCenter?.({ lat, lng, address });
          } finally {
            setResolving(false);
          }
        });

        mapRef.current = map;
        setStatus('ready');
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err.message || 'Unable to load Google Maps.');
          setStatus('error');
        }
      });

    return () => {
      cancelled = true;
      clickListener?.remove();
    };
    // Initialize map once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draw existing saved zones (muted reference circles)
  useEffect(() => {
    const { maps } = libsRef.current;
    const map = mapRef.current;
    if (status !== 'ready' || !map || !maps) return undefined;

    for (const c of existingCirclesRef.current) c.setMap(null);
    existingCirclesRef.current = [];

    const created = (Array.isArray(existingZones) ? existingZones : [])
      .filter(
        (z) =>
          parseCoord(z?.centerLat) !== null &&
          parseCoord(z?.centerLng) !== null &&
          Number(z?.radiusKm) > 0
      )
      .map(
        (z) =>
          new maps.Circle({
            map,
            center: { lat: Number(z.centerLat), lng: Number(z.centerLng) },
            radius: Number(z.radiusKm) * 1000,
            strokeColor: z.isActive ? '#059669' : '#94a3b8',
            strokeOpacity: 0.45,
            strokeWeight: 1.5,
            fillColor: z.isActive ? '#10b981' : '#cbd5e1',
            fillOpacity: 0.08,
            clickable: false,
          })
      );

    existingCirclesRef.current = created;
    return () => {
      for (const c of created) c.setMap(null);
      existingCirclesRef.current = [];
    };
  }, [status, existingZones]);

  // Draw active Zone Center Pin (Z), Boundary Pin (R), and preview circle
  useEffect(() => {
    const { maps, AdvancedMarkerElement } = libsRef.current;
    const map = mapRef.current;
    if (status !== 'ready' || !map || !maps || !AdvancedMarkerElement) return;

    const centerPos = { lat: cLat, lng: cLng };
    const edgePos = { lat: cLat, lng: offsetEastLng(cLat, cLng, safeRadiusKm) };

    if (centerMarkerRef.current) centerMarkerRef.current.map = null;
    if (edgeMarkerRef.current) edgeMarkerRef.current.map = null;
    if (previewCircleRef.current) previewCircleRef.current.setMap(null);

    previewCircleRef.current = new maps.Circle({
      map,
      center: centerPos,
      radius: safeRadiusKm * 1000,
      strokeColor: isActive ? '#e11d48' : '#64748b',
      strokeOpacity: 0.75,
      strokeWeight: 2,
      fillColor: isActive ? '#ffb7c5' : '#cbd5e1',
      fillOpacity: 0.22,
      clickable: false,
    });

    const centerMarker = new AdvancedMarkerElement({
      map,
      position: centerPos,
      content: createZonePinElement('Z', 'center'),
      gmpDraggable: true,
      title: 'Drag to move Zone Center',
      zIndex: 20,
    });

    centerMarker.addListener('dragend', async () => {
      const coords = extractLatLng(centerMarker.position);
      if (!coords) return;
      setResolving(true);
      try {
        const address = await reverseGeocode(coords.lat, coords.lng);
        callbacksRef.current.onChangeCenter?.({ ...coords, address });
      } finally {
        setResolving(false);
      }
    });

    const edgeMarker = new AdvancedMarkerElement({
      map,
      position: edgePos,
      content: createZonePinElement('R', 'edge'),
      gmpDraggable: true,
      title: 'Drag to resize Zone Radius',
      zIndex: 25,
    });

    edgeMarker.addListener('drag', () => {
      const coords = extractLatLng(edgeMarker.position);
      if (!coords) return;
      const dist = estimateDistanceKm(cLat, cLng, coords.lat, coords.lng);
      previewCircleRef.current?.setRadius(Math.max(500, Math.min(200000, dist * 1000)));
    });

    edgeMarker.addListener('dragend', () => {
      const coords = extractLatLng(edgeMarker.position);
      if (!coords) return;
      const dist = estimateDistanceKm(cLat, cLng, coords.lat, coords.lng);
      const nextRadius = Math.max(0.5, Math.min(200, Number(dist.toFixed(2))));
      callbacksRef.current.onChangeRadius?.(nextRadius);
    });

    centerMarkerRef.current = centerMarker;
    edgeMarkerRef.current = edgeMarker;

    const bounds = previewCircleRef.current.getBounds();
    if (bounds) {
      map.fitBounds(bounds, 32);
    }
  }, [status, cLat, cLng, safeRadiusKm, isActive]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) return;
    setResolving(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        try {
          const address = await reverseGeocode(lat, lng);
          onChangeCenter?.({ lat, lng, address });
        } finally {
          setResolving(false);
        }
      },
      () => setResolving(false),
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="overflow-hidden rounded-sm border border-slate-200 bg-white">
      <div className="space-y-2 border-b border-slate-200 bg-white px-3.5 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPinMode('center')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-medium transition',
                pinMode === 'center'
                  ? 'border-rose-600 bg-rose-600 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              <CircleDot className="h-3.5 w-3.5" />
              Set Center Pin (Z)
            </button>
            <button
              type="button"
              onClick={() => setPinMode('edge')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-medium transition',
                pinMode === 'edge'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              )}
            >
              <Move className="h-3.5 w-3.5" />
              Set Boundary Pin (R)
            </button>
          </div>

          <button
            type="button"
            onClick={handleLocateMe}
            className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <LocateFixed className="h-3.5 w-3.5 text-rose-600" />
            My Location
          </button>
        </div>

        <PlaceSearchInput
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Search city or area to place zone center pin..."
          iconColorClass="text-rose-600"
          onPlaceSelect={({ address, lat, lng }) => {
            onChangeCenter?.({ lat, lng, address });
          }}
        />
      </div>

      <div className="relative">
        <div ref={containerRef} className={cn('w-full bg-slate-100', heightClass)} />

        {status === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/80 text-xs text-slate-600">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#ffb7c5]" />
            Loading zone map...
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white p-6 text-center text-xs text-rose-700">
            <AlertCircle className="h-5 w-5" />
            <p>{errorMsg}</p>
          </div>
        )}

        <div className="pointer-events-none absolute left-3 top-3 rounded-sm border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs">
          {resolving
            ? 'Updating zone coordinates...'
            : pinMode === 'center'
            ? 'Click map or drag Z pin to place zone center'
            : 'Click map or drag R pin to adjust zone radius'}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3.5 py-2 text-[11px] text-slate-600">
        <span>
          <strong className="text-rose-700">Z</strong> Center: {cLat.toFixed(5)}, {cLng.toFixed(5)}
        </span>
        <span>
          <strong className="text-slate-900">R</strong> Radius:{' '}
          <span className="font-semibold text-slate-900">{safeRadiusKm} km</span>
        </span>
      </div>
    </div>
  );
}
