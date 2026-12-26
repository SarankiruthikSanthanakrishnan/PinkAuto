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
  'settlement:updated',
  'invoice:generated',
  'feedback:updated',
  'zones:updated',
  'user:updated',
];

export function RealtimeProvider({ children }) {
  const { user } = useAuth();
  const [connected, setConnected] = useState(false);
  const [lastEvent, setLastEvent] = useState(null);
  const listenersRef = useRef(new Set());
  const wasDisconnectedRef = useRef(false);

  const userId = user?.id ?? null;
  const userType = user?.userType ?? 'guest';

  const dispatchEvent = useCallback((parsed) => {
    setLastEvent(parsed);
    for (const fn of listenersRef.current) {
      fn(parsed);
    }
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    const params = token ? `?token=${encodeURIComponent(token)}` : '';
    const source = new EventSource(`${API_BASE}/events${params}`, {
      withCredentials: true,
    });

    const handleConnected = () => {
      setConnected(true);
      if (wasDisconnectedRef.current) {
        wasDisconnectedRef.current = false;
        dispatchEvent({
          type: 'system:reconnected',
          payload: {},
          timestamp: new Date().toISOString(),
        });
      }
    };

    const handleError = () => {
      setConnected(false);
      wasDisconnectedRef.current = true;
    };

    const handleDomainEvent = (event) => {
      try {
        const parsed = JSON.parse(event.data);
        if (parsed && parsed.type) {
          dispatchEvent(parsed);
        }
      } catch {
        // ignore malformed event payloads
      }
    };

    source.addEventListener('connected', handleConnected);
    source.onopen = handleConnected;
    source.onerror = handleError;
    // Receive ALL unnamed SSE events emitted by backend automatically
    source.onmessage = handleDomainEvent;
    // Also listen for named events for backwards compatibility with older server processes
    for (const name of EVENT_NAMES) {
      source.addEventListener(name, handleDomainEvent);
    }

    // Auto-refresh stale views when returning to the browser tab or coming back online
    const handleFocusOrOnline = () => {
      if (document.visibilityState === 'visible') {
        dispatchEvent({
          type: 'system:reconnected',
          payload: { reason: 'focus' },
          timestamp: new Date().toISOString(),
        });
      }
    };
    window.addEventListener('focus', handleFocusOrOnline);
    window.addEventListener('online', handleFocusOrOnline);
    document.addEventListener('visibilitychange', handleFocusOrOnline);

    return () => {
      source.removeEventListener('connected', handleConnected);
      source.onmessage = null;
      for (const name of EVENT_NAMES) {
        source.removeEventListener(name, handleDomainEvent);
      }
      source.close();
      window.removeEventListener('focus', handleFocusOrOnline);
      window.removeEventListener('online', handleFocusOrOnline);
      document.removeEventListener('visibilitychange', handleFocusOrOnline);
      setConnected(false);
    };
  }, [userId, userType, dispatchEvent]);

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
      if (allowed.has('*') || allowed.has(event.type) || event.type === 'system:reconnected') {
        callbackRef.current?.(event);
      }
    });
  }, [subscribe, typesKey]);
}
