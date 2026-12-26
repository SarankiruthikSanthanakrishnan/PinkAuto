let mapsPromise = null;
let routesUnavailable = false;

export function getGoogleMapsApiKey() {
  return (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
}

export function getGoogleMapsMapId() {
  return (import.meta.env.VITE_GOOGLE_MAPS_MAP_ID || 'DEMO_MAP_ID').trim();
}

export function loadGoogleMaps() {
  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) {
    return Promise.reject(
      new Error('Google Maps API key is not configured (VITE_GOOGLE_MAPS_API_KEY).')
    );
  }

  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Maps can only load in a browser environment.'));
  }

  if (window.google?.maps?.importLibrary) {
    return Promise.resolve(window.google.maps);
  }

  if (mapsPromise) {
    return mapsPromise;
  }

  mapsPromise = new Promise((resolve, reject) => {
    const waitForMaps = (attemptsLeft = 60) => {
      if (window.google?.maps?.importLibrary) {
        resolve(window.google.maps);
        return;
      }
      if (attemptsLeft <= 0) {
        mapsPromise = null;
        reject(new Error('Google Maps failed to initialize.'));
        return;
      }
      setTimeout(() => waitForMaps(attemptsLeft - 1), 100);
    };

    const existingScript = document.querySelector('script[data-google-maps-loader="true"]');
    if (existingScript) {
      waitForMaps();
      return;
    }

    const callbackName = '__pinkpathInitGoogleMaps';
    let settled = false;

    const finishResolve = () => {
      if (settled) return;
      if (window.google?.maps?.importLibrary) {
        settled = true;
        delete window[callbackName];
        resolve(window.google.maps);
      }
    };

    const finishReject = (message) => {
      if (settled) return;
      settled = true;
      delete window[callbackName];
      mapsPromise = null;
      reject(new Error(message));
    };

    window[callbackName] = () => {
      finishResolve();
      if (!settled) waitForMaps();
    };

    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&loading=async&v=weekly&callback=${callbackName}`;
    script.async = true;
    script.defer = true;
    script.dataset.googleMapsLoader = 'true';

    script.onload = () => {
      // Fallback in case the callback has not fired yet
      if (!settled) {
        waitForMaps();
      }
    };

    script.onerror = () => {
      finishReject('Unable to load Google Maps. Check your API key and network access.');
    };

    document.head.appendChild(script);
  });

  return mapsPromise;
}

const PLUS_CODE_RE = /^[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,4}\s*,?\s*/i;

export function stripPlusCode(address) {
  if (!address || typeof address !== 'string') return '';
  return address
    .trim()
    .replace(PLUS_CODE_RE, '')
    .replace(/,\s*India\s*$/i, '')
    .replace(/^,\s*/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getComponent(components, ...types) {
  if (!Array.isArray(components)) return '';
  for (const type of types) {
    const found = components.find((c) => Array.isArray(c.types) && c.types.includes(type));
    if (found?.long_name || found?.longText) {
      return (found.long_name || found.longText).trim();
    }
  }
  return '';
}

function uniqueParts(parts) {
  const seen = new Set();
  const out = [];
  for (const raw of parts) {
    const val = String(raw || '').trim();
    if (!val || PLUS_CODE_RE.test(val)) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(val);
  }
  return out;
}

/**
 * Formats Google Geocoder or Place address_components into clean Address 1, 2, 3 lines
 * without Plus Codes (e.g. VM3C+FW6).
 */
export function buildStructuredAddressFromComponents(components, fallbackFormatted = '') {
  const premise = getComponent(components, 'premise', 'subpremise', 'point_of_interest', 'establishment');
  const streetNumber = getComponent(components, 'street_number');
  const route = getComponent(components, 'route');

  const line1 = uniqueParts([
    premise,
    [streetNumber, route].filter(Boolean).join(' '),
  ]).join(', ');

  const sub3 = getComponent(components, 'sublocality_level_3');
  const sub2 = getComponent(components, 'sublocality_level_2', 'neighborhood');
  const sub1 = getComponent(components, 'sublocality_level_1', 'sublocality');
  const line2 = uniqueParts([sub3, sub2, sub1]).join(', ');

  const city = getComponent(components, 'locality', 'administrative_area_level_3', 'administrative_area_level_2');
  const state = getComponent(components, 'administrative_area_level_1');
  const pin = getComponent(components, 'postal_code');
  const cityStatePin = [city, [state, pin].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const line3 = cityStatePin;

  const combined = uniqueParts([line1, line2, line3]).join(', ');
  if (combined) {
    return combined;
  }

  return stripPlusCode(fallbackFormatted);
}

function pickBestGeocodeResult(results) {
  if (!Array.isArray(results) || results.length === 0) return null;
  const preferredTypes = [
    'street_address',
    'premise',
    'establishment',
    'point_of_interest',
    'route',
    'sublocality_level_2',
    'sublocality_level_1',
    'sublocality',
    'neighborhood',
    'locality',
  ];

  // Prefer results that are NOT pure plus_code entries
  const nonPlus = results.filter((r) => !(Array.isArray(r.types) && r.types.includes('plus_code')));
  const pool = nonPlus.length > 0 ? nonPlus : results;

  for (const type of preferredTypes) {
    const match = pool.find((r) => Array.isArray(r.types) && r.types.includes(type));
    if (match) return match;
  }
  return pool[0];
}

export async function reverseGeocode(lat, lng) {
  const maps = await loadGoogleMaps();
  const { Geocoder } = await maps.importLibrary('geocoding');
  const geocoder = new Geocoder();
  return new Promise((resolve) => {
    geocoder.geocode({ location: { lat: Number(lat), lng: Number(lng) } }, (results, status) => {
      if (status === 'OK' && Array.isArray(results) && results.length > 0) {
        const best = pickBestGeocodeResult(results);
        const clean = buildStructuredAddressFromComponents(
          best?.address_components,
          best?.formatted_address || results[0]?.formatted_address || ''
        );
        if (clean) {
          resolve(clean);
          return;
        }
      }
      resolve(`${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`);
    });
  });
}

function decodeEncodedPolyline(encoded) {
  const path = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let result = 0;
    let shift = 0;
    let byte;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lat += result & 1 ? ~(result >> 1) : result >> 1;

    result = 0;
    shift = 0;
    do {
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);
    lng += result & 1 ? ~(result >> 1) : result >> 1;

    path.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return path;
}

function formatDurationSeconds(seconds) {
  const totalMins = Math.max(1, Math.round(seconds / 60));
  if (totalMins < 60) return `${totalMins} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

/**
 * Computes a real road-following driving route with 3-tier reliability:
 * 1. Backend OSRM road-routing proxy (/api/v1/pricing/route) — instant, zero 403 errors, no extra API key.
 * 2. Direct browser OSRM fallback (router.project-osrm.org, CORS: *).
 * 3. Optional Google Routes API (New) if VITE_USE_GOOGLE_ROUTES=true.
 */
export async function computeDrivingRoute(origin, destination) {
  const fromLat = Number(origin.lat);
  const fromLng = Number(origin.lng);
  const toLat = Number(destination.lat);
  const toLng = Number(destination.lng);

  if (![fromLat, fromLng, toLat, toLng].every(Number.isFinite)) {
    return null;
  }

  // 1. Optional Google Routes API (only if explicitly enabled via env)
  const useGoogleRoutes = String(import.meta.env.VITE_USE_GOOGLE_ROUTES || '').toLowerCase() === 'true';
  const apiKey = getGoogleMapsApiKey();
  if (useGoogleRoutes && apiKey && !routesUnavailable) {
    try {
      const response = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
        },
        body: JSON.stringify({
          origin: { location: { latLng: { latitude: fromLat, longitude: fromLng } } },
          destination: { location: { latLng: { latitude: toLat, longitude: toLng } } },
          travelMode: 'DRIVE',
          routingPreference: 'TRAFFIC_AWARE',
        }),
      });
      if (response.ok) {
        const data = await response.json();
        const route = data?.routes?.[0];
        const encoded = route?.polyline?.encodedPolyline;
        if (route && encoded) {
          const meters = Number(route.distanceMeters || 0);
          const distanceKm = Number((meters / 1000).toFixed(2));
          const seconds = Number(String(route.duration || '0s').replace('s', '')) || 0;
          return {
            path: decodeEncodedPolyline(encoded),
            distanceKm,
            distanceText: distanceKm >= 1 ? `${distanceKm.toFixed(1)} km` : `${meters} m`,
            durationText: formatDurationSeconds(seconds),
            source: 'google',
          };
        }
      } else if (response.status === 403 || response.status === 404) {
        routesUnavailable = true;
      }
    } catch {
      // fall through to OSRM
    }
  }

  // 2. Backend OSRM road-routing proxy
  try {
    const apiBase = import.meta.env.VITE_API_URL || '/api/v1';
    const qs = new URLSearchParams({
      fromLat: String(fromLat),
      fromLng: String(fromLng),
      toLat: String(toLat),
      toLng: String(toLng),
    });
    const res = await fetch(`${apiBase}/pricing/route?${qs.toString()}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.path) && data.path.length >= 2) {
        return {
          path: data.path,
          distanceKm: Number(data.distanceKm),
          distanceText: data.distanceText || `${Number(data.distanceKm).toFixed(1)} km`,
          durationText: data.durationText || '—',
          source: 'osrm-proxy',
        };
      }
    }
  } catch {
    // fall through to direct browser OSRM
  }

  // 3. Direct browser OSRM fallback (router.project-osrm.org supports CORS: *)
  try {
    const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}?overview=full&geometries=geojson`;
    const res = await fetch(osrmUrl);
    if (res.ok) {
      const data = await res.json();
      const route = data?.routes?.[0];
      const coords = route?.geometry?.coordinates;
      if (route && Array.isArray(coords) && coords.length >= 2) {
        const path = coords.map(([lng, lat]) => ({
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
        }));
        const distanceKm = Number((Number(route.distance || 0) / 1000).toFixed(2));
        const seconds = Number(route.duration || 0);
        return {
          path,
          distanceKm,
          distanceText: distanceKm >= 1 ? `${distanceKm.toFixed(1)} km` : `${Math.round(distanceKm * 1000)} m`,
          durationText: formatDurationSeconds(seconds),
          source: 'osrm-direct',
        };
      }
    }
  } catch {
    // fall through
  }

  return null;
}
