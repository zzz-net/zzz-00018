import { getDb } from '../db/init';
import type { PurchaseOrder } from '../../shared/types';

interface PORow {
  id: number;
  po_no: string;
  sku: string;
  sku_name?: string;
  quantity: number;
  unit?: string;
  expected_date?: string;
  supplier?: string;
  import_batch_id: number;
  created_at: string;
}

function rowToPO(row: PORow): PurchaseOrder {
  return {
    id: row.id,
    poNo: row.po_no,
    sku: row.sku,
    skuName: row.sku_name,
    quantity: row.quantity,
    unit: row.unit,
    expectedDate: row.expected_date,
    supplier: row.supplier,
    importBatchId: row.import_batch_id,
    createdAt: row.created_at,
  };
}

export class PurchaseOrderRepository {
  bulkInsert(items: Omit<PurchaseOrder, 'id' | 'createdAt'>[]): number {
    const db = getDb();
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO purchase_order 
       (po_no, sku, sku_name, quantity, unit, expected_date, supplier, import_batch_id, created_at)
       VALUES (@poNo, @sku, @skuName, @quantity, @unit, @expectedDate, @supplier, @importBatchId, @createdAt)`
    );
    const now = new Date().toISOString();
    const normalize = (v: unknown) => (v === undefined ? null : v);
    const insertMany = db.transaction((pos: typeof items) => {
      let count = 0;
      for (const po of pos) {
        const params: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(po)) params[k] = normalize(v);
        params.createdAt = now;
        const info = stmt.run(params);
        if (info.changes > 0) count++;
      }
      return count;
    });
    return insertMany(items);
  }

  findAll(): PurchaseOrder[] {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM purchase_order').all() as PORow[];
    return rows.map(rowToPO);
  }

  findByPoAndSku(poNo: string, sku: string): PurchaseOrder | null {
    const db = getDb();
    const row = db.prepare(
      'SELECT * FROM purchase_order WHERE po_no = ? AND sku = ?'
    ).get(poNo, sku) as PORow | undefined;
    return row ? rowToPO(row) : null;
  }

  findAllSkus(): Set<string> {
    const db = getDb();
    const rows = db.prepare('SELECT DISTINCT sku FROM purchase_order').all() as { sku: string }[];
    return new Set(rows.map((r) => r.sku));
  }

  getTotalCount(): number {
    const db = getDb();
    const row = db.prepare('SELECT COUNT(*) as cnt FROM purchase_order').get() as { cnt: number };
    return row.cnt;
  }

  getTotalQuantity(): number {
    const db = getDb();
    const row = db.prepare('SELECT COALESCE(SUM(quantity), 0) as total FROM purchase_order').get() as { total: number };
    return row.total;
  }
}

export default new PurchaseOrderRepository();
