import { getDb } from '../db/init';
import type {
  ExceptionRecord,
  ExceptionType,
  ReviewStatus,
  ExceptionQueryParams,
  PaginatedResult,
} from '../../shared/types';

interface ExceptionRow {
  id: number;
  type: ExceptionType;
  po_no?: string;
  receipt_no?: string;
  qc_no?: string;
  sku: string;
  sku_name?: string;
  supplier?: string;
  ref_date?: string;
  expected_qty?: number;
  actual_qty?: number;
  diff_qty?: number;
  description: string;
  review_status: ReviewStatus;
  reviewer?: string;
  review_remark?: string;
  reviewed_at?: string;
  import_batch_id: number;
  created_at: string;
  updated_at: string;
}

function rowToException(row: ExceptionRow): ExceptionRecord {
  return {
    id: row.id,
    type: row.type,
    poNo: row.po_no,
    receiptNo: row.receipt_no,
    qcNo: row.qc_no,
    sku: row.sku,
    skuName: row.sku_name,
    supplier: row.supplier,
    refDate: row.ref_date,
    expectedQty: row.expected_qty,
    actualQty: row.actual_qty,
    diffQty: row.diff_qty,
    description: row.description,
    reviewStatus: row.review_status,
    reviewer: row.reviewer,
    reviewRemark: row.review_remark,
    reviewedAt: row.reviewed_at,
    importBatchId: row.import_batch_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class ExceptionRecordRepository {
  bulkInsert(items: Omit<ExceptionRecord, 'id' | 'createdAt' | 'updatedAt'>[]): number {
    const db = getDb();
    const stmt = db.prepare(
      `INSERT INTO exception_record 
       (type, po_no, receipt_no, qc_no, sku, sku_name, supplier, ref_date, expected_qty, actual_qty, diff_qty,
        description, review_status, reviewer, review_remark, reviewed_at, import_batch_id, created_at, updated_at)
       VALUES (@type, @poNo, @receiptNo, @qcNo, @sku, @skuName, @supplier, @refDate, @expectedQty, @actualQty, @diffQty,
               @description, @reviewStatus, @reviewer, @reviewRemark, @reviewedAt, @importBatchId, @createdAt, @updatedAt)`
    );
    const now = new Date().toISOString();
    const norm = (v: unknown) => (v === undefined || v === null ? null : v);
    const insertMany = db.transaction((items) => {
      let count = 0;
      for (const e of items) {
        const info = stmt.run({
          type: e.type,
          poNo: norm(e.poNo),
          receiptNo: norm(e.receiptNo),
          qcNo: norm(e.qcNo),
          sku: e.sku,
          skuName: norm(e.skuName),
          supplier: norm(e.supplier),
          refDate: norm(e.refDate),
          expectedQty: norm(e.expectedQty),
          actualQty: norm(e.actualQty),
          diffQty: norm(e.diffQty),
          description: e.description,
          reviewStatus: e.reviewStatus,
          reviewer: norm(e.reviewer),
          reviewRemark: norm(e.reviewRemark),
          reviewedAt: norm(e.reviewedAt),
          importBatchId: e.importBatchId,
          createdAt: now,
          updatedAt: now,
        });
        if (info.changes > 0) count++;
      }
      return count;
    });
    return insertMany(items);
  }

  findAll(params: ExceptionQueryParams): PaginatedResult<ExceptionRecord> {
    const db = getDb();
    const conditions: string[] = [];
    const values: (string | number)[] = [];

    if (params.type) {
      conditions.push('type = ?');
      values.push(params.type);
    }
    if (params.reviewStatus) {
      conditions.push('review_status = ?');
      values.push(params.reviewStatus);
    }
    if (params.sku) {
      conditions.push('sku LIKE ?');
      values.push(`%${params.sku}%`);
    }
    if (params.supplier) {
      conditions.push('supplier LIKE ?');
      values.push(`%${params.supplier}%`);
    }
    if (params.dateFrom) {
      conditions.push('ref_date >= ?');
      values.push(params.dateFrom);
    }
    if (params.dateTo) {
      conditions.push('ref_date <= ?');
      values.push(params.dateTo);
    }
    if (params.batchId) {
      conditions.push('import_batch_id = ?');
      values.push(params.batchId);
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

    const page = params.page ?? 1;
    const pageSize = params.pageSize ?? 20;
    const offset = (page - 1) * pageSize;

    const countRow = db.prepare(
      `SELECT COUNT(*) as cnt FROM exception_record ${whereClause}`
    ).get(...values) as { cnt: number };

    const rows = db.prepare(
      `SELECT * FROM exception_record ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`
    ).all(...values, pageSize, offset) as ExceptionRow[];

    return {
      data: rows.map(rowToException),
      total: countRow.cnt,
      page,
      pageSize,
    };
  }

  findById(id: number): ExceptionRecord | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM exception_record WHERE id = ?').get(id) as ExceptionRow | undefined;
    return row ? rowToException(row) : null;
  }

  updateReview(
    id: number,
    reviewStatus: ReviewStatus,
    reviewer?: string,
    reviewRemark?: string
  ): void {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE exception_record 
       SET review_status = ?, reviewer = ?, review_remark = ?, reviewed_at = ?, updated_at = ?
       WHERE id = ?`
    ).run(reviewStatus, reviewer ?? null, reviewRemark ?? null, now, now, id);
  }

  deleteByBatchId(batchId: number): void {
    const db = getDb();
    db.prepare('DELETE FROM exception_record WHERE import_batch_id = ?').run(batchId);
  }

  deleteAll(): void {
    const db = getDb();
    db.prepare('DELETE FROM exception_record').run();
  }

  findAllReviewed(): Map<string, { reviewStatus: ReviewStatus; reviewer?: string; reviewRemark?: string; reviewedAt?: string }> {
    const db = getDb();
    const rows = db.prepare(
      `SELECT * FROM exception_record WHERE review_status != 'PENDING'`
    ).all() as ExceptionRow[];
    const keyOf = (r: ExceptionRow) =>
      `${r.type}|${r.po_no ?? ''}|${r.receipt_no ?? ''}|${r.qc_no ?? ''}|${r.sku}`;
    const map = new Map();
    for (const r of rows) {
      map.set(keyOf(r), {
        reviewStatus: r.review_status,
        reviewer: r.reviewer ?? undefined,
        reviewRemark: r.review_remark ?? undefined,
        reviewedAt: r.reviewed_at ?? undefined,
      });
    }
    return map;
  }

  countByStatus(status: ReviewStatus): number {
    const db = getDb();
    const row = db.prepare(
      'SELECT COUNT(*) as cnt FROM exception_record WHERE review_status = ?'
    ).get(status) as { cnt: number };
    return row.cnt;
  }

  countAll(): number {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) as cnt FROM exception_record').get() as { cnt: number };
    return row.cnt;
  }

  countByType(): Record<ExceptionType, number> {
    const db = getDb();
    const types: ExceptionType[] = [
      'NOT_ARRIVED',
      'SHORT_RECEIVE',
      'OVER_RECEIVE',
      'DUPLICATE',
      'QC_FAIL_IN_STOCK',
      'CONFLICT',
      'UNMATCHED_SKU',
    ];
    const result = {} as Record<ExceptionType, number>;
    for (const t of types) {
      const row = db.prepare(
        'SELECT COUNT(*) as cnt FROM exception_record WHERE type = ?'
      ).get(t) as { cnt: number };
      result[t] = row.cnt;
    }
    return result;
  }

  findAllForExport(params: ExceptionQueryParams = {}): ExceptionRecord[] {
    const db = getDb();
    const conditions: string[] = [];
    const values: (string | number)[] = [];

    if (params.type) {
      conditions.push('type = ?');
      values.push(params.type);
    }
    if (params.reviewStatus) {
      conditions.push('review_status = ?');
      values.push(params.reviewStatus);
    }
    if (params.sku) {
      conditions.push('sku LIKE ?');
      values.push(`%${params.sku}%`);
    }
    if (params.supplier) {
      conditions.push('supplier LIKE ?');
      values.push(`%${params.supplier}%`);
    }
    if (params.dateFrom) {
      conditions.push('ref_date >= ?');
      values.push(params.dateFrom);
    }
    if (params.dateTo) {
      conditions.push('ref_date <= ?');
      values.push(params.dateTo);
    }
    if (params.batchId) {
      conditions.push('import_batch_id = ?');
      values.push(params.batchId);
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const rows = db.prepare(
      `SELECT * FROM exception_record ${whereClause} ORDER BY created_at DESC`
    ).all(...values) as ExceptionRow[];
    return rows.map(rowToException);
  }

  findForWeeklyReport(params: {
    startDate: string;
    endDate: string;
    supplier?: string;
    warehouse?: string;
    exceptionType?: ExceptionType;
  }): ExceptionRecord[] {
    const db = getDb();
    const conditions: string[] = [];
    const values: (string | number)[] = [];

    conditions.push('er.created_at >= ?');
    values.push(params.startDate + 'T00:00:00.000Z');
    conditions.push('er.created_at <= ?');
    values.push(params.endDate + 'T23:59:59.999Z');

    if (params.exceptionType) {
      conditions.push('er.type = ?');
      values.push(params.exceptionType);
    }

    const joins: string[] = [];
    if (params.supplier) {
      joins.push('LEFT JOIN purchase_order po ON er.po_no = po.po_no AND er.sku = po.sku');
      conditions.push('po.supplier = ?');
      values.push(params.supplier);
    }
    if (params.warehouse) {
      joins.push('LEFT JOIN receipt_order ro ON er.receipt_no = ro.receipt_no AND er.sku = ro.sku');
      conditions.push('ro.warehouse = ?');
      values.push(params.warehouse);
    }

    const joinStr = joins.join(' ');
    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const rows = db
      .prepare(
        `SELECT DISTINCT er.* FROM exception_record er ${joinStr} ${whereClause} ORDER BY er.created_at DESC`
      )
      .all(...values) as ExceptionRow[];
    return rows.map(rowToException);
  }

  getDistinctSuppliers(): string[] {
    const db = getDb();
    const rows = db
      .prepare('SELECT DISTINCT supplier FROM purchase_order WHERE supplier IS NOT NULL AND supplier != \'\'')
      .all() as { supplier: string }[];
    return rows.map((r) => r.supplier).sort();
  }

  getDistinctWarehouses(): string[] {
    const db = getDb();
    const rows = db
      .prepare('SELECT DISTINCT warehouse FROM receipt_order WHERE warehouse IS NOT NULL AND warehouse != \'\'')
      .all() as { warehouse: string }[];
    return rows.map((r) => r.warehouse).sort();
  }
}

export default new ExceptionRecordRepository();
