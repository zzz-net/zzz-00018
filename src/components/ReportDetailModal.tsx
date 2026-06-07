import React from 'react';
import { X } from 'lucide-react';
import useWeeklyReportStore from '../store/useWeeklyReportStore';
import {
  EXCEPTION_TYPE_LABELS,
  REVIEW_STATUS_LABELS,
  type ExceptionType,
  type ReviewStatus,
} from '../../shared/types';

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

const ReportDetailModal: React.FC = () => {
  const { detailModal, closeDetail } = useWeeklyReportStore();
  const { open, detail } = detailModal;

  if (!open || !detail) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
      onClick={closeDetail}
    >
      <div
        className="w-full max-w-5xl max-h-[85vh] rounded-xl border border-slate-700 bg-slate-800 shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
          <div>
            <h3 className="text-sm font-semibold text-white">{detail.categoryLabel}</h3>
            <p className="text-xs text-slate-500 mt-0.5">共 {detail.records.length} 条记录</p>
          </div>
          <button
            onClick={closeDetail}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="overflow-auto flex-1">
          {detail.records.length === 0 ? (
            <div className="px-4 py-16 text-center text-slate-500 text-sm">暂无数据</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-slate-900">
                <tr className="text-xs text-slate-400 border-b border-slate-700/60">
                  <th className="px-4 py-3 text-left font-medium">异常类型</th>
                  <th className="px-4 py-3 text-left font-medium">SKU</th>
                  <th className="px-4 py-3 text-left font-medium">单据</th>
                  <th className="px-4 py-3 text-right font-medium">预期/实际/差异</th>
                  <th className="px-4 py-3 text-left font-medium max-w-sm">描述</th>
                  <th className="px-4 py-3 text-left font-medium">复核状态</th>
                  <th className="px-4 py-3 text-left font-medium">处理人</th>
                  <th className="px-4 py-3 text-left font-medium">更新时间</th>
                </tr>
              </thead>
              <tbody>
                {detail.records.map((row) => (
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
                      <div
                        className={
                          row.diffQty !== undefined && row.diffQty !== 0
                            ? row.diffQty > 0
                              ? 'text-orange-400'
                              : 'text-amber-400'
                            : 'text-slate-500'
                        }
                      >
                        {row.diffQty !== undefined
                          ? (row.diffQty > 0 ? '+' : '') + row.diffQty
                          : '-'}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300 max-w-sm">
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
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {row.updatedAt
                        ? new Date(row.updatedAt).toLocaleString('zh-CN')
                        : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-700">
          <button
            onClick={closeDetail}
            className="px-4 py-2 text-xs rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-700/50 transition-colors"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReportDetailModal;
