import dayjs from 'dayjs';
import type {
  CalendarItem,
  DischargePlan,
  ConflictPreviewResult,
  PreviewStyleConfig,
  ExtendedConflictPreviewResult,
} from '../types';
import { PreviewConflictLevel } from '../types';

export const START_HOUR = 7;
export const END_HOUR = 20;
export const TOTAL_HOURS = END_HOUR - START_HOUR;
export const PX_PER_HOUR = 60;
export const VOYAGE_DURATION_MINUTES = 30;
export const PASSENGER_THRESHOLD = 0.85;

export const snapToGrid = (minutes: number, step: number = 15): number => {
  return Math.round(minutes / step) * step;
};

export const isDraggable = (event: CalendarItem): boolean => {
  if (event.type !== 'voyage') return false;
  const status = event.status;
  return status === 'suspended' || status === 'ready';
};

export const isNonDraggableStatus = (status?: string): boolean => {
  return status === 'departed' || status === 'cancelled';
};

export const computePixelTop = (isoTime: string): number => {
  const d = dayjs(isoTime);
  const hour = d.hour() + d.minute() / 60;
  return (hour - START_HOUR) * PX_PER_HOUR;
};

export const computePixelHeight = (startIso: string, endIso: string): number => {
  const start = dayjs(startIso);
  const end = dayjs(endIso);
  const diffMinutes = end.diff(start, 'minute');
  return Math.max((diffMinutes / 60) * PX_PER_HOUR, 24);
};

export const pixelToIsoTime = (
  containerRect: DOMRect,
  dayDate: string,
  clientY: number,
  offsetY: number = 0
): string => {
  const relativeY = clientY - containerRect.top - offsetY;
  const minutesFromStart = (relativeY / PX_PER_HOUR) * 60;
  const snappedMinutes = snapToGrid(minutesFromStart, 15);
  const clampedMinutes = Math.max(0, Math.min(snappedMinutes, TOTAL_HOURS * 60));
  const totalMinutes = START_HOUR * 60 + clampedMinutes;
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  return dayjs(dayDate)
    .hour(hour)
    .minute(minute)
    .second(0)
    .millisecond(0)
    .toISOString();
};

export const pixelToDayKey = (
  containerRect: DOMRect,
  clientX: number,
  daysRefs: Map<string, DOMRect>
): string | null => {
  for (const [dayKey, rect] of daysRefs.entries()) {
    if (clientX >= rect.left && clientX <= rect.right) {
      return dayKey;
    }
  }
  return null;
};

export const computeOverlapMinutes = (
  start1: dayjs.Dayjs,
  end1: dayjs.Dayjs,
  start2: dayjs.Dayjs,
  end2: dayjs.Dayjs
): number => {
  const overlapStart = start1.isAfter(start2) ? start1 : start2;
  const overlapEnd = end1.isBefore(end2) ? end1 : end2;
  if (overlapStart.isAfter(overlapEnd)) return 0;
  return overlapEnd.diff(overlapStart, 'minute');
};

export const detectDischargeConflict = (
  newDeparture: string,
  dischargePlans: CalendarItem[] | DischargePlan[],
  durationMinutes: number = VOYAGE_DURATION_MINUTES
): { has_conflict: boolean; plan?: DischargePlan | CalendarItem; overlap_minutes?: number } => {
  const voyageStart = dayjs(newDeparture);
  const voyageEnd = voyageStart.add(durationMinutes, 'minute');

  for (const plan of dischargePlans) {
    const planStartTime = (plan as DischargePlan).start_time || (plan as CalendarItem).start;
    const planStart = dayjs(planStartTime);
    const planEnd = (plan as DischargePlan).end_time
      ? dayjs((plan as DischargePlan).end_time)
      : planStart.add(
          (plan as DischargePlan).duration_minutes ||
            (plan as CalendarItem).extended_props?.duration_minutes ||
            0,
          'minute'
        );

    const overlap = computeOverlapMinutes(voyageStart, voyageEnd, planStart, planEnd);
    if (overlap > 0) {
      return { has_conflict: true, plan, overlap_minutes: overlap };
    }
  }
  return { has_conflict: false };
};

export const getPreviewStyleConfig = (
  hasSeriousConflict: boolean,
  hasDischargeOverlap: boolean
): PreviewStyleConfig => {
  if (hasSeriousConflict) {
    return {
      borderColor: '#ff4d4f',
      bgColor: 'rgba(255, 77, 79, 0.28)',
      label: '⚠ 冲突预警',
      level: PreviewConflictLevel.SERIOUS_CONFLICT,
    };
  }
  if (hasDischargeOverlap) {
    return {
      borderColor: '#fa8c16',
      bgColor: 'rgba(250, 140, 22, 0.22)',
      label: '泄流重叠',
      level: PreviewConflictLevel.DISCHARGE_OVERLAP,
    };
  }
  return {
    borderColor: '#1677ff',
    bgColor: 'rgba(22, 119, 255, 0.22)',
    label: '预览位置',
    level: PreviewConflictLevel.NONE,
  };
};

export const computeConflictPreview = (
  event: CalendarItem,
  newDeparture: string,
  dischargePlans: CalendarItem[],
  threshold: number = PASSENGER_THRESHOLD
): ConflictPreviewResult => {
  const passengerLoadRate = event.extended_props?.passenger_load_rate ?? 0;
  const thresholdMet = passengerLoadRate >= threshold;
  const { has_conflict, plan, overlap_minutes } = detectDischargeConflict(newDeparture, dischargePlans);

  const hasDischargeConflict = has_conflict && thresholdMet;

  let conflictReason: string | undefined;
  if (hasDischargeConflict && plan) {
    const gateNo =
      (plan as CalendarItem).extended_props?.gate_no || (plan as DischargePlan).gate_no;
    const affectedReach =
      (plan as CalendarItem).extended_props?.affected_reach ||
      (plan as DischargePlan).affected_reach;
    conflictReason = `载客率达 ${(passengerLoadRate * 100).toFixed(1)}%，与 ${gateNo} 泄流窗口（${affectedReach}）重叠${
      overlap_minutes ? ` ${overlap_minutes} 分钟` : ''
    }`;
  } else if (has_conflict && !thresholdMet) {
    const gateNo =
      (plan as CalendarItem).extended_props?.gate_no || (plan as DischargePlan).gate_no;
    conflictReason = `与 ${gateNo} 泄流窗口重叠${
      overlap_minutes ? ` ${overlap_minutes} 分钟` : ''
    }，但载客率 ${(passengerLoadRate * 100).toFixed(1)}% 未达 ${(threshold * 100).toFixed(0)}% 阈值，不触发冲突`;
  }

  return {
    has_discharge_conflict: hasDischargeConflict,
    discharge_plan: plan
      ? {
          plan_id:
            (plan as CalendarItem).extended_props?.plan_id ??
            (plan as DischargePlan).plan_id ??
            0,
          gate_no:
            (plan as CalendarItem).extended_props?.gate_no ||
            (plan as DischargePlan).gate_no ||
            '',
          start_time: (plan as DischargePlan).start_time || (plan as CalendarItem).start,
          duration_minutes:
            (plan as CalendarItem).extended_props?.duration_minutes ||
            (plan as DischargePlan).duration_minutes ||
            0,
          affected_reach:
            (plan as CalendarItem).extended_props?.affected_reach ||
            (plan as DischargePlan).affected_reach ||
            '',
          is_active: true,
          end_time: (plan as DischargePlan).end_time,
          created_at: '',
          updated_at: '',
        }
      : undefined,
    passenger_load_rate: passengerLoadRate,
    threshold_met: thresholdMet,
    threshold,
    conflict_reason: conflictReason,
  };
};

export const computeExtendedConflictPreview = (
  event: CalendarItem,
  newDeparture: string,
  dischargePlans: CalendarItem[],
  threshold: number = PASSENGER_THRESHOLD
): ExtendedConflictPreviewResult => {
  const baseResult = computeConflictPreview(event, newDeparture, dischargePlans, threshold);
  const passengerLoadRate = event.extended_props?.passenger_load_rate ?? 0;
  const { overlap_minutes } = detectDischargeConflict(newDeparture, dischargePlans);

  let confidenceScore = 1.0;
  if (baseResult.has_discharge_conflict) {
    confidenceScore = 0.2;
  } else if (overlap_minutes && overlap_minutes > 0) {
    confidenceScore = 0.6 + Math.max(0, (threshold - passengerLoadRate) * 0.4);
  }

  return {
    ...baseResult,
    has_passenger_conflict: baseResult.threshold_met,
    overlap_minutes,
    confidence_score: Math.round(confidenceScore * 100) / 100,
  };
};
