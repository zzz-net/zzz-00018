import { create } from 'zustand';
import api from '../utils/api';
import type {
  Statistics,
  ImportBatch,
  ExceptionRecord,
  ExceptionQueryParams,
  PaginatedResult,
  ReviewStatus,
  FileType,
} from '../../shared/types';

interface DashboardState {
  loading: boolean;
  error: string | null;
  statistics: Statistics | null;
  batches: ImportBatch[];
  exceptions: PaginatedResult<ExceptionRecord> | null;
  filters: ExceptionQueryParams;

  setFilters: (filters: Partial<ExceptionQueryParams>) => void;
  loadStatistics: () => Promise<void>;
  loadBatches: () => Promise<void>;
  loadExceptions: () => Promise<void>;
  refreshAll: () => Promise<void>;
  importFile: (type: FileType, file: File) => Promise<{ errors?: string[] }>;
  deleteBatch: (id: number) => Promise<void>;
  updateException: (
    id: number,
    data: { reviewStatus: ReviewStatus; reviewer?: string; reviewRemark?: string }
  ) => Promise<void>;
}

const defaultStats: Statistics = {
  totalPO: 0,
  totalPOQty: 0,
  totalReceipt: 0,
  totalReceiptQty: 0,
  totalQCPass: 0,
  totalQCFail: 0,
  totalExceptions: 0,
  pendingExceptions: 0,
  approvedExceptions: 0,
  rejectedExceptions: 0,
  exceptionsByType: {
    NOT_ARRIVED: 0,
    SHORT_RECEIVE: 0,
    OVER_RECEIVE: 0,
    DUPLICATE: 0,
    QC_FAIL_IN_STOCK: 0,
    CONFLICT: 0,
    UNMATCHED_SKU: 0,
  },
};

export const useDashboardStore = create<DashboardState>((set, get) => ({
  loading: false,
  error: null,
  statistics: null,
  batches: [],
  exceptions: null,
  filters: { page: 1, pageSize: 20 },

  setFilters: (filters) => {
    set((s) => ({ filters: { ...s.filters, ...filters, page: filters.page ?? s.filters.page ?? 1 } }));
  },

  loadStatistics: async () => {
    try {
      const data = await api.getStatistics();
      set({ statistics: data, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e), statistics: defaultStats });
    }
  },

  loadBatches: async () => {
    try {
      const data = await api.getBatches();
      set({ batches: data, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },

  loadExceptions: async () => {
    try {
      const data = await api.getExceptions(get().filters);
      set({ exceptions: data, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },

  refreshAll: async () => {
    set({ loading: true });
    try {
      await Promise.all([get().loadStatistics(), get().loadBatches(), get().loadExceptions()]);
    } finally {
      set({ loading: false });
    }
  },

  importFile: async (type, file) => {
    set({ loading: true });
    try {
      const result = await api.importFile(type, file);
      await get().refreshAll();
      return { errors: result.errors };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ error: msg });
      return { errors: [msg] };
    } finally {
      set({ loading: false });
    }
  },

  deleteBatch: async (id) => {
    set({ loading: true });
    try {
      await api.deleteBatch(id);
      await get().refreshAll();
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      set({ loading: false });
    }
  },

  updateException: async (id, data) => {
    set({ loading: true });
    try {
      await api.patchException(id, data);
      await Promise.all([get().loadStatistics(), get().loadExceptions()]);
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      set({ loading: false });
    }
  },
}));

export default useDashboardStore;
