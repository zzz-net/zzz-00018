import { getDb } from '../db/init';
import type { QCRecord } from '../../shared/types';

interface QCRow {
  id: number;
  qc_no: string;
  receipt_no: string;
  sku: string;
  quantity: number;
  result: 'PASS' | 'FAIL';
  inspector?: string;
  qc_date?: string;
  remark?: string;
  import_batch_id: number;
  created_at: string;
}

function rowToQC(row: QCRow): QCRecord {
  return {
    id: row.id,
    qcNo: row.qc_no,
    receiptNo: row.receipt_no,
    sku: row.sku,
    quantity: row.quantity,
    result: row.result,
    inspector: row.inspector,
    qcDate: row.qc_date,
    remark: row.remark,
    importBatchId: row.import_batch_id,
    createdAt: row.created_at,
  };
}

export class QCRecordRepository {
  bulkInsert(items: Omit<QCRecord, 'id' | 'createdAt'>[]): number {
    const db = getDb();
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO qc_record 
       (qc_no, receipt_no, sku, quantity, result, inspector, qc_date, remark, import_batch_id, created_at)
       VALUES (@qcNo, @receiptNo, @sku, @quantity, @result, @inspector, @qcDate, @remark, @importBatchId, @createdAt)`
    );
    const now = new Date().toISOString();
    const normalize = (v: unknown) => (v === undefined ? null : v);
    const insertMany = db.transaction((items) => {
      let count = 0;
      for (const q of items) {
        const params: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(q)) params[k] = normalize(v);
        params.createdAt = now;
        const info = stmt.run(params);
        if (info.changes > 0) count++;
      }
      return count;
    });
    return insertMany(items);
  }

  findAll(): QCRecord[] {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM qc_record').all() as QCRow[];
    return rows.map(rowToQC);
  }

  findByQcNo(qcNo: string, sku: string): QCRecord | null {
    const db = getDb();
    const row = db.prepare(
      'SELECT * FROM qc_record WHERE qc_no = ? AND sku = ?'
    ).get(qcNo, sku) as QCRow | undefined;
    return row ? rowToQC(row) : null;
  }

  findByReceiptNo(receiptNo: string): QCRecord[] {
    const db = getDb();
    const rows = db.prepare(
      'SELECT * FROM qc_record WHERE receipt_no = ?'
    ).all(receiptNo) as QCRow[];
    return rows.map(rowToQC);
  }

  countByResult(result: 'PASS' | 'FAIL'): number {
    const db = getDb();
    const row = db.prepare(
      'SELECT COUNT(*) as cnt FROM qc_record WHERE result = ?'
    ).get(result) as { cnt: number };
    return row.cnt;
  }

  findConflicts(): { receipt_no: string; sku: string }[] {
    const db = getDb();
    return db.prepare(
      `SELECT receipt_no, sku FROM qc_record
       GROUP BY receipt_no, sku HAVING COUNT(DISTINCT result) > 1`
    ).all() as { receipt_no: string; sku: string }[];
  }
}

export default new QCRecordRepository();
