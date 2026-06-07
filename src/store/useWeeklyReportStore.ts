import { create } from 'zustand';
import api from '../utils/api';
import type {
  WeeklyReport,
  WeeklyReportListItem,
  WeeklyReportFilters,
  ConflictResolution,
  GenerateReportResult,
  WeeklyReportDetail,
  ExceptionRecord,
} from '../../shared/types';

interface WeeklyReportState {
  loading: boolean;
  error: string | null;
  reports: WeeklyReportListItem[];
  currentReport: WeeklyReport | null;
  options: { suppliers: string[]; warehouses: string[] };
  detailModal: {
    open: boolean;
    detail: WeeklyReportDetail | null;
  };

  setError: (error: string | null) => void;
  loadOptions: () => Promise<void>;
  loadReports: () => Promise<void>;
  loadReport: (id: number) => Promise<void>;
  deleteReport: (id: number) => Promise<void>;
  generateReport: (
    filters: WeeklyReportFilters,
    resolution?: ConflictResolution,
    reportName?: string
  ) => Promise<GenerateReportResult>;
  openDetail: (detail: WeeklyReportDetail) => void;
  closeDetail: () => void;
  exportReport: (id: number, format: 'csv' | 'json') => void;
}

export const useWeeklyReportStore = create<WeeklyReportState>((set, get) => ({
  loading: false,
  error: null,
  reports: [],
  currentReport: null,
  options: { suppliers: [], warehouses: [] },
  detailModal: { open: false, detail: null },

  setError: (error) => set({ error }),

  loadOptions: async () => {
    try {
      const data = await api.getWeeklyReportOptions();
      set({ options: data, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },

  loadReports: async () => {
    set({ loading: true });
    try {
      const data = await api.listWeeklyReports();
      set({ reports: data, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      set({ loading: false });
    }
  },

  loadReport: async (id) => {
    set({ loading: true });
    try {
      const data = await api.getWeeklyReport(id);
      set({ currentReport: data, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      set({ loading: false });
    }
  },

  deleteReport: async (id) => {
    set({ loading: true });
    try {
      await api.deleteWeeklyReport(id);
      if (get().currentReport?.id === id) {
        set({ currentReport: null });
      }
      await get().loadReports();
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      set({ loading: false });
    }
  },

  generateReport: async (filters, resolution, reportName) => {
    set({ loading: true });
    try {
      const result = await api.generateWeeklyReport({ filters, resolution, reportName });
      if (result.success && result.report) {
        await get().loadReports();
        set({ currentReport: result.report, error: null });
      } else if (!result.conflict) {
        set({ error: result.message || '生成周报失败' });
      }
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ error: msg });
      return { success: false, message: msg };
    } finally {
      set({ loading: false });
    }
  },

  openDetail: (detail) => set({ detailModal: { open: true, detail } }),
  closeDetail: () => set({ detailModal: { open: false, detail: null } }),

  exportReport: (id, format) => {
    const url = api.getWeeklyReportExportUrl(id, format);
    const a = document.createElement('a');
    a.href = url;
    a.download = '';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  },
}));

export default useWeeklyReportStore;
