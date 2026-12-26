import { useEffect, useRef, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import {
  buildStructuredAddressFromComponents,
  loadGoogleMaps,
  stripPlusCode,
} from '../lib/googleMaps.js';
import { cn } from '../lib/utils.js';

/**
 * Modern Places API (New) search bar using AutocompleteSuggestion + Place.fetchFields.
 * Styled purely with Tailwind CSS and rounded-sm border radius.
 */
export function PlaceSearchInput({
  value,
  onChange,
  onPlaceSelect,
  placeholder,
  required = false,
  className = '',
  iconColorClass = 'text-slate-400',
}) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);

  const containerRef = useRef(null);
  const placesLibRef = useRef(null);
  const skipNextFetchRef = useRef(false);
  const apiDisabledRef = useRef(false);

  useEffect(() => {
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return undefined;
    }

    const query = (value || '').trim();
    if (query.length < 3 || apiDisabledRef.current || !open) {
      return undefined;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        if (!placesLibRef.current) {
          const maps = await loadGoogleMaps();
          placesLibRef.current = await maps.importLibrary('places');
        }
        const { AutocompleteSuggestion } = placesLibRef.current;
        if (!AutocompleteSuggestion?.fetchAutocompleteSuggestions) {
          apiDisabledRef.current = true;
          return;
        }
        const result = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: query,
          includedRegionCodes: ['in'],
        });
        if (!cancelled) {
          setSuggestions(Array.isArray(result?.suggestions) ? result.suggestions.slice(0, 5) : []);
        }
      } catch {
        // Gracefully remain a standard text search bar if Places API (New) isn't enabled
        if (!cancelled) {
          setSuggestions([]);
          apiDisabledRef.current = true;
        }
      } finally {
        if (!cancelled) setSearching(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, open]);

  const handleSelect = async (suggestion) => {
    const prediction = suggestion?.placePrediction;
    if (!prediction) return;

    const fallbackText = prediction.text?.text || '';
    skipNextFetchRef.current = true;
    setOpen(false);
    setSuggestions([]);
    onChange(fallbackText);

    try {
      const place = prediction.toPlace();
      await place.fetchFields({
        fields: ['displayName', 'formattedAddress', 'addressComponents', 'location'],
      });
      const loc = place?.location;
      if (!loc) return;

      const structured = buildStructuredAddressFromComponents(
        place.addressComponents,
        place.formattedAddress || fallbackText
      );
      const displayName = (place.displayName || '').trim();
      const cleanedFallback = stripPlusCode(place.formattedAddress || fallbackText);
      let address = structured || cleanedFallback || fallbackText;
      if (
        displayName &&
        !address.toLowerCase().startsWith(displayName.toLowerCase()) &&
        !address.toLowerCase().includes(displayName.toLowerCase())
      ) {
        address = `${displayName}, ${address}`;
      }
      skipNextFetchRef.current = true;
      onPlaceSelect?.({
        address,
        lat: Number(loc.lat().toFixed(6)),
        lng: Number(loc.lng().toFixed(6)),
      });
    } catch {
      // Keep text value if detail fetch fails
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <Search
        className={cn(
          'pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2',
          iconColorClass
        )}
      />

      <input
        type="text"
        required={required}
        value={value}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        placeholder={placeholder}
        className={cn(
          'w-full rounded-sm border border-slate-200 bg-slate-50/70 py-2.5 pl-9 pr-9 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-rose-400 focus:bg-white focus:ring-2 focus:ring-rose-100',
          className
        )}
        autoComplete="off"
      />

      {searching ? (
        <Loader2 className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" />
      ) : value ? (
        <button
          type="button"
          onClick={() => {
            onChange('');
            setSuggestions([]);
          }}
          aria-label="Clear search"
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-slate-400 transition hover:bg-slate-200/70 hover:text-slate-700"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      ) : null}

      {open && suggestions.length > 0 && (
        <ul className="absolute z-30 mt-1 w-full overflow-hidden rounded-sm border border-slate-200 bg-white shadow-lg">
          {suggestions.map((suggestion, idx) => {
            const pred = suggestion.placePrediction;
            const mainText = pred?.mainText?.text || pred?.text?.text || '';
            const secondaryText = pred?.secondaryText?.text || '';
            return (
              <li key={pred?.placeId || idx}>
                <button
                  type="button"
                  onClick={() => handleSelect(suggestion)}
                  className="flex w-full items-start gap-2.5 border-b border-slate-100 px-3 py-2.5 text-left transition last:border-b-0 hover:bg-rose-50"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-500" />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">{mainText}</p>
                    {secondaryText && (
                      <p className="truncate text-[11px] text-slate-500">{secondaryText}</p>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
