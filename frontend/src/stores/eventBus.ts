import { useState, useCallback, useEffect } from 'react';

type EventHandler = (...args: any[]) => void;

class EventBus {
  private handlers: Map<string, Set<EventHandler>> = new Map();

  on(event: string, handler: EventHandler) {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, new Set());
    }
    this.handlers.get(event)!.add(handler);
    return () => this.off(event, handler);
  }

  off(event: string, handler: EventHandler) {
    this.handlers.get(event)?.delete(handler);
  }

  emit(event: string, ...args: any[]) {
    this.handlers.get(event)?.forEach((h) => {
      try {
        h(...args);
      } catch (e) {
        console.error(`EventBus handler error for ${event}:`, e);
      }
    });
  }
}

export const eventBus = new EventBus();

export const EVENTS = {
  VOYAGE_ADJUSTED: 'voyage:adjusted',
  STATS_REFRESH_REQUESTED: 'stats:refresh-requested',
  CALENDAR_REFRESH_REQUESTED: 'calendar:refresh-requested',
  SUSPENDED_COUNT_CHANGED: 'suspended:count-changed',
} as const;

export const useEventBusListener = (
  event: string,
  handler: EventHandler
) => {
  useEffect(() => {
    const unsubscribe = eventBus.on(event, handler);
    return unsubscribe;
  }, [event, handler]);
};

export const useStatsStore = () => {
  const [suspendedCount, setSuspendedCount] = useState(0);
  const [readyCount, setReadyCount] = useState(0);
  const [departedCount, setDepartedCount] = useState(0);

  const handleVoyageAdjusted = useCallback((payload: any) => {
    const { old_status, new_status } = payload || {};
    setSuspendedCount((prev) => {
      let next = prev;
      if (old_status === 'suspended') next = Math.max(0, next - 1);
      if (new_status === 'suspended') next = next + 1;
      return next;
    });
    setReadyCount((prev) => {
      let next = prev;
      if (old_status === 'ready') next = Math.max(0, next - 1);
      if (new_status === 'ready') next = next + 1;
      return next;
    });
    setDepartedCount((prev) => {
      let next = prev;
      if (old_status === 'departed') next = Math.max(0, next - 1);
      if (new_status === 'departed') next = next + 1;
      return next;
    });
  }, []);

  useEventBusListener(EVENTS.VOYAGE_ADJUSTED, handleVoyageAdjusted);

  return {
    suspendedCount,
    readyCount,
    departedCount,
    setSuspendedCount,
    setReadyCount,
    setDepartedCount,
  };
};
