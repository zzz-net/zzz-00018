import { AlertTriangle, X, SkipForward, RefreshCw } from 'lucide-react';
import type { ImportConflictResult, FileType } from '../../shared/types';
import { FILE_TYPE_LABELS } from '../../shared/types';

interface DuplicateConflictModalProps {
  open: boolean;
  conflict: ImportConflictResult | null;
  fileType: FileType;
  fileName: string;
  onClose: () => void;
  onConfirm: (strategy: 'SKIP' | 'OVERWRITE') => void;
}

export default function DuplicateConflictModal({
  open,
  conflict,
  fileType,
  fileName,
  onClose,
  onConfirm,
}: DuplicateConflictModalProps) {
  if (!open || !conflict) return null;

  const totalDup = conflict.conflicts.reduce((s, c) => s + c.count, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[560px] rounded-lg bg-white shadow-xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <div className="flex items-center gap-2">
            <AlertTriangle className="text-amber-500" size={20} />
            <h2 className="text-lg font-semibold">检测到重复数据</h2>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded">
            <X size={18} />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-slate-700">
            文件 <span className="font-mono text-xs bg-slate-100 px-1.5 py-0.5 rounded">{fileName}</span>
            （{FILE_TYPE_LABELS[fileType]}）中有 <b className="text-amber-600">{totalDup}</b> 条记录在库中已存在。
          </p>
          {conflict.conflicts.length > 0 && (
            <div className="border border-slate-200 rounded overflow-hidden max-h-60 overflow-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-100">
                  <tr>
                    <th className="text-left px-3 py-2 font-medium text-slate-600">重复键</th>
                    <th className="text-left px-3 py-2 font-medium text-slate-600">类型</th>
                    <th className="text-right px-3 py-2 font-medium text-slate-600">重复数</th>
                    <th className="text-left px-3 py-2 font-medium text-slate-600">示例</th>
                  </tr>
                </thead>
                <tbody>
                  {conflict.conflicts.map((c, i) => (
                    <tr key={i} className="border-t">
                      <td className="px-3 py-2 font-mono">{c.keyName}</td>
                      <td className="px-3 py-2">{FILE_TYPE_LABELS[c.fileType as FileType] ?? c.fileType}</td>
                      <td className="px-3 py-2 text-right">{c.count}</td>
                      <td className="px-3 py-2 text-slate-500 truncate max-w-[180px]">
                        {c.samples?.slice(0, 2).join(', ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="text-xs text-slate-500">
            请选择处理方式：
            <ul className="mt-1 list-disc list-inside space-y-0.5">
              <li><b>跳过重复</b>：保留库中已有记录，只导入新记录</li>
              <li><b>覆盖更新</b>：用新文件中的数据替换库中已存在的记录</li>
            </ul>
          </div>
        </div>
        <div className="flex justify-end gap-2 px-5 py-3 border-t bg-slate-50">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-sm text-slate-600 hover:bg-slate-200 rounded"
          >
            取消
          </button>
          <button
            onClick={() => onConfirm('SKIP')}
            className="flex items-center gap-1.5 px-4 py-1.5 text-sm bg-slate-600 text-white rounded hover:bg-slate-700"
          >
            <SkipForward size={14} /> 跳过重复
          </button>
          <button
            onClick={() => onConfirm('OVERWRITE')}
            className="flex items-center gap-1.5 px-4 py-1.5 text-sm bg-amber-600 text-white rounded hover:bg-amber-700"
          >
            <RefreshCw size={14} /> 覆盖更新
          </button>
        </div>
      </div>
    </div>
  );
}
