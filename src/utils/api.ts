import type {
  Statistics,
  ImportBatch,
  ExceptionRecord,
  ExceptionQueryParams,
  PaginatedResult,
  ReviewStatus,
  FileType,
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

  patchException: (
    id: number,
    data: { reviewStatus: ReviewStatus; reviewer?: string; reviewRemark?: string }
  ) =>
    request<ExceptionRecord>(`/exceptions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  importFile: (type: FileType, file: File) => {
    const form = new FormData();
    form.append('type', type);
    form.append('file', file);
    return request<{
      success: boolean;
      batch?: ImportBatch;
      errors?: string[];
      recordCount?: number;
      exceptionCount?: number;
    }>('/import', {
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
};

export default api;
