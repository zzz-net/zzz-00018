import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = path.resolve(__dirname, '../../data/warehouse.db');

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initSchema(db);
  }
  return db;
}

function initSchema(database: Database.Database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS import_batch (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL CHECK (file_type IN ('PO', 'RECEIPT', 'QC')),
      record_count INTEGER NOT NULL DEFAULT 0,
      exception_count INTEGER NOT NULL DEFAULT 0,
      imported_at TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'FAILED')),
      error_message TEXT
    );

    CREATE TABLE IF NOT EXISTS purchase_order (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      po_no TEXT NOT NULL,
      sku TEXT NOT NULL,
      sku_name TEXT,
      quantity INTEGER NOT NULL,
      unit TEXT,
      expected_date TEXT,
      supplier TEXT,
      import_batch_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(po_no, sku),
      FOREIGN KEY (import_batch_id) REFERENCES import_batch(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS receipt_order (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_no TEXT NOT NULL,
      po_no TEXT NOT NULL,
      sku TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      received_date TEXT,
      warehouse TEXT,
      operator TEXT,
      import_batch_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(receipt_no, sku),
      FOREIGN KEY (import_batch_id) REFERENCES import_batch(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS qc_record (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      qc_no TEXT NOT NULL,
      receipt_no TEXT NOT NULL,
      sku TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      result TEXT NOT NULL CHECK (result IN ('PASS', 'FAIL')),
      inspector TEXT,
      qc_date TEXT,
      remark TEXT,
      import_batch_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      UNIQUE(qc_no, sku),
      FOREIGN KEY (import_batch_id) REFERENCES import_batch(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS exception_record (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      po_no TEXT,
      receipt_no TEXT,
      qc_no TEXT,
      sku TEXT NOT NULL,
      sku_name TEXT,
      expected_qty INTEGER,
      actual_qty INTEGER,
      diff_qty INTEGER,
      description TEXT NOT NULL,
      review_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED')),
      reviewer TEXT,
      review_remark TEXT,
      reviewed_at TEXT,
      import_batch_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (import_batch_id) REFERENCES import_batch(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_exception_type ON exception_record(type);
    CREATE INDEX IF NOT EXISTS idx_exception_status ON exception_record(review_status);
    CREATE INDEX IF NOT EXISTS idx_exception_sku ON exception_record(sku);
    CREATE INDEX IF NOT EXISTS idx_po_sku ON purchase_order(sku);
    CREATE INDEX IF NOT EXISTS idx_receipt_sku ON receipt_order(sku);
    CREATE INDEX IF NOT EXISTS idx_qc_sku ON qc_record(sku);
  `);
}

export default getDb;
