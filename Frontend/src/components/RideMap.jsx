import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
} from 'lucide-react';
import {
  computeDrivingRoute,
  getGoogleMapsMapId,
  loadGoogleMaps,
  reverseGeocode,
} from '../lib/googleMaps.js';
import { cn } from '../lib/utils.js';
import { PlaceSearchInput } from './PlaceSearchInput.jsx';
import driverIconUrl from '../assets/pinkpath-driver-icon.jpg';

const DEFAULT_CENTER = { lat: 10.8551067, lng: 78.6717481 };

function parseCoord(val) {
  const num = Number(val);
  return Number.isFinite(num) && Math.abs(num) > 0.0001 ? num : null;
}

function createPinElement(label, variant, meta = null) {
  if (variant === 'driver') {
    const wrapper = document.createElement('div');
    wrapper.className = 'group relative flex cursor-pointer items-center justify-center';

    // Custom Tailwind hover label: Driver Name (line 1) + Role (line 2) + optional vehicle/distance
    const tooltip = document.createElement('div');
    tooltip.className =
      'pointer-events-none absolute bottom-full left-1/2 z-50 mb-2.5 -translate-x-1/2 translate-y-1 whitespace-nowrap rounded-sm border border-[#ffb7c5] bg-white px-2.5 py-1.5 text-left opacity-0 shadow-md transition-all duration-150 group-hover:translate-y-0 group-hover:opacity-100';

    const nameEl = document.createElement('p');
    nameEl.className = 'text-xs font-semibold leading-tight text-slate-900';
    nameEl.textContent = meta?.name || 'PinkPath Driver';
    tooltip.appendChild(nameEl);

    const roleEl = document.createElement('p');
    roleEl.className = 'mt-0.5 text-[10px] font-medium leading-tight text-rose-700';
    roleEl.textContent = meta?.role || 'Pink Auto Driver';
    tooltip.appendChild(roleEl);

    const extraParts = [];
    if (meta?.vehicleReg) extraParts.push(meta.vehicleReg);
    if (meta?.distanceKm !== null && meta?.distanceKm !== undefined) {
      extraParts.push(`${meta.distanceKm} km away`);
    }
    if (extraParts.length > 0) {
      const extraEl = document.createElement('p');
      extraEl.className = 'mt-0.5 font-mono text-[10px] leading-tight text-slate-500';
      extraEl.textContent = extraParts.join(' · ');
      tooltip.appendChild(extraEl);
    }

    const arrow = document.createElement('div');
    arrow.className =
      'absolute -bottom-1 left-1/2 h-2 w-2 -translate-x-1/2 rotate-45 border-b border-r border-[#ffb7c5] bg-white';
    tooltip.appendChild(arrow);

    const badge = document.createElement('div');
    badge.className =
      'flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border-2 border-[#ffb7c5] bg-white shadow-md ring-2 ring-white transition-transform duration-150 group-hover:scale-110';
    const img = document.createElement('img');
    img.src = driverIconUrl;
    img.alt = meta?.name || 'PinkPath Auto Driver';
    img.className = 'h-full w-full scale-[1.18] object-cover';
    badge.appendChild(img);

    wrapper.appendChild(tooltip);
    wrapper.appendChild(badge);
    return wrapper;
  }

  const el = document.createElement('div');
  el.className = cn(
    'flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-xs font-semibold text-white shadow-md',
    variant === 'pickup' ? 'bg-emerald-600 text-white' : 'bg-[#ffb7c5] text-slate-900'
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
 * Modern Google Maps component using:
 * - maps.importLibrary('maps' | 'marker')
 * - AdvancedMarkerElement (draggable pins, zero legacy google.maps.Marker warning)
 * - Routes API (New) polyline (zero legacy DirectionsService / DirectionsRenderer warning)
 */
export function RideMap({
  pickup,
  dropoff,
  drivers = [],
  driverOrigin = null,
  showDriverToPickupFirst = false,
  recordedPath = [],
  zones = [],
  interactive = false,
  onSelectPickup,
  onSelectDropoff,
  onSwap,
  onLocateMe,
  onRouteInfo,
  heightClass = 'h-72 sm:h-96',
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const libsRef = useRef({ maps: null, AdvancedMarkerElement: null });
  const pickupMarkerRef = useRef(null);
  const dropoffMarkerRef = useRef(null);
  const driverMarkersRef = useRef([]);
  const polylineRef = useRef(null);
  const driverLegLineRef = useRef(null);
  const recordedLineRef = useRef(null);
  const zoneCirclesRef = useRef([]);
  const pinModeRef = useRef('pickup');
  const callbacksRef = useRef({ onSelectPickup, onSelectDropoff, onRouteInfo });

  const [pinMode, setPinMode] = useState('pickup');
  const [mapSearch, setMapSearch] = useState('');
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [routeSummary, setRouteSummary] = useState(null);
  const [driverLegSummary, setDriverLegSummary] = useState(null);
  const [resolving, setResolving] = useState(false);

  useEffect(() => {
    callbacksRef.current = { onSelectPickup, onSelectDropoff, onRouteInfo };
  }, [onSelectPickup, onSelectDropoff, onRouteInfo]);

  useEffect(() => {
    pinModeRef.current = pinMode;
  }, [pinMode]);

  const pLat = parseCoord(pickup?.lat);
  const pLng = parseCoord(pickup?.lng);
  const dLat = parseCoord(dropoff?.lat);
  const dLng = parseCoord(dropoff?.lng);
  const drvLat = parseCoord(driverOrigin?.lat);
  const drvLng = parseCoord(driverOrigin?.lng);

  // Initialize map once using modern async importLibrary
  useEffect(() => {
    let active = true;
    let clickListener = null;

    (async () => {
      try {
        const maps = await loadGoogleMaps();
        const [{ Map: GoogleMap }, { AdvancedMarkerElement }] = await Promise.all([
          maps.importLibrary('maps'),
          maps.importLibrary('marker'),
        ]);

        if (!active || !containerRef.current) return;

        libsRef.current = { maps, AdvancedMarkerElement };

        const initialCenter =
          pLat !== null && pLng !== null ? { lat: pLat, lng: pLng } : DEFAULT_CENTER;

        const map = new GoogleMap(containerRef.current, {
          center: initialCenter,
          zoom: 13,
          mapId: getGoogleMapsMapId(),
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          gestureHandling: 'greedy',
        });

        mapRef.current = map;

        if (interactive) {
          clickListener = map.addListener('click', async (event) => {
            const coords = extractLatLng(event.latLng);
            if (!coords) return;
            setResolving(true);
            try {
              const address = await reverseGeocode(coords.lat, coords.lng);
              if (pinModeRef.current === 'pickup') {
                callbacksRef.current.onSelectPickup?.({ address, ...coords });
                setPinMode('dropoff');
              } else {
                callbacksRef.current.onSelectDropoff?.({ address, ...coords });
              }
            } finally {
              if (active) setResolving(false);
            }
          });
        }

        setStatus('ready');
      } catch (err) {
        if (!active) return;
        setError(err.message || 'Could not load Google Maps.');
        setStatus('error');
      }
    })();

    return () => {
      active = false;
      if (clickListener && window.google?.maps?.event) {
        window.google.maps.event.removeListener(clickListener);
      }
      if (pickupMarkerRef.current) pickupMarkerRef.current.map = null;
      if (dropoffMarkerRef.current) dropoffMarkerRef.current.map = null;
      for (const m of driverMarkersRef.current) m.map = null;
      polylineRef.current?.setMap(null);
      driverLegLineRef.current?.setMap(null);
      recordedLineRef.current?.setMap(null);
    };
    // Initialize map instance once per interactive mode
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactive]);

  // Sync AdvancedMarkerElement pins and Routes API polyline
  useEffect(() => {
    const { maps, AdvancedMarkerElement } = libsRef.current;
    const map = mapRef.current;
    if (status !== 'ready' || !map || !maps || !AdvancedMarkerElement) return undefined;

    let cancelled = false;
    const hasPickup = pLat !== null && pLng !== null;
    const hasDropoff = dLat !== null && dLng !== null;

    if (pickupMarkerRef.current) {
      pickupMarkerRef.current.map = null;
      pickupMarkerRef.current = null;
    }
    if (dropoffMarkerRef.current) {
      dropoffMarkerRef.current.map = null;
      dropoffMarkerRef.current = null;
    }
    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }
    if (driverLegLineRef.current) {
      driverLegLineRef.current.setMap(null);
      driverLegLineRef.current = null;
    }

    const bounds = new maps.LatLngBounds();

    if (hasPickup) {
      const pos = { lat: pLat, lng: pLng };
      const marker = new AdvancedMarkerElement({
        map,
        position: pos,
        content: createPinElement('P', 'pickup'),
        gmpDraggable: interactive,
        title: interactive ? 'Drag to adjust pickup' : pickup?.address || 'Pickup',
      });
      if (interactive) {
        marker.addListener('dragend', async () => {
          const coords = extractLatLng(marker.position);
          if (!coords) return;
          setResolving(true);
          try {
            const address = await reverseGeocode(coords.lat, coords.lng);
            callbacksRef.current.onSelectPickup?.({ address, ...coords });
          } finally {
            setResolving(false);
          }
        });
      }
      pickupMarkerRef.current = marker;
      bounds.extend(pos);
    }

    if (hasDropoff) {
      const pos = { lat: dLat, lng: dLng };
      const marker = new AdvancedMarkerElement({
        map,
        position: pos,
        content: createPinElement('D', 'dropoff'),
        gmpDraggable: interactive,
        title: interactive ? 'Drag to adjust drop' : dropoff?.address || 'Dropoff',
      });
      if (interactive) {
        marker.addListener('dragend', async () => {
          const coords = extractLatLng(marker.position);
          if (!coords) return;
          setResolving(true);
          try {
            const address = await reverseGeocode(coords.lat, coords.lng);
            callbacksRef.current.onSelectDropoff?.({ address, ...coords });
          } finally {
            setResolving(false);
          }
        });
      }
      dropoffMarkerRef.current = marker;
      bounds.extend(pos);
    }

    const hasDriverOrigin = showDriverToPickupFirst && drvLat !== null && drvLng !== null;

    if (hasDriverOrigin && hasPickup) {
      // Two-leg driver view:
      // Leg 1 (PRIMARY highlighted emerald route): Shortest road route Driver Current -> Pickup
      // Leg 2 (Secondary preview rose route): Pickup -> Dropoff
      const legBounds = new maps.LatLngBounds();
      legBounds.extend({ lat: drvLat, lng: drvLng });
      legBounds.extend({ lat: pLat, lng: pLng });
      if (hasDropoff) legBounds.extend({ lat: dLat, lng: dLng });
      map.fitBounds(legBounds, 55);

      const tasks = [
        computeDrivingRoute({ lat: drvLat, lng: drvLng }, { lat: pLat, lng: pLng }),
        hasDropoff
          ? computeDrivingRoute({ lat: pLat, lng: pLng }, { lat: dLat, lng: dLng })
          : Promise.resolve(null),
      ];

      Promise.all(tasks).then(([toPickupRoute, tripRoute]) => {
        if (cancelled || !mapRef.current) return;
        if (driverLegLineRef.current) {
          driverLegLineRef.current.setMap(null);
          driverLegLineRef.current = null;
        }
        if (polylineRef.current) {
          polylineRef.current.setMap(null);
          polylineRef.current = null;
        }

        const fit = new maps.LatLngBounds();
        fit.extend({ lat: drvLat, lng: drvLng });
        fit.extend({ lat: pLat, lng: pLng });

        // Primary Leg 1: Driver -> Pickup (bold emerald road route)
        if (toPickupRoute?.path?.length >= 2) {
          driverLegLineRef.current = new maps.Polyline({
            path: toPickupRoute.path,
            geodesic: true,
            strokeColor: '#059669',
            strokeOpacity: 0.98,
            strokeWeight: 6,
            zIndex: 25,
            map,
          });
          toPickupRoute.path.forEach((pt) => fit.extend(pt));
          setDriverLegSummary({
            distanceKm: toPickupRoute.distanceKm,
            distanceText: toPickupRoute.distanceText,
            durationText: toPickupRoute.durationText,
          });
        } else {
          driverLegLineRef.current = new maps.Polyline({
            path: [
              { lat: drvLat, lng: drvLng },
              { lat: pLat, lng: pLng },
            ],
            geodesic: true,
            strokeOpacity: 0,
            icons: [
              {
                icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.85, scale: 3, strokeColor: '#059669' },
                offset: '0',
                repeat: '10px',
              },
            ],
            zIndex: 25,
            map,
          });
          setDriverLegSummary(null);
        }

        // Secondary Leg 2: Pickup -> Dropoff (softer rose road route)
        if (tripRoute?.path?.length >= 2) {
          polylineRef.current = new maps.Polyline({
            path: tripRoute.path,
            geodesic: true,
            strokeColor: '#e8829a',
            strokeOpacity: 0.65,
            strokeWeight: 4,
            zIndex: 10,
            map,
          });
          tripRoute.path.forEach((pt) => fit.extend(pt));
          const summary = {
            distanceKm: tripRoute.distanceKm,
            distanceText: tripRoute.distanceText,
            durationText: tripRoute.durationText,
          };
          setRouteSummary(summary);
          callbacksRef.current.onRouteInfo?.(summary);
        } else {
          setRouteSummary(null);
        }

        map.fitBounds(fit, 55);
      });
    } else if (hasPickup && hasDropoff) {
      map.fitBounds(bounds, 55);

      computeDrivingRoute({ lat: pLat, lng: pLng }, { lat: dLat, lng: dLng }).then((route) => {
        if (cancelled || !mapRef.current) return;
        setDriverLegSummary(null);
        if (polylineRef.current) {
          polylineRef.current.setMap(null);
          polylineRef.current = null;
        }

        if (route?.path?.length >= 2) {
          polylineRef.current = new maps.Polyline({
            path: route.path,
            geodesic: true,
            strokeColor: '#e8829a',
            strokeOpacity: 0.95,
            strokeWeight: 5,
            map,
          });
          // Fit map bounds around the real curved road path
          const routeBounds = new maps.LatLngBounds();
          routeBounds.extend({ lat: pLat, lng: pLng });
          routeBounds.extend({ lat: dLat, lng: dLng });
          for (const pt of route.path) {
            routeBounds.extend(pt);
          }
          map.fitBounds(routeBounds, 55);

          const summary = {
            distanceKm: route.distanceKm,
            distanceText: route.distanceText,
            durationText: route.durationText,
          };
          setRouteSummary(summary);
          callbacksRef.current.onRouteInfo?.(summary);
        } else {
          // Subtle dashed fallback only if both backend proxy and direct OSRM are offline
          polylineRef.current = new maps.Polyline({
            path: [
              { lat: pLat, lng: pLng },
              { lat: dLat, lng: dLng },
            ],
            geodesic: true,
            strokeOpacity: 0,
            icons: [
              {
                icon: { path: 'M 0,-1 0,1', strokeOpacity: 0.8, scale: 3, strokeColor: '#e8829a' },
                offset: '0',
                repeat: '12px',
              },
            ],
            map,
          });
          setRouteSummary(null);
          callbacksRef.current.onRouteInfo?.(null);
        }
      });
    } else if (hasPickup) {
      map.setCenter({ lat: pLat, lng: pLng });
      map.setZoom(14);
    } else if (hasDropoff) {
      map.setCenter({ lat: dLat, lng: dLng });
      map.setZoom(14);
    }

    return () => {
      cancelled = true;
    };
    // Depend only on numeric coordinates so address reverse-geocoding never cancels an active route fetch
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, interactive, showDriverToPickupFirst, pLat, pLng, dLat, dLng, drvLat, drvLng]);

  // Sync live online driver markers separately so movement never redraws the road route
  useEffect(() => {
    const { maps, AdvancedMarkerElement } = libsRef.current;
    const map = mapRef.current;
    if (status !== 'ready' || !map || !maps || !AdvancedMarkerElement) return undefined;

    const validDrivers = (Array.isArray(drivers) ? drivers : []).filter(
      (d) => parseCoord(d?.lat) !== null && parseCoord(d?.lng) !== null
    );

    const createdMarkers = [];
    const bounds = new maps.LatLngBounds();

    // Group nearly identical coordinates so stacked drivers remain individually visible & hoverable
    const coordCounts = new Map();
    for (const d of validDrivers) {
      const key = `${Number(d.lat).toFixed(4)},${Number(d.lng).toFixed(4)}`;
      coordCounts.set(key, (coordCounts.get(key) || 0) + 1);
    }
    const coordSeen = new Map();

    for (const d of validDrivers) {
      const baseLat = Number(d.lat);
      const baseLng = Number(d.lng);
      const key = `${baseLat.toFixed(4)},${baseLng.toFixed(4)}`;
      const totalAtSpot = coordCounts.get(key) || 1;
      const idxAtSpot = coordSeen.get(key) || 0;
      coordSeen.set(key, idxAtSpot + 1);

      let displayLat = baseLat;
      let displayLng = baseLng;
      if (totalAtSpot > 1) {
        const angle = (2 * Math.PI * idxAtSpot) / totalAtSpot;
        const radius = 0.00045;
        displayLat = baseLat + Math.sin(angle) * radius;
        displayLng = baseLng + Math.cos(angle) * radius;
      }

      const pos = { lat: displayLat, lng: displayLng };
      const pinContent = createPinElement('A', 'driver', {
        name: d.fullName || 'PinkPath Driver',
        role: d.role || 'Driver · Pink Auto',
        vehicleReg: d.vehicle?.registrationNumber || '',
        distanceKm: d.distanceKm,
      });

      const marker = new AdvancedMarkerElement({
        map,
        position: pos,
        content: pinContent,
        zIndex: 10 + idxAtSpot,
      });
      pinContent.addEventListener('mouseenter', () => {
        marker.zIndex = 999;
      });
      pinContent.addEventListener('mouseleave', () => {
        marker.zIndex = 10 + idxAtSpot;
      });
      createdMarkers.push(marker);
      bounds.extend(pos);
    }

    driverMarkersRef.current = createdMarkers;

    // In fleet-only view (no pickup/dropoff), fit map to live drivers
    if (pLat === null && dLat === null && validDrivers.length > 0) {
      if (validDrivers.length === 1) {
        map.setCenter({ lat: Number(validDrivers[0].lat), lng: Number(validDrivers[0].lng) });
        map.setZoom(14);
      } else {
        map.fitBounds(bounds, 60);
      }
    }

    return () => {
      createdMarkers.forEach((marker) => {
        marker.map = null;
      });
    };
  }, [status, drivers, pLat, dLat]);

  // Draw saved GPS breadcrumb trail (for completed/tracked rides)
  useEffect(() => {
    const { maps } = libsRef.current;
    const map = mapRef.current;
    if (status !== 'ready' || !map || !maps) return;

    if (recordedLineRef.current) {
      recordedLineRef.current.setMap(null);
      recordedLineRef.current = null;
    }

    const validPath = (Array.isArray(recordedPath) ? recordedPath : [])
      .filter((pt) => parseCoord(pt?.lat) !== null && parseCoord(pt?.lng) !== null)
      .map((pt) => ({ lat: Number(pt.lat), lng: Number(pt.lng) }));

    if (validPath.length >= 2) {
      recordedLineRef.current = new maps.Polyline({
        path: validPath,
        geodesic: true,
        strokeColor: '#059669',
        strokeOpacity: 0.9,
        strokeWeight: 4,
        map,
      });
    }
  }, [status, recordedPath]);

  // Draw PinkPath service zone geofence circles
  useEffect(() => {
    const { maps } = libsRef.current;
    const map = mapRef.current;
    if (status !== 'ready' || !map || !maps) return undefined;

    for (const circle of zoneCirclesRef.current) {
      circle.setMap(null);
    }
    zoneCirclesRef.current = [];

    const validZones = (Array.isArray(zones) ? zones : []).filter(
      (z) =>
        parseCoord(z?.centerLat) !== null &&
        parseCoord(z?.centerLng) !== null &&
        Number(z?.radiusKm) > 0
    );

    const createdCircles = validZones.map((z) => {
      const isActive = z.isActive !== false;
      return new maps.Circle({
        map,
        center: { lat: Number(z.centerLat), lng: Number(z.centerLng) },
        radius: Number(z.radiusKm) * 1000,
        strokeColor: isActive ? '#e11d48' : '#94a3b8',
        strokeOpacity: isActive ? 0.55 : 0.45,
        strokeWeight: isActive ? 2 : 1,
        fillColor: isActive ? '#ffb7c5' : '#cbd5e1',
        fillOpacity: isActive ? 0.14 : 0.1,
        clickable: false,
      });
    });

    zoneCirclesRef.current = createdCircles;

    return () => {
      for (const circle of createdCircles) {
        circle.setMap(null);
      }
      zoneCirclesRef.current = [];
    };
  }, [status, zones]);

  return (
    <div className="overflow-hidden rounded-sm border border-slate-200 bg-white">
      {interactive && (
        <div className="space-y-2 border-b border-slate-200 bg-white px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPinMode('pickup')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-medium transition',
                  pinMode === 'pickup'
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                <MapPin className="h-3.5 w-3.5" />
                Pin Pickup
              </button>
              <button
                type="button"
                onClick={() => setPinMode('dropoff')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-medium transition',
                  pinMode === 'dropoff'
                    ? 'border-[#ffb7c5] bg-[#ffb7c5] text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                )}
              >
                <Navigation className="h-3.5 w-3.5" />
                Pin Drop
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {onSwap && (
                <button
                  type="button"
                  onClick={onSwap}
                  title="Swap pickup and drop"
                  className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
                >
                  <ArrowUpDown className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Swap</span>
                </button>
              )}
              {onLocateMe && (
                <button
                  type="button"
                  onClick={onLocateMe}
                  title="Use my current location"
                  className="inline-flex items-center gap-1 rounded-sm border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">My Location</span>
                </button>
              )}
            </div>
          </div>

          <PlaceSearchInput
            value={mapSearch}
            onChange={setMapSearch}
            onPlaceSelect={(place) => {
              if (pinMode === 'pickup') {
                callbacksRef.current.onSelectPickup?.(place);
                setPinMode('dropoff');
              } else {
                callbacksRef.current.onSelectDropoff?.(place);
              }
              setMapSearch('');
            }}
            placeholder={
              pinMode === 'pickup'
                ? 'Search pickup location to pin on map...'
                : 'Search drop location to pin on map...'
            }
            iconColorClass={pinMode === 'pickup' ? 'text-emerald-600' : 'text-rose-600'}
            className={cn(
              'rounded-sm bg-slate-50/60 py-1.5 text-xs',
              pinMode === 'pickup'
                ? 'focus:border-emerald-400 focus:ring-emerald-100'
                : 'focus:border-rose-400 focus:ring-rose-100'
            )}
          />
        </div>
      )}

      <div className="relative">
        <div ref={containerRef} className={cn('w-full bg-slate-100', heightClass)} />

        {interactive && status === 'ready' && (
          <div className="pointer-events-none absolute left-2.5 top-2.5 inline-flex items-center gap-1.5 rounded-sm border border-slate-200 bg-white/95 px-2.5 py-1 text-[11px] font-medium text-slate-700 shadow-xs">
            {resolving ? (
              <>
                <Loader2 className="h-3 w-3 animate-spin text-rose-600" />
                Finding address...
              </>
            ) : (
              <>
                <span
                  className={cn(
                    'h-2 w-2 rounded-full',
                    pinMode === 'pickup' ? 'bg-emerald-500' : 'bg-rose-500'
                  )}
                />
                Click map or drag pin to set {pinMode === 'pickup' ? 'pickup' : 'drop'}
              </>
            )}
          </div>
        )}

        {status === 'loading' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-50/90 text-xs font-medium text-slate-600">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-rose-600" />
            Loading map...
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-50 p-4 text-center">
            <AlertCircle className="h-6 w-6 text-rose-500" />
            <p className="max-w-sm text-xs font-medium text-slate-700">{error}</p>
            <p className="text-[11px] text-slate-500">
              You can still type addresses or tap a quick location below.
            </p>
          </div>
        )}
      </div>

      {(driverLegSummary || routeSummary) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-slate-100 bg-white px-4 py-2.5 text-xs">
          {driverLegSummary && (
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />
              <span className="font-medium text-slate-700">
                1. To Pickup:{' '}
                <span className="font-semibold text-emerald-700">
                  {driverLegSummary.distanceText} ({driverLegSummary.durationText})
                </span>
              </span>
            </div>
          )}
          {routeSummary && (
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#ffb7c5]" />
              <span className="font-medium text-slate-700">
                {driverLegSummary ? '2. Pickup → Drop: ' : 'Route: '}
                <span className="font-semibold text-rose-700">
                  {routeSummary.distanceText} ({routeSummary.durationText})
                </span>
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
