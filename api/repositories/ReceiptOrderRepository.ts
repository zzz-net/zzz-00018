import { getDb } from '../db/init';
import type { ReceiptOrder } from '../../shared/types';

interface ReceiptRow {
  id: number;
  receipt_no: string;
  po_no: string;
  sku: string;
  quantity: number;
  received_date?: string;
  warehouse?: string;
  operator?: string;
  import_batch_id: number;
  created_at: string;
}

function rowToReceipt(row: ReceiptRow): ReceiptOrder {
  return {
    id: row.id,
    receiptNo: row.receipt_no,
    poNo: row.po_no,
    sku: row.sku,
    quantity: row.quantity,
    receivedDate: row.received_date,
    warehouse: row.warehouse,
    operator: row.operator,
    importBatchId: row.import_batch_id,
    createdAt: row.created_at,
  };
}

export class ReceiptOrderRepository {
  bulkInsert(items: Omit<ReceiptOrder, 'id' | 'createdAt'>[]): number {
    const db = getDb();
    const existing = db.prepare(
      'SELECT DISTINCT receipt_no, sku FROM receipt_order'
    ).all() as { receipt_no: string; sku: string }[];
    const existingKeys = new Set(existing.map((r) => `${r.receipt_no}|${r.sku}`));

    const insertStmt = db.prepare(
      `INSERT INTO receipt_order 
       (receipt_no, po_no, sku, quantity, received_date, warehouse, operator, import_batch_id, created_at)
       VALUES (@receiptNo, @poNo, @sku, @quantity, @receivedDate, @warehouse, @operator, @importBatchId, @createdAt)`
    );
    const now = new Date().toISOString();
    const norm = (v: unknown) => (v === undefined || v === null ? null : v);
    const insertMany = db.transaction((items) => {
      let count = 0;
      for (const r of items) {
        const key = `${r.receiptNo}|${r.sku}`;
        if (existingKeys.has(key)) continue;
        const info = insertStmt.run({
          receiptNo: r.receiptNo,
          poNo: r.poNo,
          sku: r.sku,
          quantity: r.quantity,
          receivedDate: norm(r.receivedDate),
          warehouse: norm(r.warehouse),
          operator: norm(r.operator),
          importBatchId: r.importBatchId,
          createdAt: now,
        });
        if (info.changes > 0) count++;
      }
      return count;
    });
    return insertMany(items);
  }

  findAll(): ReceiptOrder[] {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM receipt_order').all() as ReceiptRow[];
    return rows.map(rowToReceipt);
  }

  findByReceiptAndSku(receiptNo: string, sku: string): ReceiptOrder | null {
    const db = getDb();
    const row = db.prepare(
      'SELECT * FROM receipt_order WHERE receipt_no = ? AND sku = ?'
    ).get(receiptNo, sku) as ReceiptRow | undefined;
    return row ? rowToReceipt(row) : null;
  }

  findByReceiptNo(receiptNo: string): ReceiptOrder[] {
    const db = getDb();
    const rows = db.prepare(
      'SELECT * FROM receipt_order WHERE receipt_no = ?'
    ).all(receiptNo) as ReceiptRow[];
    return rows.map(rowToReceipt);
  }

  getTotalCount(): number {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) as cnt FROM receipt_order').get() as { cnt: number };
    return row.cnt;
  }

  getTotalQuantity(): number {
    const db = getDb();
    const row = db.prepare('SELECT COALESCE(SUM(quantity), 0) as total FROM receipt_order').get() as { total: number };
    return row.total;
  }

  groupByPoAndSku(): Map<string, number> {
    const db = getDb();
    const rows = db.prepare(
      'SELECT po_no, sku, SUM(quantity) as total FROM receipt_order GROUP BY po_no, sku'
    ).all() as { po_no: string; sku: string; total: number }[];
    const map = new Map<string, number>();
    for (const r of rows) {
      map.set(`${r.po_no}|${r.sku}`, r.total);
    }
    return map;
  }

  findDuplicates(): { receipt_no: string; sku: string; cnt: number }[] {
    const db = getDb();
    return db.prepare(
      `SELECT receipt_no, sku, COUNT(*) as cnt FROM receipt_order
       GROUP BY receipt_no, sku HAVING COUNT(*) > 1`
    ).all() as { receipt_no: string; sku: string; cnt: number }[];
  }
}

export default new ReceiptOrderRepository();
