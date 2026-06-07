import React, { useState } from 'react';
import { History, Trash2, CheckCircle2, XCircle, Clock, Download, FileText } from 'lucide-react';
import useDashboardStore from '../store/useDashboardStore';
import { FILE_TYPE_LABELS, type ImportBatch } from '../../shared/types';
import { api } from '../utils/api';

const BatchHistory: React.FC = () => {
  const batches = useDashboardStore((s) => s.batches);
  const filters = useDashboardStore((s) => s.filters);
  const deleteBatch = useDashboardStore((s) => s.deleteBatch);
  const setFilters = useDashboardStore((s) => s.setFilters);
  const loadExceptions = useDashboardStore((s) => s.loadExceptions);
  const [confirmId, setConfirmId] = useState<number | null>(null);

  const handleFilter = (batch: ImportBatch) => {
    setFilters({ batchId: batch.id, page: 1 });
    setTimeout(() => loadExceptions(), 0);
  };

  const handleDelete = async (id: number) => {
    await deleteBatch(id);
    setConfirmId(null);
  };

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur p-5 h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <History size={18} className="text-indigo-400" />
          导入批次历史
        </h3>
        <a
          href={api.getExportUrl(filters)}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md bg-emerald-600/80 hover:bg-emerald-500 text-white transition-colors"
        >
          <Download size={14} />
          导出CSV
        </a>
      </div>

      {batches.length === 0 ? (
        <div className="text-center py-8 text-slate-500 text-sm flex-1 flex items-center justify-center">
          <div>
            <FileText size={40} className="mx-auto mb-2 opacity-30" />
            暂无导入记录
          </div>
        </div>
      ) : (
        <div className="space-y-2 overflow-y-auto flex-1 pr-1">
          {batches.map((b) => (
            <div
              key={b.id}
              className="p-3 rounded-lg bg-slate-900/60 border border-slate-700/60 hover:border-slate-600 transition-colors"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-mono text-slate-400">#{b.id}</span>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded border ${
                        b.fileType === 'PO'
                          ? 'bg-blue-500/20 text-blue-300 border-blue-500/40'
                          : b.fileType === 'RECEIPT'
                          ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      }`}
                    >
                      {FILE_TYPE_LABELS[b.fileType]}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 text-[10px] ${
                        b.status === 'SUCCESS' ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {b.status === 'SUCCESS' ? (
                        <><CheckCircle2 size={11} /> 成功</>
                      ) : (
                        <><XCircle size={11} /> 失败</>
                      )}
                    </span>
                  </div>
                  <div
                    className="text-xs text-slate-300 mt-1 truncate"
                    title={b.fileName}
                  >
                    {b.fileName}
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500">
                    <span>记录: {b.recordCount}</span>
                    {b.exceptionCount > 0 && (
                      <span className="text-amber-400">异常: {b.exceptionCount}</span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-600 mt-0.5">
                    {new Date(b.importedAt).toLocaleString('zh-CN')}
                  </div>
                  {b.errorMessage && (
                    <div
                      className="text-[11px] text-rose-400 mt-1 line-clamp-2"
                      title={b.errorMessage}
                    >
                      {b.errorMessage}
                    </div>
                  )}
                </div>
                <div className="flex flex-col gap-1">
                  {b.exceptionCount > 0 && (
                    <button
                      onClick={() => handleFilter(b)}
                      className="text-[11px] px-2 py-1 rounded bg-indigo-600/60 hover:bg-indigo-500 text-white transition-colors"
                    >
                      查看异常
                    </button>
                  )}
                  {confirmId === b.id ? (
                    <div className="flex gap-1">
                      <button
                        onClick={() => handleDelete(b.id)}
                        className="text-[11px] px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white"
                      >
                        确认
                      </button>
                      <button
                        onClick={() => setConfirmId(null)}
                        className="text-[11px] px-2 py-1 rounded bg-slate-700 hover:bg-slate-600 text-slate-300"
                      >
                        取消
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmId(b.id)}
                      className="text-[11px] px-2 py-1 rounded bg-slate-700/80 hover:bg-rose-600 text-slate-300 hover:text-white transition-colors inline-flex items-center gap-0.5 justify-center"
                    >
                      <Trash2 size={11} /> 删除
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default BatchHistory;
