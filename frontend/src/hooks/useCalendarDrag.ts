import { useRef, useState, useCallback, useMemo, useEffect } from 'react';
import dayjs from 'dayjs';
import type { CalendarItem, DragState, DragPlaceholderInfo } from '../types';
import {
  isDraggable,
  isNonDraggableStatus,
  pixelToIsoTime,
  pixelToDayKey,
  computePixelTop,
  computePixelHeight,
  computeConflictPreview,
  computeExtendedConflictPreview,
  detectDischargeConflict,
  getPreviewStyleConfig,
  PASSENGER_THRESHOLD,
  VOYAGE_DURATION_MINUTES,
} from '../utils/dndUtils';
import type { ConflictPreviewResult, ExtendedConflictPreviewResult, PreviewStyleConfig } from '../types';

interface UseCalendarDragOptions {
  viewMode: 'week' | 'day';
  dischargePlans: CalendarItem[];
  onDragEnd: (
    event: CalendarItem,
    newDeparture: string,
    conflict: ConflictPreviewResult
  ) => void;
}

export interface DragPreviewInfo {
  event: CalendarItem;
  originalTop: number;
  originalHeight: number;
  previewTop: number;
  previewHeight: number;
  previewDayKey: string;
  hasDischargeOverlap: boolean;
  hasSeriousConflict: boolean;
  styleConfig: PreviewStyleConfig;
  extendedConflict?: ExtendedConflictPreviewResult;
  previewStartTime?: string;
  previewEndTime?: string;
  floatingBlockStyle?: React.CSSProperties;
}

const useCalendarDrag = ({ viewMode, dischargePlans, onDragEnd }: UseCalendarDragOptions) => {
  const [dragState, setDragState] = useState<DragState>({
    isDragging: false,
    draggedEvent: null,
    originalStart: '',
    originalEnd: '',
    previewStart: null,
    previewEnd: null,
    previewDay: null,
    mouseOffsetY: 0,
  });

  const [previewInfo, setPreviewInfo] = useState<DragPreviewInfo | null>(null);
  const [placeholderInfo, setPlaceholderInfo] = useState<DragPlaceholderInfo | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const daysRectsRef = useRef<Map<string, DOMRect>>(new Map());
  const dayElementsRef = useRef<Map<string, HTMLElement>>(new Map());
  const containerRectRef = useRef<DOMRect | null>(null);
  const mouseOffsetYRef = useRef<number>(0);
  const draggedEventRef = useRef<CalendarItem | null>(null);
  const lastPreviewStartRef = useRef<string>('');
  const originalDayKeyRef = useRef<string>('');
  const eventElementRef = useRef<HTMLElement | null>(null);
  const dragMovedRef = useRef<boolean>(false);

  const setScrollContainerRef = useCallback((el: HTMLDivElement | null) => {
    scrollContainerRef.current = el;
  }, []);

  const registerDayRect = useCallback((dayKey: string, el: HTMLElement | null) => {
    if (!el) {
      dayElementsRef.current.delete(dayKey);
      daysRectsRef.current.delete(dayKey);
      return;
    }
    dayElementsRef.current.set(dayKey, el);
    const rect = el.getBoundingClientRect();
    daysRectsRef.current.set(dayKey, rect);
  }, []);

  const refreshDayRects = useCallback(() => {
    const map = new Map<string, DOMRect>();
    for (const [key, el] of dayElementsRef.current.entries()) {
      map.set(key, el.getBoundingClientRect());
    }
    daysRectsRef.current = map;
    if (scrollContainerRef.current) {
      containerRectRef.current = scrollContainerRef.current.getBoundingClientRect();
    }
  }, []);

  const computePreviewFromDrag = useCallback(
    (clientX: number, clientY: number) => {
      if (!draggedEventRef.current) return null;

      const dayKey = pixelToDayKey(
        { left: 0, right: window.innerWidth } as DOMRect,
        clientX,
        daysRectsRef.current
      );

      if (!dayKey) return null;

      const dayRect = daysRectsRef.current.get(dayKey);
      if (!dayRect) return null;

      const newDeparture = pixelToIsoTime(
        dayRect,
        dayKey,
        clientY,
        mouseOffsetYRef.current
      );

      const event = draggedEventRef.current;
      const durationMinutes = dayjs(event.end).diff(dayjs(event.start), 'minute') || VOYAGE_DURATION_MINUTES;
      const newEnd = dayjs(newDeparture).add(durationMinutes, 'minute').toISOString();

      const previewTop = computePixelTop(newDeparture);
      const previewHeight = computePixelHeight(newDeparture, newEnd);

      const extendedConflict = computeExtendedConflictPreview(
        event,
        newDeparture,
        dischargePlans,
        PASSENGER_THRESHOLD
      );
      const overlapCheck = detectDischargeConflict(newDeparture, dischargePlans, durationMinutes);

      const styleConfig = getPreviewStyleConfig(
        extendedConflict.has_discharge_conflict,
        overlapCheck.has_conflict
      );

      const floatingBlockStyle: React.CSSProperties = {
        position: 'fixed',
        top: clientY - mouseOffsetYRef.current,
        left: dayRect.left + 4,
        width: Math.max(dayRect.width - 8, 120),
        zIndex: 9999,
        pointerEvents: 'none',
      };

      return {
        newDeparture,
        newEnd,
        dayKey,
        previewTop,
        previewHeight,
        hasDischargeOverlap: overlapCheck.has_conflict,
        hasSeriousConflict: extendedConflict.has_discharge_conflict,
        styleConfig,
        extendedConflict,
        floatingBlockStyle,
      };
    },
    [dischargePlans]
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent, event: CalendarItem, eventElement: HTMLElement) => {
      if (!isDraggable(event)) return;
      if (isNonDraggableStatus(event.status)) return;

      e.preventDefault();
      e.stopPropagation();

      const eventRect = eventElement.getBoundingClientRect();
      mouseOffsetYRef.current = e.clientY - eventRect.top;
      draggedEventRef.current = event;
      eventElementRef.current = eventElement;
      dragMovedRef.current = false;

      refreshDayRects();

      const originalTop = computePixelTop(event.start);
      const originalHeight = computePixelHeight(event.start, event.end);

      const defaultDayKey = dayjs(event.start).format('YYYY-MM-DD');
      originalDayKeyRef.current = defaultDayKey;

      const overlapCheck = detectDischargeConflict(event.start, dischargePlans);
      const styleConfig = getPreviewStyleConfig(false, overlapCheck.has_conflict);

      setDragState({
        isDragging: true,
        draggedEvent: event,
        originalStart: event.start,
        originalEnd: event.end,
        previewStart: event.start,
        previewEnd: event.end,
        previewDay: defaultDayKey,
        mouseOffsetY: mouseOffsetYRef.current,
      });

      setPlaceholderInfo({
        eventId: event.id,
        top: originalTop,
        height: originalHeight,
        dayKey: defaultDayKey,
      });

      lastPreviewStartRef.current = event.start;

      setPreviewInfo({
        event,
        originalTop,
        originalHeight,
        previewTop: originalTop,
        previewHeight: originalHeight,
        previewDayKey: defaultDayKey,
        hasDischargeOverlap: overlapCheck.has_conflict,
        hasSeriousConflict: false,
        styleConfig,
        previewStartTime: event.start,
        previewEndTime: event.end,
      });
    },
    [dischargePlans, refreshDayRects]
  );

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!dragState.isDragging || !draggedEventRef.current) return;

      dragMovedRef.current = true;
      refreshDayRects();

      const previewResult = computePreviewFromDrag(e.clientX, e.clientY);
      if (!previewResult) return;

      const {
        newDeparture,
        newEnd,
        dayKey,
        previewTop,
        previewHeight,
        hasDischargeOverlap,
        hasSeriousConflict,
        styleConfig,
        extendedConflict,
        floatingBlockStyle,
      } = previewResult;

      if (newDeparture === lastPreviewStartRef.current && previewInfo?.previewDayKey === dayKey) {
        setPreviewInfo((prev) => prev ? { ...prev, floatingBlockStyle } : prev);
        return;
      }
      lastPreviewStartRef.current = newDeparture;

      setDragState((prev) => ({
        ...prev,
        previewStart: newDeparture,
        previewEnd: newEnd,
        previewDay: dayKey,
      }));

      const event = draggedEventRef.current;
      setPreviewInfo({
        event,
        originalTop: computePixelTop(dragState.originalStart),
        originalHeight: computePixelHeight(dragState.originalStart, dragState.originalEnd),
        previewTop,
        previewHeight,
        previewDayKey: dayKey,
        hasDischargeOverlap,
        hasSeriousConflict,
        styleConfig,
        extendedConflict,
        previewStartTime: newDeparture,
        previewEndTime: newEnd,
        floatingBlockStyle,
      });

      setPlaceholderInfo({
        eventId: event.id,
        top: computePixelTop(dragState.originalStart),
        height: computePixelHeight(dragState.originalStart, dragState.originalEnd),
        dayKey: originalDayKeyRef.current,
      });
    },
    [
      dragState.isDragging,
      dragState.originalStart,
      dragState.originalEnd,
      computePreviewFromDrag,
      refreshDayRects,
      previewInfo?.previewDayKey,
    ]
  );

  const handleMouseUp = useCallback(
    (_e: MouseEvent) => {
      if (!dragState.isDragging || !draggedEventRef.current) return;

      const shouldConfirm =
        dragState.previewStart &&
        dragState.previewStart !== dragState.originalStart;

      if (shouldConfirm && dragState.previewStart) {
        const event = draggedEventRef.current;
        const conflict = computeConflictPreview(
          event,
          dragState.previewStart,
          dischargePlans
        );
        onDragEnd(event, dragState.previewStart, conflict);
      }

      setDragState({
        isDragging: false,
        draggedEvent: null,
        originalStart: '',
        originalEnd: '',
        previewStart: null,
        previewEnd: null,
        previewDay: null,
        mouseOffsetY: 0,
      });
      setPreviewInfo(null);
      setPlaceholderInfo(null);
      mouseOffsetYRef.current = 0;
      draggedEventRef.current = null;
      eventElementRef.current = null;
      lastPreviewStartRef.current = '';
      originalDayKeyRef.current = '';
      dragMovedRef.current = false;
    },
    [
      dragState.isDragging,
      dragState.originalStart,
      dragState.originalEnd,
      dragState.previewStart,
      dischargePlans,
      onDragEnd,
    ]
  );

  const bindGlobalListeners = useCallback(() => {
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    const onScroll = () => {
      if (dragState.isDragging) {
        refreshDayRects();
      }
    };
    window.addEventListener('scroll', onScroll, true);
    const onResize = () => {
      if (dragState.isDragging) {
        refreshDayRects();
      }
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [handleMouseMove, handleMouseUp, dragState.isDragging, refreshDayRects]);

  const resetDrag = useCallback(() => {
    setDragState({
      isDragging: false,
      draggedEvent: null,
      originalStart: '',
      originalEnd: '',
      previewStart: null,
      previewEnd: null,
      previewDay: null,
      mouseOffsetY: 0,
    });
    setPreviewInfo(null);
    setPlaceholderInfo(null);
    mouseOffsetYRef.current = 0;
    draggedEventRef.current = null;
    eventElementRef.current = null;
    lastPreviewStartRef.current = '';
    originalDayKeyRef.current = '';
    dragMovedRef.current = false;
  }, []);

  const getCurrentConflictPreview = useCallback((): ConflictPreviewResult | null => {
    if (!draggedEventRef.current || !dragState.previewStart) return null;
    return computeConflictPreview(draggedEventRef.current, dragState.previewStart, dischargePlans);
  }, [dragState.previewStart, dischargePlans]);

  const getCurrentExtendedPreview = useCallback((): ExtendedConflictPreviewResult | null => {
    if (!draggedEventRef.current || !dragState.previewStart) return null;
    return computeExtendedConflictPreview(draggedEventRef.current, dragState.previewStart, dischargePlans);
  }, [dragState.previewStart, dischargePlans]);

  const canDrag = useCallback((event: CalendarItem): boolean => {
    return isDraggable(event) && !isNonDraggableStatus(event.status);
  }, []);

  return useMemo(
    () => ({
      dragState,
      previewInfo,
      placeholderInfo,
      setScrollContainerRef,
      registerDayRect,
      refreshDayRects,
      handleMouseDown,
      bindGlobalListeners,
      resetDrag,
      getCurrentConflictPreview,
      getCurrentExtendedPreview,
      canDrag,
    }),
    [
      dragState,
      previewInfo,
      placeholderInfo,
      setScrollContainerRef,
      registerDayRect,
      refreshDayRects,
      handleMouseDown,
      bindGlobalListeners,
      resetDrag,
      getCurrentConflictPreview,
      getCurrentExtendedPreview,
      canDrag,
    ]
  );
};

export default useCalendarDrag;
