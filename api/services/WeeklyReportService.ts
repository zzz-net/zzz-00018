import exceptionRepo from '../repositories/ExceptionRecordRepository';
import purchaseOrderRepo from '../repositories/PurchaseOrderRepository';
import receiptOrderRepo from '../repositories/ReceiptOrderRepository';
import weeklyReportRepo from '../repositories/WeeklyReportRepository';
import logger from './Logger';
import type {
  WeeklyReportFilters,
  WeeklyReportSummary,
  WeeklyReportDetail,
  WeeklyReport,
  WeeklyReportListItem,
  ExceptionRecord,
  ConflictResolution,
} from '../../shared/types';

interface EnrichedException extends ExceptionRecord {
  supplier?: string;
  warehouse?: string;
}

function enrichExceptions(records: ExceptionRecord[]): EnrichedException[] {
  const supplierMap = purchaseOrderRepo.getSupplierMap();
  const warehouseMap = receiptOrderRepo.getWarehouseMap();
  return records.map((r) => ({
    ...r,
    supplier: r.poNo ? supplierMap.get(`${r.poNo}|${r.sku}`) ?? undefined : undefined,
    warehouse: r.receiptNo
      ? warehouseMap.get(`${r.receiptNo}|${r.sku}`) ?? undefined
      : undefined,
  }));
}

function inRange(iso: string | undefined, start: string, end: string): boolean {
  if (!iso) return false;
  return iso >= start + 'T00:00:00.000Z' && iso <= end + 'T23:59:59.999Z';
}

function hoursBetween(a: string, b: string): number {
  return (new Date(b).getTime() - new Date(a).getTime()) / (1000 * 60 * 60);
}

function buildSummary(enriched: EnrichedException[], filters: WeeklyReportFilters): WeeklyReportSummary {
  const { startDate, endDate } = filters;

  const newInWeek = enriched.filter((r) => inRange(r.createdAt, startDate, endDate));
  const handledInWeek = enriched.filter(
    (r) => r.reviewStatus !== 'PENDING' && inRange(r.reviewedAt, startDate, endDate)
  );
  const unhandled = enriched.filter((r) => r.reviewStatus === 'PENDING');

  const skuCounts = new Map<string, { count: number; skuName?: string }>();
  for (const r of enriched) {
    const entry = skuCounts.get(r.sku) ?? { count: 0, skuName: r.skuName };
    entry.count++;
    skuCounts.set(r.sku, entry);
  }
  const topSkus = Array.from(skuCounts.entries())
    .map(([sku, v]) => ({ sku, count: v.count, skuName: v.skuName }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const supplierCounts = new Map<string, number>();
  for (const r of enriched) {
    if (r.supplier) {
      supplierCounts.set(r.supplier, (supplierCounts.get(r.supplier) ?? 0) + 1);
    }
  }
  const topSuppliers = Array.from(supplierCounts.entries())
    .map(([supplier, count]) => ({ supplier, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const dist = { under24h: 0, oneToThreeDays: 0, threeToSevenDays: 0, overSevenDays: 0, unhandled: 0 };
  for (const r of enriched) {
    if (r.reviewStatus === 'PENDING' || !r.reviewedAt) {
      dist.unhandled++;
      continue;
    }
    const hours = hoursBetween(r.createdAt, r.reviewedAt);
    if (hours <= 24) dist.under24h++;
    else if (hours <= 24 * 3) dist.oneToThreeDays++;
    else if (hours <= 24 * 7) dist.threeToSevenDays++;
    else dist.overSevenDays++;
  }

  return {
    newExceptions: newInWeek.length,
    handledExceptions: handledInWeek.length,
    unhandledExceptions: unhandled.length,
    topSkus,
    topSuppliers,
    processingTimeDistribution: dist,
  };
}

function buildDetails(enriched: EnrichedException[], filters: WeeklyReportFilters, summary: WeeklyReportSummary): WeeklyReportDetail[] {
  const { startDate, endDate } = filters;
  const newInWeek = enriched.filter((r) => inRange(r.createdAt, startDate, endDate));
  const handledInWeek = enriched.filter(
    (r) => r.reviewStatus !== 'PENDING' && inRange(r.reviewedAt, startDate, endDate)
  );
  const unhandled = enriched.filter((r) => r.reviewStatus === 'PENDING');

  const topSkuSet = new Set(summary.topSkus.map((s) => s.sku));
  const topSupplierSet = new Set(summary.topSuppliers.map((s) => s.supplier));
  const topSkuRecords = enriched.filter((r) => topSkuSet.has(r.sku));
  const topSupplierRecords = enriched.filter((r) => r.supplier && topSupplierSet.has(r.supplier));

  const processingRecords = enriched.filter(
    (r) => r.reviewStatus !== 'PENDING' && r.reviewedAt
  );

  return [
    { category: 'new', categoryLabel: '本周新增异常', records: newInWeek },
    { category: 'handled', categoryLabel: '本周已处理异常', records: handledInWeek },
    { category: 'unhandled', categoryLabel: '未处理异常', records: unhandled },
    { category: 'topSku', categoryLabel: 'Top SKU 异常明细', records: topSkuRecords },
    { category: 'topSupplier', categoryLabel: 'Top 供应商异常明细', records: topSupplierRecords },
    { category: 'processing', categoryLabel: '处理时效明细', records: processingRecords },
  ];
}

function defaultReportName(filters: WeeklyReportFilters): string {
  const parts = [`库存异常周报 ${filters.startDate} ~ ${filters.endDate}`];
  if (filters.supplier) parts.push(`供应商:${filters.supplier}`);
  if (filters.warehouse) parts.push(`仓库:${filters.warehouse}`);
  if (filters.exceptionType) parts.push(`类型:${filters.exceptionType}`);
  return parts.join(' | ');
}

export class WeeklyReportService {
  listReports(): WeeklyReportListItem[] {
    return weeklyReportRepo.findAll();
  }

  getReport(id: number): WeeklyReport | null {
    return weeklyReportRepo.findById(id);
  }

  deleteReport(id: number): void {
    weeklyReportRepo.delete(id);
    logger.info(`周报已删除`, { reportId: id });
  }

  getSuppliers(): string[] {
    return exceptionRepo.getDistinctSuppliers();
  }

  getWarehouses(): string[] {
    return exceptionRepo.getDistinctWarehouses();
  }

  checkConflict(filters: WeeklyReportFilters): WeeklyReportListItem | null {
    const row = weeklyReportRepo.findConflicting(
      filters.startDate,
      filters.endDate,
      filters.supplier,
      filters.warehouse,
      filters.exceptionType
    );
    if (!row) return null;
    const summary = JSON.parse(row.summary_json) as WeeklyReportSummary;
    return {
      id: row.id,
      reportName: row.report_name,
      version: row.version,
      startDate: row.start_date,
      endDate: row.end_date,
      supplier: row.supplier ?? undefined,
      warehouse: row.warehouse ?? undefined,
      exceptionType: row.exception_type ?? undefined,
      generatedAt: row.generated_at,
      newExceptions: summary.newExceptions,
      handledExceptions: summary.handledExceptions,
      unhandledExceptions: summary.unhandledExceptions,
    };
  }

  generateReport(
    filters: WeeklyReportFilters,
    resolution?: ConflictResolution,
    reportName?: string
  ): { success: boolean; conflict?: boolean; existingReport?: WeeklyReportListItem; report?: WeeklyReport; message?: string } {
    try {
      if (!filters.startDate || !filters.endDate) {
        return { success: false, message: '请选择周报起止日期' };
      }
      if (new Date(filters.startDate) > new Date(filters.endDate)) {
        return { success: false, message: '开始日期不能晚于结束日期' };
      }

      const existing = this.checkConflict(filters);

      if (existing && !resolution) {
        return {
          success: false,
          conflict: true,
          existingReport: existing,
          message: '相同筛选条件的周报已存在，请选择覆盖或另存为新版本',
        };
      }

      const records = exceptionRepo.findForWeeklyReport(filters);
      const enriched = enrichExceptions(records);
      const summary = buildSummary(enriched, filters);
      const details = buildDetails(enriched, filters, summary);
      const name = reportName || defaultReportName(filters);

      let report: WeeklyReport;
      if (existing && resolution === 'overwrite') {
        report = weeklyReportRepo.update(existing.id, {
          reportName: name,
          version: existing.version,
          filters,
          summary,
          details,
        });
        logger.info(`周报已覆盖更新`, { reportId: report.id, version: report.version });
      } else {
        const version = existing
          ? weeklyReportRepo.getNextVersion(
              filters.startDate,
              filters.endDate,
              filters.supplier,
              filters.warehouse,
              filters.exceptionType
            )
          : 1;
        report = weeklyReportRepo.create({
          reportName: name,
          version,
          filters,
          summary,
          details,
        });
        logger.info(`周报已创建`, { reportId: report.id, version });
      }

      return { success: true, report };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error(`生成周报失败`, { filters, error: msg });
      return { success: false, message: '生成周报失败：' + msg };
    }
  }

  exportCsv(reportId: number): string | null {
    try {
      const report = weeklyReportRepo.findById(reportId);
      if (!report) return null;

      const lines: string[] = [];
      lines.push(this.toCsvLine(['库存异常周报']));
      lines.push(this.toCsvLine(['报告名称', report.reportName]));
      lines.push(this.toCsvLine(['版本', report.version]));
      lines.push(this.toCsvLine(['生成时间', report.generatedAt]));
      lines.push(this.toCsvLine([]));

      lines.push(this.toCsvLine(['【筛选条件】']));
      lines.push(this.toCsvLine(['开始日期', report.filters.startDate]));
      lines.push(this.toCsvLine(['结束日期', report.filters.endDate]));
      lines.push(this.toCsvLine(['供应商', report.filters.supplier ?? '全部']));
      lines.push(this.toCsvLine(['仓库', report.filters.warehouse ?? '全部']));
      lines.push(this.toCsvLine(['异常类型', report.filters.exceptionType ?? '全部']));
      lines.push(this.toCsvLine([]));

      lines.push(this.toCsvLine(['【汇总指标】']));
      lines.push(this.toCsvLine(['本周新增异常', report.summary.newExceptions]));
      lines.push(this.toCsvLine(['本周已处理异常', report.summary.handledExceptions]));
      lines.push(this.toCsvLine(['未处理异常', report.summary.unhandledExceptions]));
      lines.push(this.toCsvLine([]));

      lines.push(this.toCsvLine(['处理时效分布']));
      lines.push(this.toCsvLine(['24小时内', report.summary.processingTimeDistribution.under24h]));
      lines.push(this.toCsvLine(['1-3天', report.summary.processingTimeDistribution.oneToThreeDays]));
      lines.push(this.toCsvLine(['3-7天', report.summary.processingTimeDistribution.threeToSevenDays]));
      lines.push(this.toCsvLine(['超过7天', report.summary.processingTimeDistribution.overSevenDays]));
      lines.push(this.toCsvLine(['未处理', report.summary.processingTimeDistribution.unhandled]));
      lines.push(this.toCsvLine([]));

      lines.push(this.toCsvLine(['Top SKU']));
      lines.push(this.toCsvLine(['SKU', 'SKU名称', '异常数']));
      for (const s of report.summary.topSkus) {
        lines.push(this.toCsvLine([s.sku, s.skuName ?? '', s.count]));
      }
      lines.push(this.toCsvLine([]));

      lines.push(this.toCsvLine(['Top 供应商']));
      lines.push(this.toCsvLine(['供应商', '异常数']));
      for (const s of report.summary.topSuppliers) {
        lines.push(this.toCsvLine([s.supplier, s.count]));
      }
      lines.push(this.toCsvLine([]));

      for (const d of report.details) {
        lines.push(this.toCsvLine([`【${d.categoryLabel}】明细 (共 ${d.records.length} 条)` ]));
        lines.push(
          this.toCsvLine([
            'ID', '异常类型', 'SKU', 'SKU名称', '预期数量', '实际数量', '差异数量',
            '描述', '复核状态', '处理人', '备注', '创建时间', '复核时间',
          ])
        );
        for (const r of d.records) {
          lines.push(
            this.toCsvLine([
              r.id, r.type, r.sku, r.skuName ?? '', r.expectedQty ?? '', r.actualQty ?? '', r.diffQty ?? '',
              r.description, r.reviewStatus, r.reviewer ?? '', r.reviewRemark ?? '', r.createdAt, r.reviewedAt ?? '',
            ])
          );
        }
        lines.push(this.toCsvLine([]));
      }

      logger.info(`周报CSV导出成功`, { reportId });
      return '\uFEFF' + lines.join('\r\n');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error(`周报CSV导出失败`, { reportId, error: msg });
      return null;
    }
  }

  exportJson(reportId: number): string | null {
    try {
      const report = weeklyReportRepo.findById(reportId);
      if (!report) return null;
      logger.info(`周报JSON导出成功`, { reportId });
      return JSON.stringify(report, null, 2);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error(`周报JSON导出失败`, { reportId, error: msg });
      return null;
    }
  }

  private toCsvLine(values: (string | number | undefined)[]): string {
    return values
      .map((v) => {
        const s = v === undefined || v === null ? '' : String(v);
        if (s.includes(',') || s.includes('"') || s.includes('\n')) {
          return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
      })
      .join(',');
  }
}

export default new WeeklyReportService();
