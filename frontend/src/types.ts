export interface Raft {
  raft_no: string;
  capacity: number;
  created_at: string;
}

export interface AdjustmentRecord {
  old_departure: string;
  new_departure: string;
  operator: string;
  reason?: string;
  timestamp: string;
}

export interface Voyage {
  voyage_id: number;
  raft_no: string;
  scheduled_departure: string;
  declared_passengers: number;
  status: 'pending' | 'suspended' | 'ready' | 'departed' | 'cancelled';
  conflict_reason?: string;
  conflict_plan_id?: number;
  adjustment_history: AdjustmentRecord[];
  passenger_load_rate?: number;
  raft_capacity?: number;
  created_at: string;
  updated_at: string;
}

export interface DischargePlan {
  plan_id: number;
  gate_no: string;
  start_time: string;
  duration_minutes: number;
  affected_reach: string;
  is_active: boolean;
  end_time?: string;
  created_at: string;
  updated_at: string;
}

export interface DepartureRecord {
  record_id: number;
  voyage_id: number;
  actual_departure: string;
  actual_passengers: number;
  operator: string;
  remark?: string;
  created_at: string;
}

export interface CalendarItem {
  id: string;
  title: string;
  start: string;
  end: string;
  type: 'voyage' | 'discharge';
  status?: string;
  color: string;
  textColor?: string;
  extended_props: Record<string, any>;
}

export interface CalendarData {
  voyages: CalendarItem[];
  discharge_plans: CalendarItem[];
  all: CalendarItem[];
}

export interface Stats {
  total_voyages: number;
  suspended: number;
  ready: number;
  departed: number;
  active_discharge_plans: number;
}

export const STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending: { label: '待检测', color: 'default' },
  suspended: { label: '暂缓放筏', color: 'warning' },
  ready: { label: '待放行', color: 'processing' },
  departed: { label: '已放行', color: 'success' },
  cancelled: { label: '已取消', color: 'error' },
};

export interface DragState {
  isDragging: boolean;
  draggedEvent: CalendarItem | null;
  originalStart: string;
  originalEnd: string;
  previewStart: string | null;
  previewEnd: string | null;
  previewDay: string | null;
  mouseOffsetY: number;
}

export interface ConflictPreviewResult {
  has_discharge_conflict: boolean;
  discharge_plan?: DischargePlan;
  passenger_load_rate: number;
  threshold_met: boolean;
  threshold: number;
  conflict_reason?: string;
}

export interface AdjustConfirmData {
  voyage_id: number;
  old_departure: string;
  new_departure: string;
  raft_no: string;
  title: string;
  conflict: ConflictPreviewResult;
  original_color: string;
}

export const DRAGGABLE_STATUSES: string[] = ['suspended', 'ready'];

export const NON_DRAGGABLE_TYPES: string[] = ['discharge'];

export const NON_DRAGGABLE_STATUSES: string[] = ['departed', 'cancelled'];

export enum PreviewConflictLevel {
  NONE = 'none',
  DISCHARGE_OVERLAP = 'discharge_overlap',
  SERIOUS_CONFLICT = 'serious_conflict',
}

export interface PreviewStyleConfig {
  borderColor: string;
  bgColor: string;
  label: string;
  level: PreviewConflictLevel;
}

export interface DragPlaceholderInfo {
  eventId: string;
  top: number;
  height: number;
  dayKey: string;
}

export interface VoyageAdjustedPayload {
  voyage_id: number;
  old_status: string;
  new_status: string;
  old_departure?: string;
  new_departure?: string;
}

export interface PreviewAdjustData {
  voyage_id: number;
  new_departure: string;
  operator: string;
  reason?: string;
}

export interface ExtendedConflictPreviewResult extends ConflictPreviewResult {
  has_passenger_conflict: boolean;
  overlap_minutes?: number;
  confidence_score: number;
}
