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
  bulkInsert(items: Omit<PurchaseOrder, 'id' | 'createdAt'>[], overwrite = false): number {
    const db = getDb();
    const now = new Date().toISOString();
    const norm = (v: unknown) => (v === undefined || v === null ? null : v);

    if (overwrite) {
      const upsertStmt = db.prepare(
        `INSERT INTO purchase_order 
         (po_no, sku, sku_name, quantity, unit, expected_date, supplier, import_batch_id, created_at)
         VALUES (@poNo, @sku, @skuName, @quantity, @unit, @expectedDate, @supplier, @importBatchId, @createdAt)
         ON CONFLICT(po_no, sku) DO UPDATE SET
           sku_name = excluded.sku_name,
           quantity = excluded.quantity,
           unit = excluded.unit,
           expected_date = excluded.expected_date,
           supplier = excluded.supplier,
           import_batch_id = excluded.import_batch_id`
      );
      const tx = db.transaction((pos: typeof items) => {
        let count = 0;
        for (const po of pos) {
          const info = upsertStmt.run({
            poNo: po.poNo,
            sku: po.sku,
            skuName: norm(po.skuName),
            quantity: po.quantity,
            unit: norm(po.unit),
            expectedDate: norm(po.expectedDate),
            supplier: norm(po.supplier),
            importBatchId: po.importBatchId,
            createdAt: now,
          });
          if (info.changes > 0) count++;
        }
        return count;
      });
      return tx(items);
    }

    const stmt = db.prepare(
      `INSERT OR IGNORE INTO purchase_order 
       (po_no, sku, sku_name, quantity, unit, expected_date, supplier, import_batch_id, created_at)
       VALUES (@poNo, @sku, @skuName, @quantity, @unit, @expectedDate, @supplier, @importBatchId, @createdAt)`
    );
    const insertMany = db.transaction((pos: typeof items) => {
      let count = 0;
      for (const po of pos) {
        const info = stmt.run({
          poNo: po.poNo,
          sku: po.sku,
          skuName: norm(po.skuName),
          quantity: po.quantity,
          unit: norm(po.unit),
          expectedDate: norm(po.expectedDate),
          supplier: norm(po.supplier),
          importBatchId: po.importBatchId,
          createdAt: now,
        });
        if (info.changes > 0) count++;
      }
      return count;
    });
    return insertMany(items);
  }

  findConflicts(items: Omit<PurchaseOrder, 'id' | 'createdAt'>[]): Array<{
    key: string;
    existing: PurchaseOrder;
    incoming: Omit<PurchaseOrder, 'id' | 'createdAt'>;
  }> {
    const db = getDb();
    const conflicts: Array<{
      key: string;
      existing: PurchaseOrder;
      incoming: Omit<PurchaseOrder, 'id' | 'createdAt'>;
    }> = [];
    for (const item of items) {
      const key = `${item.poNo}|${item.sku}`;
      const existing = this.findByPoAndSku(item.poNo, item.sku);
      if (existing) {
        conflicts.push({ key, existing, incoming: item });
      }
    }
    return conflicts;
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

  getSupplierFor(poNo: string, sku: string): string | null {
    const db = getDb();
    const row = db.prepare(
      'SELECT supplier FROM purchase_order WHERE po_no = ? AND sku = ?'
    ).get(poNo, sku) as { supplier?: string } | undefined;
    return row?.supplier ?? null;
  }

  getSupplierMap(): Map<string, string> {
    const db = getDb();
    const rows = db.prepare(
      'SELECT po_no, sku, supplier FROM purchase_order WHERE supplier IS NOT NULL'
    ).all() as { po_no: string; sku: string; supplier: string }[];
    const map = new Map<string, string>();
    for (const r of rows) {
      map.set(`${r.po_no}|${r.sku}`, r.supplier);
    }
    return map;
  }
}

export default new PurchaseOrderRepository();
