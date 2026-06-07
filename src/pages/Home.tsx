import React, { useEffect } from 'react';
import { Warehouse, AlertCircle } from 'lucide-react';
import StatsCards from '../components/StatsCards';
import ImportPanel from '../components/ImportPanel';
import ExceptionTable from '../components/ExceptionTable';
import BatchHistory from '../components/BatchHistory';
import useDashboardStore from '../store/useDashboardStore';

const Home: React.FC = () => {
  const { refreshAll, error, loading } = useDashboardStore();

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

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
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-cyan-500 flex items-center justify-center shadow-lg shadow-indigo-900/50">
                <Warehouse size={22} className="text-white" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-white tracking-tight">
                  到货质检复核看板
                </h1>
                <p className="text-xs text-slate-400">
                  Warehouse QC Review Dashboard
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400">
              {error && (
                <div className="flex items-center gap-1 px-2.5 py-1 rounded-md bg-rose-500/15 border border-rose-500/30 text-rose-300">
                  <AlertCircle size={12} />
                  <span className="max-w-xs truncate">{error}</span>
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
          <StatsCards />

          <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
            <div className="xl:col-span-1 space-y-6">
              <ImportPanel />
            </div>
            <div className="xl:col-span-2">
              <ExceptionTable />
            </div>
            <div className="xl:col-span-1">
              <BatchHistory />
            </div>
          </div>

          <footer className="text-center text-xs text-slate-600 pt-4 pb-6">
            数据保存在本地 SQLite 数据库，重启后保留复核状态、处理人、备注等信息
          </footer>
        </main>
      </div>
    </div>
  );
};

export default Home;
