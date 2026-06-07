import React from 'react';
import {
  Package,
  Truck,
  ClipboardCheck,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Clock,
} from 'lucide-react';
import useDashboardStore from '../store/useDashboardStore';

const cardClass =
  'relative overflow-hidden rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur px-5 py-4 transition-all hover:border-indigo-500/50 hover:shadow-lg hover:shadow-indigo-900/30 hover:-translate-y-0.5';

function Stat({
  icon: Icon,
  label,
  value,
  subValue,
  accent,
}: {
  icon: React.ElementType;
  label: string;
  value: React.ReactNode;
  subValue?: string;
  accent: string;
}) {
  return (
    <div className={cardClass}>
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-400 tracking-wide">{label}</p>
          <p className="mt-2 text-3xl font-bold font-mono text-white">{value}</p>
          {subValue && <p className="mt-1 text-xs text-slate-500">{subValue}</p>}
        </div>
        <div className={`rounded-lg p-2 ${accent}`}>
          <Icon size={22} className="text-white" />
        </div>
      </div>
      <div className={`absolute -bottom-8 -right-8 opacity-5 ${accent.replace('bg-', 'text-')}`}>
        <Icon size={120} />
      </div>
    </div>
  );
}

const StatsCards: React.FC = () => {
  const statistics = useDashboardStore((s) => s.statistics);

  if (!statistics) {
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-28 rounded-xl bg-slate-800/60 border border-slate-700/60 animate-pulse" />
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
      <Stat
        icon={Package}
        label="采购 SKU"
        value={statistics.totalPO}
        subValue={`共 ${statistics.totalPOQty.toLocaleString()} 件`}
        accent="bg-blue-600"
      />
      <Stat
        icon={Truck}
        label="到货记录"
        value={statistics.totalReceipt}
        subValue={`共 ${statistics.totalReceiptQty.toLocaleString()} 件`}
        accent="bg-cyan-600"
      />
      <Stat
        icon={ClipboardCheck}
        label="质检通过"
        value={statistics.totalQCPass}
        subValue={`不合格 ${statistics.totalQCFail}`}
        accent="bg-emerald-600"
      />
      <Stat
        icon={AlertTriangle}
        label="异常总数"
        value={statistics.totalExceptions}
        accent="bg-amber-600"
      />
      <Stat
        icon={Clock}
        label="待处理"
        value={statistics.pendingExceptions}
        accent="bg-orange-600"
      />
      <Stat
        icon={CheckCircle2}
        label="已复核"
        value={
          <span className="flex items-center gap-2">
            <span className="text-emerald-400">{statistics.approvedExceptions}</span>
            <span className="text-sm text-slate-500">/</span>
            <span className="text-rose-400">{statistics.rejectedExceptions}</span>
          </span>
        }
        subValue="通过 / 驳回"
        accent="bg-indigo-600"
      />
    </div>
  );
};

export default StatsCards;
