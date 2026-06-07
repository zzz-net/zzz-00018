import { useEffect, useState } from 'react';
import { X, Save, RotateCcw } from 'lucide-react';
import {
  DEFAULT_FIELD_MAPPING,
  PO_STANDARD_FIELDS,
  RECEIPT_STANDARD_FIELDS,
  QC_STANDARD_FIELDS,
  FILE_TYPE_LABELS,
  type FileType,
  type FieldMappingConfig,
} from '../../shared/types';
import useDashboardStore from '../store/useDashboardStore';

const STANDARD_FIELDS_BY_TYPE: Record<FileType, string[]> = {
  PO: PO_STANDARD_FIELDS,
  RECEIPT: RECEIPT_STANDARD_FIELDS,
  QC: QC_STANDARD_FIELDS,
};

const FIELD_LABELS: Record<string, string> = {
  poNo: '采购单号',
  sku: 'SKU编码',
  skuName: 'SKU名称',
  supplier: '供应商',
  expectedQty: '预期数量',
  expectedDate: '预期到货日期',
  receiptNo: '收货单号',
  receivedQty: '实收数量',
  receivedDate: '收货日期',
  warehouse: '仓库',
  qcNo: '质检单号',
  qcResult: '质检结果',
  qcRemark: '质检备注',
  qcDate: '质检日期',
};

interface FieldMappingModalProps {
  open: boolean;
  onClose: () => void;
}

export default function FieldMappingModal({ open, onClose }: FieldMappingModalProps) {
  const { fieldMapping, loadFieldMapping, saveFieldMapping, resetFieldMapping, loading } =
    useDashboardStore();
  const [activeTab, setActiveTab] = useState<FileType>('PO');
  const [localConfig, setLocalConfig] = useState<FieldMappingConfig>(DEFAULT_FIELD_MAPPING);

  useEffect(() => {
    if (open) {
      loadFieldMapping();
    }
  }, [open]);

  useEffect(() => {
    if (fieldMapping) {
      setLocalConfig(fieldMapping);
    }
  }, [fieldMapping]);

  if (!open) return null;

  const fields = STANDARD_FIELDS_BY_TYPE[activeTab];
  const currentMappings = localConfig[activeTab] || {};

  const updateField = (stdField: string, csvColumn: string) => {
    setLocalConfig((prev) => ({
      ...prev,
      [activeTab]: { ...(prev[activeTab] || {}), [stdField]: csvColumn },
    }));
  };

  const handleSave = async () => {
    await saveFieldMapping(activeTab, localConfig[activeTab] || {});
    onClose();
  };

  const handleReset = async (ft?: FileType) => {
    await resetFieldMapping(ft);
  };

  const tabs: FileType[] = ['PO', 'RECEIPT', 'QC'];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[640px] max-h-[80vh] rounded-lg bg-white shadow-xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <h2 className="text-lg font-semibold">CSV 字段映射配置</h2>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded">
            <X size={18} />
          </button>
        </div>
        <div className="flex border-b">
          {tabs.map((t) => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={`px-4 py-2 text-sm font-medium ${
                activeTab === t
                  ? 'border-b-2 border-blue-600 text-blue-600'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {FILE_TYPE_LABELS[t]}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-auto p-5">
          <p className="text-xs text-slate-500 mb-3">
            将标准字段名映射到你的 CSV 实际列名。留空表示使用默认列名。
          </p>
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-slate-500">
                <th className="py-2 pr-3 w-40">标准字段</th>
                <th className="py-2 pr-3">CSV 列名</th>
                <th className="py-2 w-28 text-xs">默认值</th>
              </tr>
            </thead>
            <tbody>
              {fields.map((f) => (
                <tr key={f} className="border-t">
                  <td className="py-2 pr-3 font-medium">{FIELD_LABELS[f] || f}</td>
                  <td className="py-2 pr-3">
                    <input
                      type="text"
                      value={currentMappings[f] ?? ''}
                      onChange={(e) => updateField(f, e.target.value)}
                      placeholder={DEFAULT_FIELD_MAPPING[activeTab]?.[f] || f}
                      className="w-full px-2 py-1.5 border border-slate-300 rounded text-sm focus:outline-none focus:border-blue-500"
                    />
                  </td>
                  <td className="py-2 text-xs text-slate-400 truncate">
                    {DEFAULT_FIELD_MAPPING[activeTab]?.[f] || f}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex items-center justify-between px-5 py-3 border-t bg-slate-50">
          <div className="flex gap-2">
            <button
              onClick={() => handleReset(activeTab)}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-200 rounded disabled:opacity-50"
            >
              <RotateCcw size={14} /> 重置当前
            </button>
            <button
              onClick={() => handleReset()}
              disabled={loading}
              className="flex items-center gap-1 px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-200 rounded disabled:opacity-50"
            >
              <RotateCcw size={14} /> 全部重置
            </button>
          </div>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="px-4 py-1.5 text-sm text-slate-600 hover:bg-slate-200 rounded"
            >
              取消
            </button>
            <button
              onClick={handleSave}
              disabled={loading}
              className="flex items-center gap-1 px-4 py-1.5 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:opacity-50"
            >
              <Save size={14} /> 保存
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
