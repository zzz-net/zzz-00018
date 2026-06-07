import React, { useEffect, useState } from 'react';
import {
  Warehouse,
  AlertCircle,
  ArrowLeft,
  Calendar,
  Factory,
  Building2,
  Tag,
  Sparkles,
  Trash2,
  Download,
  FileSpreadsheet,
  FileJson,
  X,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Package,
  Truck,
  TrendingUp,
  BarChart3,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import useWeeklyReportStore from '../store/useWeeklyReportStore';
import ReportDetailModal from '../components/ReportDetailModal';
import {
  EXCEPTION_TYPE_LABELS,
  type ExceptionType,
  type WeeklyReportFilters,
  type WeeklyReportDetail,
  type WeeklyReportListItem,
} from '../../shared/types';

function lastWeekRange(): { start: string; end: string } {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = day === 0 ? -6 : 1 - day;
  const thisMon = new Date(now);
  thisMon.setDate(now.getDate() + diffToMon);
  thisMon.setHours(0, 0, 0, 0);
  const lastMon = new Date(thisMon);
  lastMon.setDate(thisMon.getDate() - 7);
  const lastSun = new Date(thisMon);
  lastSun.setDate(thisMon.getDate() - 1);
  lastSun.setHours(23, 59, 59, 999);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);
  return { start: fmt(lastMon), end: fmt(lastSun) };
}

interface ConflictModalProps {
  existing: WeeklyReportListItem;
  onCancel: () => void;
  onResolve: (resolution: 'overwrite' | 'newVersion') => void;
}

const ConflictModal: React.FC<ConflictModalProps> = ({ existing, onCancel, onResolve }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm"
    onClick={onCancel}
  >
    <div
      className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-800 shadow-2xl"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700">
        <div className="flex items-center gap-2">
          <AlertTriangle size={20} className="text-amber-400" />
          <h3 className="text-sm font-semibold text-white">报告已存在</h3>
        </div>
        <button
          onClick={onCancel}
          className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700"
        >
          <X size={18} />
        </button>
      </div>
      <div className="p-5 space-y-3">
        <p className="text-xs text-slate-400 leading-relaxed">
          相同筛选条件的周报已存在，请选择处理方式：
        </p>
        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-700/60 text-xs space-y-1">
          <div className="flex justify-between">
            <span className="text-slate-500">报告名称</span>
            <span className="text-slate-200">{existing.reportName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">版本</span>
            <span className="text-slate-200">v{existing.version}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">日期范围</span>
            <span className="text-slate-200">
              {existing.startDate} ~ {existing.endDate}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">生成时间</span>
            <span className="text-slate-200">
              {new Date(existing.generatedAt).toLocaleString('zh-CN')}
            </span>
          </div>
        </div>
        <div className="flex gap-2 pt-2">
          <button
            onClick={() => onResolve('overwrite')}
            className="flex-1 px-4 py-2 text-xs rounded-lg bg-amber-600 hover:bg-amber-500 text-white transition-colors"
          >
            覆盖现有版本
          </button>
          <button
            onClick={() => onResolve('newVersion')}
            className="flex-1 px-4 py-2 text-xs rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white transition-colors"
          >
            另存为 v{existing.version + 1}
          </button>
        </div>
      </div>
    </div>
  </div>
);

const WeeklyReportPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    loading,
    error,
    reports,
    currentReport,
    options,
    loadOptions,
    loadReports,
    loadReport,
    deleteReport,
    generateReport,
    openDetail,
    exportReport,
    setError,
  } = useWeeklyReportStore();

  const defaultRange = lastWeekRange();
  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [supplier, setSupplier] = useState<string>('');
  const [warehouse, setWarehouse] = useState<string>('');
  const [exceptionType, setExceptionType] = useState<string>('');
  const [reportName, setReportName] = useState('');
  const [pendingFilters, setPendingFilters] = useState<WeeklyReportFilters | null>(null);
  const [pendingName, setPendingName] = useState('');
  const [conflictReport, setConflictReport] = useState<WeeklyReportListItem | null>(null);

  useEffect(() => {
    loadOptions();
    loadReports();
  }, [loadOptions, loadReports]);

  const handleGenerate = async (
    filters: WeeklyReportFilters,
    name: string,
    resolution?: 'overwrite' | 'newVersion'
  ) => {
    const result = await generateReport(filters, resolution, name.trim() || undefined);
    if (result.conflict && result.existingReport) {
      setConflictReport(result.existingReport);
    } else if (!result.success && !result.conflict) {
      // error is already set in store
    }
  };

  const onGenerateClick = () => {
    setError(null);
    if (!startDate || !endDate) {
      setError('请选择周报起止日期');
      return;
    }
    if (new Date(startDate) > new Date(endDate)) {
      setError('开始日期不能晚于结束日期');
      return;
    }
    const filters: WeeklyReportFilters = {
      startDate,
      endDate,
      supplier: supplier || undefined,
      warehouse: warehouse || undefined,
      exceptionType: (exceptionType as ExceptionType) || undefined,
    };
    setPendingFilters(filters);
    setPendingName(reportName);
    setConflictReport(null);
    handleGenerate(filters, reportName);
  };

  const onResolveConflict = (resolution: 'overwrite' | 'newVersion') => {
    if (!pendingFilters) return;
    setConflictReport(null);
    handleGenerate(pendingFilters, pendingName, resolution);
  };

  const onDelete = (id: number) => {
    if (!confirm('确定要删除这份周报吗？')) return;
    deleteReport(id);
  };

  const statCardClass =
    'relative overflow-hidden rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur px-5 py-4 transition-all hover:border-indigo-500/50 hover:shadow-lg hover:shadow-indigo-900/30 cursor-pointer';

  const renderStatCard = (
    Icon: React.ElementType,
    label: string,
    value: React.ReactNode,
    accent: string,
    detail: WeeklyReportDetail | undefined
  ) => (
    <div
      className={statCardClass}
      onClick={() => detail && detail.records.length > 0 && openDetail(detail)}
    >
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-medium text-slate-400 tracking-wide">{label}</p>
          <p className="mt-2 text-3xl font-bold font-mono text-white">{value}</p>
        </div>
        <div className={`rounded-lg p-2 ${accent}`}>
          <Icon size={22} className="text-white" />
        </div>
      </div>
      {detail && detail.records.length > 0 && (
        <p className="mt-2 text-xs text-indigo-400 hover:text-indigo-300">
          点击查看 {detail.records.length} 条明细 →
        </p>
      )}
      <div className={`absolute -bottom-8 -right-8 opacity-5 ${accent.replace('bg-', 'text-')}`}>
        <Icon size={120} />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100 relative overflow-hidden">
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 20%, rgba(79,70,229,0.3) 0%, transparent 40%), radial-gradient(circle at 80% 80%, rgba(14,165,233,0.2) 0%, transparent 40%)',
        }}
      />

      <div className="relative">
        <header className="border-b border-slate-800/60 backdrop-blur-sm bg-slate-950/40">
          <div className="max-w-[1800px] mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => navigate('/')}
                className="p-2 rounded-lg border border-slate-700 text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              >
                <ArrowLeft size={18} />
              </button>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-900/50">
                <Warehouse size={22} className="text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white tracking-tight">库存异常周报</h1>
                <p className="text-xs text-slate-400">Weekly Exception Report</p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              {error && (
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-500/15 border border-rose-500/30 text-rose-300 max-w-md">
                  <AlertCircle size={12} />
                  <span className="truncate">{error}</span>
                </div>
              )}
              {loading && (
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                  <div className="w-2.5 h-2.5 rounded-full bg-indigo-400 animate-pulse" />
                  处理中...
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="max-w-[1800px] mx-auto px-6 py-6 space-y-6">
          <section className="rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur p-5">
            <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <Sparkles size={16} className="text-indigo-400" />
              生成周报
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-3">
              <div>
                <label className="flex items-center gap-1 text-xs text-slate-400 mb-1.5">
                  <Calendar size={12} />
                  开始日期
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs text-slate-400 mb-1.5">
                  <Calendar size={12} />
                  结束日期
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs text-slate-400 mb-1.5">
                  <Factory size={12} />
                  供应商
                </label>
                <select
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                  className="w-full bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="">全部供应商</option>
                  {options.suppliers.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs text-slate-400 mb-1.5">
                  <Building2 size={12} />
                  仓库
                </label>
                <select
                  value={warehouse}
                  onChange={(e) => setWarehouse(e.target.value)}
                  className="w-full bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="">全部仓库</option>
                  {options.warehouses.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs text-slate-400 mb-1.5">
                  <Tag size={12} />
                  异常类型
                </label>
                <select
                  value={exceptionType}
                  onChange={(e) => setExceptionType(e.target.value)}
                  className="w-full bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-indigo-500"
                >
                  <option value="">全部类型</option>
                  {Object.entries(EXCEPTION_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="flex items-center gap-1 text-xs text-slate-400 mb-1.5">
                  <FileSpreadsheet size={12} />
                  报告名称（可选）
                </label>
                <input
                  type="text"
                  value={reportName}
                  onChange={(e) => setReportName(e.target.value)}
                  placeholder="自动生成"
                  className="w-full bg-slate-900/70 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <button
                onClick={onGenerateClick}
                disabled={loading}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white font-medium transition-all disabled:opacity-50 shadow-lg shadow-indigo-900/30"
              >
                <Sparkles size={14} />
                生成周报
              </button>
            </div>
          </section>

          {currentReport && (
            <section className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    {currentReport.reportName}
                    <span className="ml-2 inline-flex items-center px-2 py-0.5 text-[11px] rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-mono">
                      v{currentReport.version}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    生成时间: {new Date(currentReport.generatedAt).toLocaleString('zh-CN')}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => exportReport(currentReport.id, 'csv')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-white transition-colors"
                  >
                    <FileSpreadsheet size={14} />
                    导出 CSV
                  </button>
                  <button
                    onClick={() => exportReport(currentReport.id, 'json')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs rounded-lg bg-cyan-600/80 hover:bg-cyan-500 text-white transition-colors"
                  >
                    <FileJson size={14} />
                    导出 JSON
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {renderStatCard(
                  AlertTriangle,
                  '本周新增异常',
                  currentReport.summary.newExceptions,
                  'bg-amber-600',
                  currentReport.details.find((d) => d.category === 'new')
                )}
                {renderStatCard(
                  CheckCircle2,
                  '本周已处理',
                  currentReport.summary.handledExceptions,
                  'bg-emerald-600',
                  currentReport.details.find((d) => d.category === 'handled')
                )}
                {renderStatCard(
                  Clock,
                  '未处理异常',
                  currentReport.summary.unhandledExceptions,
                  'bg-orange-600',
                  currentReport.details.find((d) => d.category === 'unhandled')
                )}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div
                  className="rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur p-5 cursor-pointer hover:border-indigo-500/50 transition-all"
                  onClick={() => {
                    const d = currentReport.details.find((x) => x.category === 'topSku');
                    if (d && d.records.length > 0) openDetail(d);
                  }}
                >
                  <h4 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                    <Package size={16} className="text-indigo-400" />
                    Top SKU
                    {currentReport.details.find((x) => x.category === 'topSku') && (
                      <span className="ml-auto text-xs text-indigo-400">点击查看明细 →</span>
                    )}
                  </h4>
                  <div className="space-y-2">
                    {currentReport.summary.topSkus.length === 0 ? (
                      <div className="text-xs text-slate-500 py-4 text-center">暂无数据</div>
                    ) : (
                      currentReport.summary.topSkus.slice(0, 5).map((s, i) => {
                        const max = currentReport.summary.topSkus[0].count || 1;
                        const pct = (s.count / max) * 100;
                        return (
                          <div key={s.sku} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <span className="text-slate-500 font-mono w-5">#{i + 1}</span>
                                <span className="font-mono text-slate-200">{s.sku}</span>
                                {s.skuName && (
                                  <span className="text-slate-500">{s.skuName}</span>
                                )}
                              </div>
                              <span className="text-slate-300 font-mono">{s.count}</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-900/60 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-indigo-500 to-cyan-500 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>

                <div
                  className="rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur p-5 cursor-pointer hover:border-indigo-500/50 transition-all"
                  onClick={() => {
                    const d = currentReport.details.find((x) => x.category === 'topSupplier');
                    if (d && d.records.length > 0) openDetail(d);
                  }}
                >
                  <h4 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                    <Truck size={16} className="text-indigo-400" />
                    Top 供应商
                    {currentReport.details.find((x) => x.category === 'topSupplier') && (
                      <span className="ml-auto text-xs text-indigo-400">点击查看明细 →</span>
                    )}
                  </h4>
                  <div className="space-y-2">
                    {currentReport.summary.topSuppliers.length === 0 ? (
                      <div className="text-xs text-slate-500 py-4 text-center">暂无数据</div>
                    ) : (
                      currentReport.summary.topSuppliers.slice(0, 5).map((s, i) => {
                        const max = currentReport.summary.topSuppliers[0].count || 1;
                        const pct = (s.count / max) * 100;
                        return (
                          <div key={s.supplier} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <div className="flex items-center gap-2">
                                <span className="text-slate-500 font-mono w-5">#{i + 1}</span>
                                <span className="text-slate-200">{s.supplier}</span>
                              </div>
                              <span className="text-slate-300 font-mono">{s.count}</span>
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-900/60 overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-500 rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              <div
                className="rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur p-5 cursor-pointer hover:border-indigo-500/50 transition-all"
                onClick={() => {
                  const d = currentReport.details.find((x) => x.category === 'processing');
                  if (d && d.records.length > 0) openDetail(d);
                }}
              >
                <h4 className="text-sm font-semibold text-white flex items-center gap-2 mb-4">
                  <BarChart3 size={16} className="text-indigo-400" />
                  处理时效分布
                  <span className="ml-auto text-xs text-indigo-400">点击查看明细 →</span>
                </h4>
                <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                  {[
                    { label: '24 小时内', key: 'under24h', color: 'from-emerald-500 to-green-500' },
                    { label: '1-3 天', key: 'oneToThreeDays', color: 'from-cyan-500 to-sky-500' },
                    { label: '3-7 天', key: 'threeToSevenDays', color: 'from-indigo-500 to-violet-500' },
                    { label: '超过 7 天', key: 'overSevenDays', color: 'from-orange-500 to-amber-500' },
                    { label: '未处理', key: 'unhandled', color: 'from-rose-500 to-red-500' },
                  ].map((item) => {
                    const count =
                      currentReport.summary.processingTimeDistribution[
                        item.key as keyof typeof currentReport.summary.processingTimeDistribution
                      ];
                    const total =
                      currentReport.summary.processingTimeDistribution.under24h +
                      currentReport.summary.processingTimeDistribution.oneToThreeDays +
                      currentReport.summary.processingTimeDistribution.threeToSevenDays +
                      currentReport.summary.processingTimeDistribution.overSevenDays +
                      currentReport.summary.processingTimeDistribution.unhandled;
                    const pct = total > 0 ? (count / total) * 100 : 0;
                    return (
                      <div
                        key={item.key}
                        className="rounded-lg border border-slate-700/60 bg-slate-900/40 p-3"
                      >
                        <div className="text-xs text-slate-400 mb-1">{item.label}</div>
                        <div className="text-2xl font-bold font-mono text-white">{count}</div>
                        <div className="mt-2 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full bg-gradient-to-r ${item.color} rounded-full`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="mt-1 text-[10px] text-slate-500">{pct.toFixed(1)}%</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          <section className="rounded-xl border border-slate-700/60 bg-slate-800/60 backdrop-blur overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-700/60 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <TrendingUp size={18} className="text-indigo-400" />
                历史报告
                <span className="text-xs text-slate-500 font-normal">共 {reports.length} 份</span>
              </h3>
            </div>
            <div className="overflow-x-auto">
              {reports.length === 0 ? (
                <div className="px-4 py-16 text-center text-slate-500 text-sm">
                  暂无历史报告，使用上方筛选条件生成第一份周报
                </div>
              ) : (
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-xs text-slate-400 border-b border-slate-700/60 bg-slate-900/50">
                      <th className="px-4 py-3 text-left font-medium">报告名称</th>
                      <th className="px-4 py-3 text-left font-medium">版本</th>
                      <th className="px-4 py-3 text-left font-medium">日期范围</th>
                      <th className="px-4 py-3 text-left font-medium">筛选</th>
                      <th className="px-4 py-3 text-right font-medium">新增/已处理/未处理</th>
                      <th className="px-4 py-3 text-left font-medium">生成时间</th>
                      <th className="px-4 py-3 text-center font-medium">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reports.map((r) => (
                      <tr
                        key={r.id}
                        className={`border-b border-slate-700/40 hover:bg-slate-900/40 transition-colors ${
                          currentReport?.id === r.id ? 'bg-indigo-950/30' : ''
                        }`}
                      >
                        <td className="px-4 py-3">
                          <button
                            onClick={() => loadReport(r.id)}
                            className="text-left text-xs text-slate-200 hover:text-indigo-300 transition-colors"
                          >
                            {r.reportName}
                          </button>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex px-2 py-0.5 text-[11px] rounded-md bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 font-mono">
                            v{r.version}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-400">
                          {r.startDate} ~ {r.endDate}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-400">
                          {r.supplier && <div className="truncate max-w-[100px]">供应商: {r.supplier}</div>}
                          {r.warehouse && <div className="truncate max-w-[100px]">仓库: {r.warehouse}</div>}
                          {r.exceptionType && (
                            <div>
                              类型: {EXCEPTION_TYPE_LABELS[r.exceptionType as ExceptionType] ?? r.exceptionType}
                            </div>
                          )}
                          {!r.supplier && !r.warehouse && !r.exceptionType && (
                            <span className="text-slate-600">无筛选</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs font-mono text-right">
                          <span className="text-amber-300">{r.newExceptions}</span>
                          <span className="text-slate-600"> / </span>
                          <span className="text-emerald-300">{r.handledExceptions}</span>
                          <span className="text-slate-600"> / </span>
                          <span className="text-orange-300">{r.unhandledExceptions}</span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {new Date(r.generatedAt).toLocaleString('zh-CN')}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => loadReport(r.id)}
                              className="p-1.5 rounded border border-slate-700 text-slate-400 hover:text-indigo-300 hover:border-indigo-500 transition-colors"
                              title="查看"
                            >
                              <TrendingUp size={14} />
                            </button>
                            <button
                              onClick={() => exportReport(r.id, 'csv')}
                              className="p-1.5 rounded border border-slate-700 text-slate-400 hover:text-emerald-300 hover:border-emerald-500 transition-colors"
                              title="导出 CSV"
                            >
                              <FileSpreadsheet size={14} />
                            </button>
                            <button
                              onClick={() => exportReport(r.id, 'json')}
                              className="p-1.5 rounded border border-slate-700 text-slate-400 hover:text-cyan-300 hover:border-cyan-500 transition-colors"
                              title="导出 JSON"
                            >
                              <FileJson size={14} />
                            </button>
                            <button
                              onClick={() => onDelete(r.id)}
                              className="p-1.5 rounded border border-slate-700 text-slate-400 hover:text-rose-300 hover:border-rose-500 transition-colors"
                              title="删除"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <footer className="text-center text-xs text-slate-600 pt-4 pb-6">
            周报配置保存在本地 SQLite 数据库，服务重启后依然保留
          </footer>
        </main>
      </div>

      {conflictReport && (
        <ConflictModal
          existing={conflictReport}
          onCancel={() => setConflictReport(null)}
          onResolve={onResolveConflict}
        />
      )}
      <ReportDetailModal />
    </div>
  );
};

export default WeeklyReportPage;
