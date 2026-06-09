import axios from 'axios';
import type {
  Raft, Voyage, DischargePlan, DepartureRecord,
  CalendarData, Stats
} from './types';

const api = axios.create({
  baseURL: '/api',
  timeout: 10000,
});

export const healthCheck = () => api.get('/health');
export const getStats = () => api.get<Stats>('/stats');

export const getRafts = () => api.get<Raft[]>('/rafts');
export const getRaft = (raftNo: string) => api.get<Raft>(`/rafts/${raftNo}`);
export const createRaft = (data: { raft_no: string; capacity: number }) =>
  api.post<Raft>('/rafts', data);

export const getVoyages = (params?: {
  status?: string;
  start_date?: string;
  end_date?: string;
  skip?: number;
  limit?: number;
}) => api.get<Voyage[]>('/voyages', { params });

export const getSuspendedVoyages = (params?: { skip?: number; limit?: number }) =>
  api.get<Voyage[]>('/voyages/suspended', { params });

export const getVoyage = (voyageId: number) => api.get<Voyage>(`/voyages/${voyageId}`);

export const createVoyage = (data: {
  raft_no: string;
  scheduled_departure: string;
  declared_passengers: number;
}) => api.post<Voyage>('/voyages', data);

export const adjustVoyage = (voyageId: number, data: {
  new_departure: string;
  operator: string;
  reason?: string;
}) => api.post<Voyage>(`/voyages/${voyageId}/adjust`, data);

export const checkVoyageConflict = (voyageId: number) =>
  api.post(`/voyages/${voyageId}/check-conflict`);

export const createDepartureRecord = (data: {
  voyage_id: number;
  actual_departure: string;
  actual_passengers: number;
  operator: string;
  remark?: string;
}) => api.post<DepartureRecord>(`/voyages/${data.voyage_id}/departure`, data);

export const getVoyageDeparture = (voyageId: number) =>
  api.get<DepartureRecord>(`/voyages/${voyageId}/departure`);

export const recheckAllVoyages = () => api.post('/voyages/recheck-all');

export const getDischargePlans = (params?: {
  start_date?: string;
  end_date?: string;
  active_only?: boolean;
  skip?: number;
  limit?: number;
}) => api.get<DischargePlan[]>('/discharge-plans', { params });

export const getDischargePlan = (planId: number) =>
  api.get<DischargePlan>(`/discharge-plans/${planId}`);

export const createDischargePlan = (data: {
  gate_no: string;
  start_time: string;
  duration_minutes: number;
  affected_reach: string;
  is_active?: boolean;
}) => api.post<DischargePlan>('/discharge-plans', data);

export const updateDischargePlan = (planId: number, data: Partial<{
  gate_no: string;
  start_time: string;
  duration_minutes: number;
  affected_reach: string;
  is_active: boolean;
}>) => api.put<DischargePlan>(`/discharge-plans/${planId}`, data);

export const deleteDischargePlan = (planId: number) =>
  api.delete(`/discharge-plans/${planId}`);

export const getCalendarData = (start: string, end: string) =>
  api.get<CalendarData>('/calendar/range', { params: { start_date: start, end_date: end } });

export const getDepartureRecords = (params?: {
  start_date?: string;
  end_date?: string;
  skip?: number;
  limit?: number;
}) => api.get<DepartureRecord[]>('/departure-records', { params });

export default api;
