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
  FieldMappingConfig,
  SourceRecords,
  ImportLogEntry,
  ConflictStrategy,
  ImportConflictResult,
} from '../../shared/types';

interface DashboardState {
  loading: boolean;
  error: string | null;
  statistics: Statistics | null;
  batches: ImportBatch[];
  exceptions: PaginatedResult<ExceptionRecord> | null;
  filters: ExceptionQueryParams;
  suppliers: string[];
  fieldMapping: FieldMappingConfig | null;
  sourceRecords: Map<number, SourceRecords>;
  logs: ImportLogEntry[];
  lastConflict: ImportConflictResult | null;

  setFilters: (filters: Partial<ExceptionQueryParams>) => void;
  setError: (err: string | null) => void;
  setLastConflict: (c: ImportConflictResult | null) => void;
  loadStatistics: () => Promise<void>;
  loadBatches: () => Promise<void>;
  loadSuppliers: () => Promise<void>;
  loadExceptions: () => Promise<void>;
  refreshAll: () => Promise<void>;
  importFile: (type: FileType, file: File, strategy?: ConflictStrategy) => Promise<{
    errors?: string[];
    success: boolean;
    duplicateCount?: number;
    conflict?: ImportConflictResult;
  }>;
  checkImportConflict: (type: FileType, file: File) => Promise<ImportConflictResult>;
  loadSourceRecords: (id: number) => Promise<SourceRecords>;
  deleteBatch: (id: number) => Promise<void>;
  updateException: (
    id: number,
    data: { reviewStatus: ReviewStatus; reviewer?: string; reviewRemark?: string }
  ) => Promise<void>;
  loadFieldMapping: () => Promise<void>;
  saveFieldMapping: (fileType: FileType, mappings: Record<string, string>) => Promise<void>;
  resetFieldMapping: (fileType?: FileType) => Promise<void>;
  loadLogs: (params?: { batchId?: number; fileType?: FileType; level?: 'INFO' | 'WARN' | 'ERROR'; limit?: number }) => Promise<void>;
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
  suppliers: [],
  fieldMapping: null,
  sourceRecords: new Map(),
  logs: [],
  lastConflict: null,

  setFilters: (filters) => {
    set((s) => ({ filters: { ...s.filters, ...filters, page: filters.page ?? s.filters.page ?? 1 } }));
  },

  setError: (err) => set({ error: err }),

  setLastConflict: (c) => set({ lastConflict: c }),

  loadStatistics: async () => {
    try {
      const data = await api.getStatistics();
      set({ statistics: data, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e), statistics: defaultStats });
    }
  },

  loadSuppliers: async () => {
    try {
      const data = await api.getSuppliers();
      set({ suppliers: data });
    } catch (e) {
      // optional endpoint, ignore failure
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
      await Promise.all([
        get().loadStatistics(),
        get().loadBatches(),
        get().loadExceptions(),
        get().loadSuppliers(),
      ]);
    } finally {
      set({ loading: false });
    }
  },

  importFile: async (type, file, strategy = 'SKIP') => {
    set({ loading: true });
    try {
      const result = await api.importFile(type, file, strategy);
      await get().refreshAll();
      return {
        success: result.success ?? true,
        errors: result.errors,
        duplicateCount: result.duplicateCount,
        conflict: result.conflict,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      set({ error: msg });
      return { success: false, errors: [msg] };
    } finally {
      set({ loading: false });
    }
  },

  checkImportConflict: async (type, file) => {
    const result = await api.checkImportConflict(type, file);
    set({ lastConflict: result });
    return result;
  },

  loadSourceRecords: async (id) => {
    const cached = get().sourceRecords.get(id);
    if (cached) return cached;
    const result = await api.getExceptionSources(id);
    set((s) => {
      const next = new Map(s.sourceRecords);
      next.set(id, result);
      return { sourceRecords: next };
    });
    return result;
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

  loadFieldMapping: async () => {
    try {
      const data = await api.getFieldMapping();
      set({ fieldMapping: data });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },

  saveFieldMapping: async (fileType, mappings) => {
    set({ loading: true });
    try {
      const { config } = await api.saveFieldMapping(fileType, mappings);
      set({ fieldMapping: config, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      set({ loading: false });
    }
  },

  resetFieldMapping: async (fileType) => {
    set({ loading: true });
    try {
      const { config } = await api.resetFieldMapping(fileType);
      set({ fieldMapping: config, error: null });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    } finally {
      set({ loading: false });
    }
  },

  loadLogs: async (params) => {
    try {
      const data = await api.getImportLogs(params);
      set({ logs: data });
    } catch (e) {
      set({ error: e instanceof Error ? e.message : String(e) });
    }
  },
}));

export default useDashboardStore;
