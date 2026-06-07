import { useEffect, useState } from 'react';
import { X, Loader2 } from 'lucide-react';
import type { ExceptionRecord, SourceRecords, PurchaseOrder, ReceiptOrder, QCRecord } from '../../shared/types';
import useDashboardStore from '../store/useDashboardStore';

interface SourceRecordsModalProps {
  open: boolean;
  record: ExceptionRecord | null;
  onClose: () => void;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-4">
      <h4 className="text-sm font-semibold text-slate-700 mb-2">{title}</h4>
      <div className="border border-slate-200 rounded overflow-hidden">{children}</div>
    </div>
  );
}

function Empty() {
  return <div className="px-4 py-6 text-xs text-slate-400 text-center">无匹配记录</div>;
}

function POTable({ rows }: { rows: PurchaseOrder[] }) {
  if (!rows.length) return <Empty />;
  return (
    <table className="w-full text-xs">
      <thead className="bg-slate-100">
        <tr>
          {['poNo', 'sku', 'skuName', 'supplier', 'quantity', 'expectedDate'].map((k) => (
            <th key={k} className="text-left px-3 py-2 font-medium text-slate-600">{k}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t">
            <td className="px-3 py-2">{r.poNo}</td>
            <td className="px-3 py-2 font-mono">{r.sku}</td>
            <td className="px-3 py-2">{r.skuName}</td>
            <td className="px-3 py-2">{r.supplier}</td>
            <td className="px-3 py-2 text-right">{r.quantity}</td>
            <td className="px-3 py-2">{r.expectedDate}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function ReceiptTable({ rows }: { rows: ReceiptOrder[] }) {
  if (!rows.length) return <Empty />;
  return (
    <table className="w-full text-xs">
      <thead className="bg-slate-100">
        <tr>
          {['receiptNo', 'poNo', 'sku', 'quantity', 'receivedDate', 'warehouse'].map((k) => (
            <th key={k} className="text-left px-3 py-2 font-medium text-slate-600">{k}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t">
            <td className="px-3 py-2">{r.receiptNo}</td>
            <td className="px-3 py-2">{r.poNo}</td>
            <td className="px-3 py-2 font-mono">{r.sku}</td>
            <td className="px-3 py-2 text-right">{r.quantity}</td>
            <td className="px-3 py-2">{r.receivedDate}</td>
            <td className="px-3 py-2">{r.warehouse}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function QCTable({ rows }: { rows: QCRecord[] }) {
  if (!rows.length) return <Empty />;
  return (
    <table className="w-full text-xs">
      <thead className="bg-slate-100">
        <tr>
          {['qcNo', 'receiptNo', 'sku', 'result', 'remark', 'qcDate'].map((k) => (
            <th key={k} className="text-left px-3 py-2 font-medium text-slate-600">{k}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t">
            <td className="px-3 py-2">{r.qcNo}</td>
            <td className="px-3 py-2">{r.receiptNo}</td>
            <td className="px-3 py-2 font-mono">{r.sku}</td>
            <td className="px-3 py-2">{r.result}</td>
            <td className="px-3 py-2">{r.remark}</td>
            <td className="px-3 py-2">{r.qcDate}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function SourceRecordsModal({ open, record, onClose }: SourceRecordsModalProps) {
  const { loadSourceRecords, sourceRecords } = useDashboardStore();
  const [sources, setSources] = useState<SourceRecords | null>(null);

  useEffect(() => {
    if (open && record) {
      const cached = sourceRecords.get(record.id);
      if (cached) {
        setSources(cached);
      } else {
        setSources(null);
        loadSourceRecords(record.id).then(setSources);
      }
    }
    if (!open) setSources(null);
  }, [open, record]);

  if (!open || !record) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
      <div className="w-[900px] max-h-[85vh] rounded-lg bg-white shadow-xl flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 border-b">
          <div>
            <h2 className="text-lg font-semibold">来源记录追溯</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              异常 #{record.id} · {record.type} · {record.sku}
              {record.description ? ` · ${record.description}` : ''}
            </p>
          </div>
          <button onClick={onClose} className="p-1 hover:bg-slate-100 rounded">
            <X size={18} />
          </button>
        </div>
        <div className="flex-1 overflow-auto p-5">
          {!sources ? (
            <div className="flex items-center justify-center py-16 text-slate-500">
              <Loader2 className="animate-spin mr-2" size={18} /> 正在加载原始单据...
            </div>
          ) : (
            <>
              <Section title="采购单 (Purchase Order)">
                <POTable rows={sources.purchaseOrders} />
              </Section>
              <Section title="收货单 (Receipt)">
                <ReceiptTable rows={sources.receiptOrders} />
              </Section>
              <Section title="质检记录 (QC)">
                <QCTable rows={sources.qcRecords} />
              </Section>
            </>
          )}
        </div>
        <div className="flex justify-end px-5 py-3 border-t bg-slate-50">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-sm bg-slate-600 text-white rounded hover:bg-slate-700"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
}
