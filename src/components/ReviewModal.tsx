import React, { useState } from 'react';
import { X, Check, XCircle, Clock } from 'lucide-react';
import useDashboardStore from '../store/useDashboardStore';
import {
  EXCEPTION_TYPE_LABELS,
  REVIEW_STATUS_LABELS,
  type ExceptionRecord,
  type ReviewStatus,
} from '../../shared/types';

interface Props {
  record: ExceptionRecord;
  onClose: () => void;
}

const ReviewModal: React.FC<Props> = ({ record, onClose }) => {
  const [reviewStatus, setReviewStatus] = useState<ReviewStatus>(record.reviewStatus);
  const [reviewer, setReviewer] = useState(record.reviewer ?? '');
  const [reviewRemark, setReviewRemark] = useState(record.reviewRemark ?? '');
  const updateException = useDashboardStore((s) => s.updateException);
  const loading = useDashboardStore((s) => s.loading);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateException(record.id, {
      reviewStatus,
      reviewer: reviewer.trim() || undefined,
      reviewRemark: reviewRemark.trim() || undefined,
    });
    onClose();
  };

  const statusOptions: { value: ReviewStatus; label: string; icon: React.ElementType; color: string }[] = [
    { value: 'PENDING', label: '待处理', icon: Clock, color: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/50' },
    { value: 'APPROVED', label: '已通过', icon: Check, color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50' },
    { value: 'REJECTED', label: '已驳回', icon: XCircle, color: 'bg-rose-500/20 text-rose-300 border-rose-500/50' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
          <h3 className="text-sm font-semibold text-white">异常复核</h3>
          <button
            onClick={onClose}
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700 transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-700/60 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex px-2 py-0.5 text-[11px] rounded-md border bg-indigo-500/20 text-indigo-300 border-indigo-500/50">
                {EXCEPTION_TYPE_LABELS[record.type]}
              </span>
              <span className="font-mono text-xs text-slate-300">{record.sku}</span>
              {record.skuName && (
                <span className="text-xs text-slate-500">{record.skuName}</span>
              )}
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">{record.description}</p>
            <div className="flex flex-wrap gap-3 text-xs text-slate-500">
              {record.poNo && <span>PO: {record.poNo}</span>}
              {record.receiptNo && <span>REC: {record.receiptNo}</span>}
              {record.qcNo && <span>QC: {record.qcNo}</span>}
              {record.expectedQty !== undefined && (
                <span>预期: {record.expectedQty}</span>
              )}
              {record.actualQty !== undefined && <span>实际: {record.actualQty}</span>}
              {record.diffQty !== undefined && (
                <span
                  className={
                    record.diffQty > 0 ? 'text-orange-400' : record.diffQty < 0 ? 'text-amber-400' : ''
                  }
                >
                  差异: {record.diffQty > 0 ? '+' : ''}
                  {record.diffQty}
                </span>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">复核状态</label>
            <div className="flex gap-2">
              {statusOptions.map((o) => {
                const Icon = o.icon;
                return (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setReviewStatus(o.value)}
                    className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-lg border transition-all ${
                      reviewStatus === o.value
                        ? o.color + ' shadow-md'
                        : 'bg-slate-900/60 text-slate-400 border-slate-700 hover:border-slate-500'
                    }`}
                  >
                    <Icon size={14} />
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">处理人</label>
            <input
              type="text"
              value={reviewer}
              onChange={(e) => setReviewer(e.target.value)}
              placeholder="请输入处理人姓名"
              className="w-full bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">复核备注</label>
            <textarea
              value={reviewRemark}
              onChange={(e) => setReviewRemark(e.target.value)}
              rows={3}
              placeholder="请输入复核备注..."
              className="w-full bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 resize-none"
            />
          </div>

          {record.reviewedAt && (
            <div className="text-xs text-slate-500">
              上次复核时间: {new Date(record.reviewedAt).toLocaleString('zh-CN')}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-700/50 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 text-xs rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors disabled:opacity-50"
            >
              {loading ? '保存中...' : '保存复核'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ReviewModal;
