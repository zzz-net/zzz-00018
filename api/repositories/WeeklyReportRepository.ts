import { getDb } from '../db/init';
import type {
  WeeklyReport,
  WeeklyReportFilters,
  WeeklyReportSummary,
  WeeklyReportDetail,
  WeeklyReportListItem,
} from '../../shared/types';

interface WeeklyReportRow {
  id: number;
  report_name: string;
  version: number;
  start_date: string;
  end_date: string;
  supplier?: string;
  warehouse?: string;
  exception_type?: string;
  filters_json: string;
  summary_json: string;
  details_json: string;
  generated_at: string;
}

function rowToReport(row: WeeklyReportRow): WeeklyReport {
  return {
    id: row.id,
    reportName: row.report_name,
    version: row.version,
    filters: JSON.parse(row.filters_json) as WeeklyReportFilters,
    summary: JSON.parse(row.summary_json) as WeeklyReportSummary,
    details: JSON.parse(row.details_json) as WeeklyReportDetail[],
    generatedAt: row.generated_at,
  };
}

function rowToListItem(row: WeeklyReportRow): WeeklyReportListItem {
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

export class WeeklyReportRepository {
  findAll(): WeeklyReportListItem[] {
    const db = getDb();
    const rows = db
      .prepare('SELECT * FROM weekly_report ORDER BY generated_at DESC')
      .all() as WeeklyReportRow[];
    return rows.map(rowToListItem);
  }

  findById(id: number): WeeklyReport | null {
    const db = getDb();
    const row = db
      .prepare('SELECT * FROM weekly_report WHERE id = ?')
      .get(id) as WeeklyReportRow | undefined;
    return row ? rowToReport(row) : null;
  }

  findConflicting(
    startDate: string,
    endDate: string,
    supplier?: string,
    warehouse?: string,
    exceptionType?: string
  ): WeeklyReportRow | null {
    const db = getDb();
    const conditions: string[] = ['start_date = ?', 'end_date = ?'];
    const values: (string | number)[] = [startDate, endDate];

    if (supplier) {
      conditions.push('supplier = ?');
      values.push(supplier);
    } else {
      conditions.push('supplier IS NULL');
    }

    if (warehouse) {
      conditions.push('warehouse = ?');
      values.push(warehouse);
    } else {
      conditions.push('warehouse IS NULL');
    }

    if (exceptionType) {
      conditions.push('exception_type = ?');
      values.push(exceptionType);
    } else {
      conditions.push('exception_type IS NULL');
    }

    const where = conditions.join(' AND ');
    const row = db
      .prepare(`SELECT * FROM weekly_report WHERE ${where} ORDER BY version DESC LIMIT 1`)
      .get(...values) as WeeklyReportRow | undefined;
    return row ?? null;
  }

  getNextVersion(
    startDate: string,
    endDate: string,
    supplier?: string,
    warehouse?: string,
    exceptionType?: string
  ): number {
    const existing = this.findConflicting(startDate, endDate, supplier, warehouse, exceptionType);
    if (!existing) return 1;
    return existing.version + 1;
  }

  create(data: {
    reportName: string;
    version: number;
    filters: WeeklyReportFilters;
    summary: WeeklyReportSummary;
    details: WeeklyReportDetail[];
  }): WeeklyReport {
    const db = getDb();
    const now = new Date().toISOString();
    const stmt = db.prepare(
      `INSERT INTO weekly_report
       (report_name, version, start_date, end_date, supplier, warehouse, exception_type,
        filters_json, summary_json, details_json, generated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    const info = stmt.run(
      data.reportName,
      data.version,
      data.filters.startDate,
      data.filters.endDate,
      data.filters.supplier ?? null,
      data.filters.warehouse ?? null,
      data.filters.exceptionType ?? null,
      JSON.stringify(data.filters),
      JSON.stringify(data.summary),
      JSON.stringify(data.details),
      now
    );
    return this.findById(Number(info.lastInsertRowid))!;
  }

  update(id: number, data: {
    reportName: string;
    version: number;
    filters: WeeklyReportFilters;
    summary: WeeklyReportSummary;
    details: WeeklyReportDetail[];
  }): WeeklyReport {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE weekly_report SET
         report_name = ?, version = ?, start_date = ?, end_date = ?,
         supplier = ?, warehouse = ?, exception_type = ?,
         filters_json = ?, summary_json = ?, details_json = ?, generated_at = ?
       WHERE id = ?`
    ).run(
      data.reportName,
      data.version,
      data.filters.startDate,
      data.filters.endDate,
      data.filters.supplier ?? null,
      data.filters.warehouse ?? null,
      data.filters.exceptionType ?? null,
      JSON.stringify(data.filters),
      JSON.stringify(data.summary),
      JSON.stringify(data.details),
      now,
      id
    );
    return this.findById(id)!;
  }

  delete(id: number): void {
    const db = getDb();
    db.prepare('DELETE FROM weekly_report WHERE id = ?').run(id);
  }
}

export default new WeeklyReportRepository();
