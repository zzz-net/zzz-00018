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
  bulkInsert(items: Omit<QCRecord, 'id' | 'createdAt'>[], overwrite = false): number {
    const db = getDb();
    const now = new Date().toISOString();
    const norm = (v: unknown) => (v === undefined || v === null ? null : v);

    if (overwrite) {
      const upsertStmt = db.prepare(
        `INSERT INTO qc_record 
         (qc_no, receipt_no, sku, quantity, result, inspector, qc_date, remark, import_batch_id, created_at)
         VALUES (@qcNo, @receiptNo, @sku, @quantity, @result, @inspector, @qcDate, @remark, @importBatchId, @createdAt)
         ON CONFLICT(qc_no, sku) DO UPDATE SET
           receipt_no = excluded.receipt_no,
           quantity = excluded.quantity,
           result = excluded.result,
           inspector = excluded.inspector,
           qc_date = excluded.qc_date,
           remark = excluded.remark,
           import_batch_id = excluded.import_batch_id`
      );
      const tx = db.transaction((itemsTx) => {
        let count = 0;
        for (const q of itemsTx) {
          const info = upsertStmt.run({
            qcNo: q.qcNo,
            receiptNo: q.receiptNo,
            sku: q.sku,
            quantity: norm(q.quantity),
            result: q.result,
            inspector: norm(q.inspector),
            qcDate: norm(q.qcDate),
            remark: norm(q.remark),
            importBatchId: q.importBatchId,
            createdAt: now,
          });
          if (info.changes > 0) count++;
        }
        return count;
      });
      return tx(items);
    }

    const stmt = db.prepare(
      `INSERT OR IGNORE INTO qc_record 
       (qc_no, receipt_no, sku, quantity, result, inspector, qc_date, remark, import_batch_id, created_at)
       VALUES (@qcNo, @receiptNo, @sku, @quantity, @result, @inspector, @qcDate, @remark, @importBatchId, @createdAt)`
    );
    const insertMany = db.transaction((itemsTx) => {
      let count = 0;
      for (const q of itemsTx) {
        const info = stmt.run({
          qcNo: q.qcNo,
          receiptNo: q.receiptNo,
          sku: q.sku,
          quantity: norm(q.quantity),
          result: q.result,
          inspector: norm(q.inspector),
          qcDate: norm(q.qcDate),
          remark: norm(q.remark),
          importBatchId: q.importBatchId,
          createdAt: now,
        });
        if (info.changes > 0) count++;
      }
      return count;
    });
    return insertMany(items);
  }

  findConflicts(items: Omit<QCRecord, 'id' | 'createdAt'>[]): Array<{
    key: string;
    existing: QCRecord;
    incoming: Omit<QCRecord, 'id' | 'createdAt'>;
  }> {
    const conflicts: Array<{
      key: string;
      existing: QCRecord;
      incoming: Omit<QCRecord, 'id' | 'createdAt'>;
    }> = [];
    for (const item of items) {
      const key = `${item.qcNo}|${item.sku}`;
      const existing = this.findByQcNo(item.qcNo, item.sku);
      if (existing) {
        conflicts.push({ key, existing, incoming: item });
      }
    }
    return conflicts;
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

  findResultConflicts(): { receipt_no: string; sku: string }[] {
    const db = getDb();
    return db.prepare(
      `SELECT receipt_no, sku FROM qc_record
       GROUP BY receipt_no, sku HAVING COUNT(DISTINCT result) > 1`
    ).all() as { receipt_no: string; sku: string }[];
  }
}

export default new QCRecordRepository();
