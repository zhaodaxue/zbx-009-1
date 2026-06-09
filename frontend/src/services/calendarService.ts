import { getCalendarData, getStats, adjustVoyage, getVoyages } from '../api';
import { eventBus, EVENTS } from '../stores/eventBus';
import type { CalendarData, Stats, Voyage, VoyageAdjustedPayload } from '../types';
import type { Dayjs } from 'dayjs';
import dayjs from 'dayjs';

interface RefreshCallbacks {
  onCalendarRefreshed?: (data: CalendarData) => void;
  onStatsRefreshed?: (stats: Stats) => void;
  onVoyagesRefreshed?: (voyages: Voyage[]) => void;
}

interface SubmitAdjustParams {
  voyageId: number;
  newDeparture: string;
  oldDeparture?: string;
  operator?: string;
  reason?: string;
  dateRange: { start: Dayjs; end: Dayjs };
  callbacks?: RefreshCallbacks;
  onMessage?: (type: 'success' | 'warning' | 'error', text: string) => void;
  enableOptimisticUpdate?: boolean;
  currentCalendarData?: CalendarData;
  onOptimisticUpdate?: (data: CalendarData) => void;
}

export const submitVoyageAdjust = async ({
  voyageId,
  newDeparture,
  oldDeparture,
  operator = '调度员',
  reason = '日历拖拽改期',
  dateRange,
  callbacks,
  onMessage,
  enableOptimisticUpdate = true,
  currentCalendarData,
  onOptimisticUpdate,
}: SubmitAdjustParams): Promise<Voyage | null> => {
  let oldStatus: string | undefined;
  let oldVoyageItem: any = null;

  if (enableOptimisticUpdate && currentCalendarData && onOptimisticUpdate) {
    const voyageItem = currentCalendarData.all.find(
      (item) =>
        item.type === 'voyage' && item.extended_props?.voyage_id === voyageId
    );
    oldStatus = voyageItem?.status;
    oldVoyageItem = voyageItem;

    const optimisticStatus = 'pending';
    const optimisticData = buildOptimisticCalendarUpdate(
      currentCalendarData,
      voyageId,
      newDeparture,
      optimisticStatus
    );
    onOptimisticUpdate(optimisticData);

    if (oldStatus) {
      const payload: VoyageAdjustedPayload = {
        voyage_id: voyageId,
        old_status: oldStatus,
        new_status: optimisticStatus,
        old_departure: oldDeparture,
        new_departure: newDeparture,
      };
      eventBus.emit(EVENTS.VOYAGE_ADJUSTED, payload);
    }
  }

  try {
    const res = await adjustVoyage(voyageId, {
      new_departure: newDeparture,
      operator,
      reason,
    });

    const newStatus = res.data.status as string;
    const actualOldStatus = (oldStatus || oldVoyageItem?.status) as string | undefined;

    if (actualOldStatus && actualOldStatus !== newStatus) {
      const payload: VoyageAdjustedPayload = {
        voyage_id: voyageId,
        old_status: actualOldStatus as any,
        new_status: newStatus as any,
        old_departure: oldDeparture,
        new_departure: newDeparture,
      };
      eventBus.emit(EVENTS.VOYAGE_ADJUSTED, payload);
    }

    if (newStatus === 'suspended') {
      onMessage?.('warning', '改期已提交，新时刻仍存在冲突，航次保持暂缓状态');
    } else if (actualOldStatus === 'suspended' && newStatus !== 'suspended') {
      onMessage?.('success', '改期成功！冲突已解除，航次已恢复待放行');
    } else {
      onMessage?.('success', '改期成功');
    }

    await syncRefreshAll(dateRange, callbacks);

    eventBus.emit(EVENTS.CALENDAR_REFRESH_REQUESTED);
    eventBus.emit(EVENTS.SUSPENDED_COUNT_CHANGED);

    return res.data;
  } catch (error: any) {
    const detail = error.response?.data?.detail || '改期提交失败';
    onMessage?.('error', detail);

    if (enableOptimisticUpdate && currentCalendarData && onOptimisticUpdate && oldVoyageItem) {
      onOptimisticUpdate(currentCalendarData);
      if (oldStatus) {
        const payload: VoyageAdjustedPayload = {
          voyage_id: voyageId,
          old_status: 'pending',
          new_status: oldStatus,
        };
        eventBus.emit(EVENTS.VOYAGE_ADJUSTED, payload);
      }
    }

    eventBus.emit(EVENTS.CALENDAR_REFRESH_REQUESTED);
    throw error;
  }
};

export const syncRefreshAll = async (
  dateRange: { start: Dayjs; end: Dayjs },
  callbacks?: RefreshCallbacks,
  includeSuspendedRefresh = true
) => {
  const promises: Promise<any>[] = [];

  if (callbacks?.onCalendarRefreshed) {
    promises.push(
      getCalendarData(
        dateRange.start.toISOString(),
        dateRange.end.toISOString()
      ).then((res) => {
        callbacks.onCalendarRefreshed!(res.data);
        return res.data;
      })
    );
  }

  if (callbacks?.onStatsRefreshed) {
    promises.push(
      getStats().then((res) => {
        callbacks.onStatsRefreshed!(res.data);
        eventBus.emit(EVENTS.STATS_REFRESH_REQUESTED, res.data);
        return res.data;
      })
    );
  }

  if (callbacks?.onVoyagesRefreshed) {
    promises.push(
      getVoyages().then((res) => {
        callbacks.onVoyagesRefreshed!(res.data);
        return res.data;
      })
    );
  }

  await Promise.all(promises);

  if (includeSuspendedRefresh) {
    eventBus.emit(EVENTS.SUSPENDED_COUNT_CHANGED);
  }
};

export const buildOptimisticCalendarUpdate = (
  currentData: CalendarData,
  voyageId: number,
  newDeparture: string,
  newStatus: string,
  newConflictReason?: string,
  newConflictPlanId?: number
): CalendarData => {
  const durationMinutes = 30;
  const newEnd = dayjs(newDeparture).add(durationMinutes, 'minute').toISOString();

  const colorMap: Record<string, string> = {
    pending: '#6b7280',
    suspended: '#f59e0b',
    ready: '#3b82f6',
    departed: '#10b981',
    cancelled: '#ef4444',
  };

  const updateItem = (item: any) => {
    if (
      item.type === 'voyage' &&
      item.extended_props?.voyage_id === voyageId
    ) {
      return {
        ...item,
        start: newDeparture,
        end: newEnd,
        status: newStatus,
        color: colorMap[newStatus] || item.color,
        extended_props: {
          ...item.extended_props,
          scheduled_departure: newDeparture,
          conflict_reason: newConflictReason,
          conflict_plan_id: newConflictPlanId,
        },
      };
    }
    return item;
  };

  return {
    voyages: currentData.voyages.map(updateItem),
    discharge_plans: currentData.discharge_plans,
    all: currentData.all.map(updateItem),
  };
};

export const updateStatsFromVoyageChange = (
  currentStats: Stats,
  oldStatus: string,
  newStatus: string
): Stats => {
  const next = { ...currentStats };

  if (oldStatus === 'suspended') next.suspended = Math.max(0, next.suspended - 1);
  if (oldStatus === 'ready') next.ready = Math.max(0, next.ready - 1);
  if (oldStatus === 'departed') next.departed = Math.max(0, next.departed - 1);
  if (oldStatus === 'pending') next.total_voyages = Math.max(0, next.total_voyages);

  if (newStatus === 'suspended') next.suspended = next.suspended + 1;
  if (newStatus === 'ready') next.ready = next.ready + 1;
  if (newStatus === 'departed') next.departed = next.departed + 1;

  return next;
};

interface PreviewAdjustRequest {
  voyageId: number;
  newDeparture: string;
}

export interface PreviewAdjustResponse {
  feasible: boolean;
  warnings: string[];
  suggested_departure?: string;
  estimated_status?: string;
  estimated_conflict_reason?: string;
}

export const previewVoyageAdjust = async (
  _params: PreviewAdjustRequest
): Promise<PreviewAdjustResponse> => {
  return {
    feasible: true,
    warnings: [],
  };
};
