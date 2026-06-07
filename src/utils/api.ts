import type {
  Statistics,
  ImportBatch,
  ExceptionRecord,
  ExceptionQueryParams,
  PaginatedResult,
  ReviewStatus,
  FileType,
  WeeklyReport,
  WeeklyReportListItem,
  WeeklyReportFilters,
  ConflictResolution,
  GenerateReportResult,
  FieldMappingConfig,
  SourceRecords,
  ImportLogEntry,
  ConflictStrategy,
  ImportConflictResult,
} from '../../shared/types';

const API_BASE = '/api';

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, {
    headers: {
      'Accept': 'application/json',
      ...(options.body && !(options.body instanceof FormData)
        ? { 'Content-Type': 'application/json' }
        : {}),
    },
    ...options,
  });
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
      if (data?.errors?.length) msg = data.errors.join('; ');
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export const api = {
  getStatistics: () => request<Statistics>('/statistics'),

  getSuppliers: () => request<string[]>('/suppliers'),

  getBatches: () => request<ImportBatch[]>('/batches'),

  deleteBatch: (id: number) => request<{ success: boolean }>(`/batches/${id}`, { method: 'DELETE' }),

  getExceptions: (params: ExceptionQueryParams = {}) => {
    const q = new URLSearchParams();
    (Object.keys(params) as (keyof ExceptionQueryParams)[]).forEach((k) => {
      const v = params[k];
      if (v !== undefined && v !== null && v !== '') q.append(k, String(v));
    });
    const qs = q.toString();
    return request<PaginatedResult<ExceptionRecord>>(
      `/exceptions${qs ? '?' + qs : ''}`
    );
  },

  getExceptionSources: (id: number) => request<SourceRecords>(`/exceptions/${id}/sources`),

  patchException: (
    id: number,
    data: { reviewStatus: ReviewStatus; reviewer?: string; reviewRemark?: string }
  ) =>
    request<ExceptionRecord>(`/exceptions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  importFile: (type: FileType, file: File, strategy: ConflictStrategy = 'SKIP') => {
    const form = new FormData();
    form.append('type', type);
    form.append('file', file);
    form.append('strategy', strategy);
    return request<{
      success: boolean;
      batch?: ImportBatch;
      errors?: string[];
      recordCount?: number;
      exceptionCount?: number;
      duplicateCount?: number;
      newCount?: number;
      conflict?: ImportConflictResult;
    }>('/import', {
      method: 'POST',
      body: form,
    });
  },

  checkImportConflict: (type: FileType, file: File) => {
    const form = new FormData();
    form.append('type', type);
    form.append('file', file);
    return request<ImportConflictResult>('/import/check-conflict', {
      method: 'POST',
      body: form,
    });
  },

  getExportUrl: (params?: ExceptionQueryParams) => {
    const q = new URLSearchParams();
    if (params) {
      (Object.keys(params) as (keyof ExceptionQueryParams)[]).forEach((k) => {
        const v = params[k];
        if (v !== undefined && v !== null && v !== '' && k !== 'page' && k !== 'pageSize')
          q.append(k, String(v));
      });
    }
    const qs = q.toString();
    return `${API_BASE}/export${qs ? '?' + qs : ''}`;
  },

  getFieldMapping: () => request<FieldMappingConfig>('/field-mapping'),

  saveFieldMapping: (fileType: FileType, mappings: Record<string, string>) =>
    request<{ success: boolean; config: FieldMappingConfig }>('/field-mapping', {
      method: 'POST',
      body: JSON.stringify({ fileType, mappings }),
    }),

  resetFieldMapping: (fileType?: FileType) => {
    const q = new URLSearchParams();
    if (fileType) q.append('fileType', fileType);
    const qs = q.toString();
    return request<{ success: boolean; config: FieldMappingConfig }>(
      `/field-mapping${qs ? '?' + qs : ''}`,
      { method: 'DELETE' }
    );
  },

  getImportLogs: (params?: { batchId?: number; fileType?: FileType; level?: 'INFO' | 'WARN' | 'ERROR'; limit?: number }) => {
    const q = new URLSearchParams();
    if (params) {
      (Object.keys(params) as (keyof typeof params)[]).forEach((k) => {
        const v = params[k];
        if (v !== undefined && v !== null) q.append(k, String(v));
      });
    }
    const qs = q.toString();
    return request<ImportLogEntry[]>(`/logs${qs ? '?' + qs : ''}`);
  },

  listWeeklyReports: () => request<WeeklyReportListItem[]>(`/weekly-reports`),

  getWeeklyReport: (id: number) => request<WeeklyReport>(`/weekly-reports/${id}`),

  deleteWeeklyReport: (id: number) => request<{ success: boolean }>(`/weekly-reports/${id}`, { method: 'DELETE' }),

  getWeeklyReportOptions: () => request<{ suppliers: string[]; warehouses: string[] }>(`/weekly-reports/options`),

  generateWeeklyReport: (params: {
    filters: WeeklyReportFilters;
    resolution?: ConflictResolution;
    reportName?: string;
  }) =>
    request<GenerateReportResult>(`/weekly-reports/generate`, {
      method: 'POST',
      body: JSON.stringify(params),
    }),

  getWeeklyReportExportUrl: (id: number, format: 'csv' | 'json') =>
    `${API_BASE}/weekly-reports/${id}/export/${format}`,
};

export default api;
