import React, { useState } from 'react';
import { Search, Filter, ChevronLeft, ChevronRight, RefreshCw, Download, Eye } from 'lucide-react';
import useDashboardStore from '../store/useDashboardStore';
import {
  EXCEPTION_TYPE_LABELS,
  REVIEW_STATUS_LABELS,
  type ExceptionType,
  type ReviewStatus,
  type ExceptionRecord,
} from '../../shared/types';
import ReviewModal from './ReviewModal';
import api from '../utils/api';

const exceptionColors: Record<ExceptionType, string> = {
  NOT_ARRIVED: 'bg-slate-500/20 text-slate-300 border-slate-500/50',
  SHORT_RECEIVE: 'bg-amber-500/20 text-amber-300 border-amber-500/50',
  OVER_RECEIVE: 'bg-orange-500/20 text-orange-300 border-orange-500/50',
  DUPLICATE: 'bg-purple-500/20 text-purple-300 border-purple-500/50',
  QC_FAIL_IN_STOCK: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
  CONFLICT: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/50',
  UNMATCHED_SKU: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50',
};

const statusColors: Record<ReviewStatus, string> = {
  PENDING: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/50',
  APPROVED: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50',
  REJECTED: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
};

interface ExceptionTableProps {
  onShowSource: (r: ExceptionRecord) => void;
}

const ExceptionTable: React.FC<ExceptionTableProps> = ({ onShowSource }) => {
  const {
    exceptions,
    filters,
    setFilters,
    loadExceptions,
    refreshAll,
    loading,
    batches,
    suppliers,
  } = useDashboardStore();
  const [selected, setSelected] = useState<ExceptionRecord | null>(null);
  const [skuInput, setSkuInput] = useState(filters.sku ?? '');

  const updateFilter = (patch: Partial<typeof filters>) => {
    setFilters({ ...patch, page: 1 });
    setTimeout(() => loadExceptions(), 0);
  };

  const handleExport = () => {
    const params: Record<string, string> = {};
    (Object.keys(filters) as (keyof typeof filters)[]).forEach((k) => {
      const v = filters[k];
      if (v !== undefined && v !== null && v !== '' && k !== 'page' && k !== 'pageSize') {
        params[k] = String(v);
      }
    });
    const url = api.getExportUrl(filters);
    window.open(url, '_blank');
  };

  const totalPages = exceptions ? Math.ceil(exceptions.total / exceptions.pageSize) : 0;

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-700/60 flex flex-wrap items-center gap-3 justify-between">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <Filter size={18} className="text-indigo-400" />
          异常明细
          {exceptions && (
            <span className="text-xs text-slate-500 font-normal">共 {exceptions.total} 条</span>
          )}
        </h3>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              value={skuInput}
              onChange={(e) => setSkuInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') updateFilter({ sku: skuInput.trim() });
              }}
              placeholder="搜索 SKU"
              className="bg-slate-900/70 border border-slate-700 rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 w-40"
            />
          </div>

          <select
            value={filters.supplier ?? ''}
            onChange={(e) => updateFilter({ supplier: e.target.value || undefined })}
            className="bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 max-w-[160px]"
          >
            <option value="">全部供应商</option>
            {suppliers.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <input
            type="date"
            value={filters.dateFrom ?? ''}
            onChange={(e) => updateFilter({ dateFrom: e.target.value || undefined })}
            className="bg-slate-900/70 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
          />
          <span className="text-xs text-slate-400">至</span>
          <input
            type="date"
            value={filters.dateTo ?? ''}
            onChange={(e) => updateFilter({ dateTo: e.target.value || undefined })}
            className="bg-slate-900/70 border border-slate-700 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
          />

          <select
            value={filters.type ?? ''}
            onChange={(e) => updateFilter({ type: (e.target.value as ExceptionType) || undefined })}
            className="bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="">全部异常类型</option>
            {Object.entries(EXCEPTION_TYPE_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>

          <select
            value={filters.reviewStatus ?? ''}
            onChange={(e) =>
              updateFilter({ reviewStatus: (e.target.value as ReviewStatus) || undefined })
            }
            className="bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500"
          >
            <option value="">全部复核状态</option>
            {Object.entries(REVIEW_STATUS_LABELS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>

          <select
            value={filters.batchId ?? ''}
            onChange={(e) =>
              updateFilter({ batchId: e.target.value ? Number(e.target.value) : undefined })
            }
            className="bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 max-w-[160px]"
          >
            <option value="">全部批次</option>
            {batches.map((b) => (
              <option key={b.id} value={b.id}>
                #{b.id} {b.fileName}
              </option>
            ))}
          </select>

          <button
            onClick={handleExport}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-white transition-colors"
          >
            <Download size={14} />
            导出 CSV
          </button>

          <button
            onClick={() => refreshAll()}
            disabled={loading}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs rounded-lg bg-slate-900/70 border border-slate-700 text-slate-300 hover:border-indigo-500 hover:text-white transition-colors disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            刷新
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-xs text-slate-400 border-b border-slate-700/60 bg-slate-900/50">
              <th className="px-4 py-3 text-left font-medium">异常类型</th>
              <th className="px-4 py-3 text-left font-medium">供应商</th>
              <th className="px-4 py-3 text-left font-medium">参考日期</th>
              <th className="px-4 py-3 text-left font-medium">SKU</th>
              <th className="px-4 py-3 text-left font-medium">单据</th>
              <th className="px-4 py-3 text-right font-medium">预期/实际/差异</th>
              <th className="px-4 py-3 text-left font-medium max-w-md">描述</th>
              <th className="px-4 py-3 text-left font-medium">复核状态</th>
              <th className="px-4 py-3 text-left font-medium">处理人</th>
              <th className="px-4 py-3 text-center font-medium">操作</th>
            </tr>
          </thead>
          <tbody>
            {!exceptions || exceptions.data.length === 0 ? (
              <tr>
                <td colSpan={10} className="px-4 py-16 text-center text-slate-500 text-sm">
                  {loading ? '加载中...' : '暂无异常数据'}
                </td>
              </tr>
            ) : (
              exceptions.data.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-slate-700/40 hover:bg-slate-900/40 transition-colors"
                >
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 text-[11px] rounded-md border ${exceptionColors[row.type]}`}
                    >
                      {EXCEPTION_TYPE_LABELS[row.type]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300">{row.supplier || '-'}</td>
                  <td className="px-4 py-3 text-xs text-slate-400">{row.refDate || '-'}</td>
                  <td className="px-4 py-3">
                    <div className="font-mono text-xs text-slate-200">{row.sku}</div>
                    {row.skuName && <div className="text-xs text-slate-500">{row.skuName}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {row.poNo && <div>PO: {row.poNo}</div>}
                    {row.receiptNo && <div>REC: {row.receiptNo}</div>}
                    {row.qcNo && <div>QC: {row.qcNo}</div>}
                  </td>
                  <td className="px-4 py-3 text-xs font-mono text-right text-slate-300">
                    <div>{row.expectedQty ?? '-'}</div>
                    <div>{row.actualQty ?? '-'}</div>
                    <div className={
                      row.diffQty !== undefined && row.diffQty !== 0
                        ? row.diffQty > 0
                          ? 'text-orange-400'
                          : 'text-amber-400'
                        : 'text-slate-500'
                    }>
                      {row.diffQty !== undefined ? (row.diffQty > 0 ? '+' : '') + row.diffQty : '-'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-300 max-w-md">
                    <div className="line-clamp-2" title={row.description}>
                      {row.description}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex px-2 py-0.5 text-[11px] rounded-md border ${statusColors[row.reviewStatus]}`}
                    >
                      {REVIEW_STATUS_LABELS[row.reviewStatus]}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {row.reviewer || '-'}
                    {row.reviewRemark && (
                      <div className="text-slate-500 line-clamp-1" title={row.reviewRemark}>
                        {row.reviewRemark}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        onClick={() => onShowSource(row)}
                        title="查看来源"
                        className="text-xs p-1 rounded-md bg-slate-700/60 hover:bg-slate-600 text-slate-200 transition-colors"
                      >
                        <Eye size={14} />
                      </button>
                      <button
                        onClick={() => setSelected(row)}
                        className="text-xs px-3 py-1 rounded-md bg-indigo-600/80 hover:bg-indigo-500 text-white transition-colors"
                      >
                        复核
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {exceptions && exceptions.total > 0 && (
        <div className="px-5 py-3 border-t border-slate-700/60 flex items-center justify-between text-xs text-slate-400">
          <div>
            第 {exceptions.page} / {totalPages} 页，共 {exceptions.total} 条
          </div>
          <div className="flex items-center gap-1">
            <button
              disabled={exceptions.page <= 1 || loading}
              onClick={() => updateFilter({ page: exceptions.page - 1 })}
              className="p-1 rounded border border-slate-700 hover:border-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              disabled={exceptions.page >= totalPages || loading}
              onClick={() => updateFilter({ page: exceptions.page + 1 })}
              className="p-1 rounded border border-slate-700 hover:border-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}

      {selected && (
        <ReviewModal record={selected} onClose={() => setSelected(null)} />
      )}
    </div>
  );
};

export default ExceptionTable;
