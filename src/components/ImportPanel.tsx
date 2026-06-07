import React, { useEffect, useRef, useState } from 'react';
import { Upload, FileSpreadsheet, X, CheckCircle2, AlertOctagon } from 'lucide-react';
import useDashboardStore from '../store/useDashboardStore';
import { FILE_TYPE_LABELS, type FileType, type ConflictStrategy } from '../../shared/types';

const fileTypes: { type: FileType; color: string; desc: string }[] = [
  { type: 'PO', color: 'bg-blue-500/20 text-blue-300 border-blue-500/50', desc: '采购单' },
  { type: 'RECEIPT', color: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50', desc: '收货单' },
  { type: 'QC', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50', desc: '质检记录' },
];

const ImportPanel: React.FC = () => {
  const [activeType, setActiveType] = useState<FileType>('PO');
  const [dragOver, setDragOver] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const importFile = useDashboardStore((s) => s.importFile);
  const checkImportConflict = useDashboardStore((s) => s.checkImportConflict);
  const loading = useDashboardStore((s) => s.loading);

  useEffect(() => {
    const handler = (e: Event) => {
      const evt = e as CustomEvent;
      doImport(evt.detail.fileType, evt.detail.file, evt.detail.strategy);
    };
    window.addEventListener('resolve-import', handler as EventListener);
    return () => window.removeEventListener('resolve-import', handler as EventListener);
  }, []);

  const doImport = async (type: FileType, file: File, strategy: ConflictStrategy = 'SKIP') => {
    setMessage(null);
    const result = await importFile(type, file, strategy);
    if (!result.success || (result.errors && result.errors.length > 0)) {
      setMessage({
        type: 'error',
        text: (result.errors || ['导入失败']).slice(0, 3).join('；'),
      });
    } else {
      let text = `${FILE_TYPE_LABELS[type]}导入成功`;
      if (result.duplicateCount && result.duplicateCount > 0) {
        text += `（跳过 ${result.duplicateCount} 条重复）`;
      }
      setMessage({ type: 'success', text });
    }
    if (inputRef.current) inputRef.current.value = '';
  };

  const handleFile = async (file: File) => {
    setMessage(null);
    try {
      const conflict = await checkImportConflict(activeType, file);
      const hasDup = conflict.conflicts.some((c) => c.count > 0);
      if (hasDup) {
        window.dispatchEvent(
          new CustomEvent('show-conflict', {
            detail: { conflict, fileType: activeType, fileName: file.name, file },
          })
        );
      } else {
        await doImport(activeType, file, 'SKIP');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setMessage({ type: 'error', text: msg });
    }
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  return (
    <div className="rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-white flex items-center gap-2">
          <FileSpreadsheet size={18} className="text-indigo-400" />
          数据导入
        </h3>
        {message && (
          <div
            className={`flex items-center gap-1 text-xs px-2 py-1 rounded ${
              message.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-rose-500/15 text-rose-300'
            }`}
          >
            {message.type === 'success' ? <CheckCircle2 size={14} /> : <AlertOctagon size={14} />}
            <span>{message.text}</span>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {fileTypes.map((t) => (
          <button
            key={t.type}
            onClick={() => {
              setActiveType(t.type);
              setMessage(null);
            }}
            className={`px-3 py-1.5 text-xs rounded-lg border transition-all ${
              activeType === t.type
                ? t.color + ' shadow-md'
                : 'bg-slate-900/60 text-slate-400 border-slate-700 hover:border-slate-500'
            }`}
          >
            {t.desc} ({t.type})
          </button>
        ))}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={onDrop}
        onClick={() => inputRef.current?.click()}
        className={`relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all ${
          dragOver
            ? 'border-indigo-400 bg-indigo-500/10'
            : 'border-slate-600 hover:border-slate-500 bg-slate-900/40'
        }`}
      >
        <Upload size={36} className="mx-auto text-slate-500 mb-2" />
        <p className="text-sm text-slate-300">
          点击或拖拽 CSV 文件到此处
        </p>
        <p className="text-xs text-slate-500 mt-1">
          当前导入类型：<span className="text-indigo-300">{FILE_TYPE_LABELS[activeType]}</span>
        </p>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          disabled={loading}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
          }}
        />
        {loading && (
          <div className="absolute inset-0 bg-slate-900/70 rounded-xl flex items-center justify-center">
            <div className="text-sm text-indigo-300 animate-pulse">导入中...</div>
          </div>
        )}
      </div>

      <div className="mt-3 text-xs text-slate-500">
        <p className="mb-1">必填字段：</p>
        <ul className="list-disc list-inside space-y-0.5">
          <li>采购单 (PO): poNo, sku, expectedQty</li>
          <li>收货单 (RECEIPT): receiptNo, poNo, sku, receivedQty</li>
          <li>质检记录 (QC): qcNo, receiptNo, sku, qcResult</li>
        </ul>
        <p className="mt-2 text-slate-600">
          若列名不同，可在右上角「字段映射」中配置。
        </p>
      </div>
    </div>
  );
};

export default ImportPanel;
