import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { API_BASE, getStoredToken } from '../lib/api.js';
import { useAuth } from './AuthContext.jsx';

const RealtimeContext = createContext({
  connected: false,
  lastEvent: null,
  subscribe: () => () => {},
});

const EVENT_NAMES = [
  'ride:created',
  'ride:updated',
  'sos:created',
  'sos:updated',
  'driver:updated',
  'driver:location',
  'vehicle:updated',
  'face:updated',
  'pricing:updated',
  'user:updated',
];

export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const listenersRef = useRef(new Set());

  const userId = user?.id ?? null;
  const userType = user?.userType ?? 'guest';

  useEffect(() => {
    const token = getStoredToken();
    const params = token ? `?token=${encodeURIComponent(token)}` : '';
    const source = new EventSource(`${API_BASE}/events${params}`, {
      withCredentials: true,
    });

    const handleConnected = () => {
      setConnected(true);
    };

    const handleError = () => {
      setConnected(false);
    };

    const handleDomainEvent = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        setLastEvent(parsed);
        for (const fn of listenersRef.current) {
          fn(parsed);
        }
      } catch {
        // ignore malformed event payloads
      }
    };

    source.addEventListener('connected', handleConnected);
    source.onopen = handleConnected;
    source.onerror = handleError;
    for (const name of EVENT_NAMES) {
      source.addEventListener(name, handleDomainEvent);
    }

    return () => {
      source.removeEventListener('connected', handleConnected);
      for (const name of EVENT_NAMES) {
        source.removeEventListener(name, handleDomainEvent);
      }
      source.close();
      setConnected(false);
    };
  }, [userId, userType]);

  const subscribe = useCallback((handler) => {
    listenersRef.current.add(handler);
    return () => {
      listenersRef.current.delete(handler);
    };
  }, []);

  return (
    <RealtimeContext.Provider value={{ connected, lastEvent, subscribe }}>
      {children}
    </RealtimeContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRealtime() {
  return useContext(RealtimeContext);
}

// eslint-disable-next-line react-refresh/only-export-components
export function useRealtimeEvent(eventTypes, callback) {
  const { subscribe } = useRealtime();
  const callbackRef = useRef(callback);
  const typesKey = Array.isArray(eventTypes) ? eventTypes.join('|') : eventTypes;

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    const allowed = new Set(typesKey.split('|').filter(Boolean));
    return subscribe((event) => {
      if (allowed.has('*') || allowed.has(event.type)) {
        callbackRef.current?.(event);
      }
    });
  }, [subscribe, typesKey]);
}
