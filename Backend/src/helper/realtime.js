import { EventEmitter } from 'node:events';

const bus = new EventEmitter();
bus.setMaxListeners(500);

const REALTIME_EVENT = 'pinkpath:event';

/**
 * Publishes a realtime event to all matching SSE subscribers.
 *
 * @param {string} type - e.g. 'ride:created', 'ride:updated', 'sos:created', 'sos:updated', 'pricing:updated'
 * @param {object} payload - lightweight JSON metadata (ids, status, etc.)
 * @param {object} [audience] - optional scoping { roles?: string[], userIds?: number[], publicEvent?: boolean }
 */
export function emitRealtimeEvent(type, payload = {}, audience = {}) {
  bus.emit(REALTIME_EVENT, {
    type,
    payload,
    audience,
    timestamp: new Date().toISOString(),
  });
}

function canReceiveEvent(subscriber, event) {
  const { audience = {} } = event;
  if (audience.publicEvent) return true;
  if (!subscriber.user) return false;
  if (subscriber.user.userType === 'admin') return true;
  if (Array.isArray(audience.userIds) && audience.userIds.includes(subscriber.user.id)) {
    return true;
  }
  if (Array.isArray(audience.roles) && audience.roles.includes(subscriber.user.userType)) {
    return true;
  }
  return false;
}

export function subscribeRealtime(subscriber, res) {
  const listener = (event) => {
    if (!canReceiveEvent(subscriber, event)) return;
    try {
      // Emit default SSE message frame so EventSource.onmessage receives every event type automatically.
      res.write(
        `data: ${JSON.stringify({
          type: event.type,
          payload: event.payload,
          timestamp: event.timestamp,
        })}\n\n`
      );
    } catch {
      // client likely disconnected
    }
  };

  bus.on(REALTIME_EVENT, listener);
  return () => bus.off(REALTIME_EVENT, listener);
}
