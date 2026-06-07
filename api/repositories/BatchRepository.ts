import { getDb } from '../db/init';
import type { ImportBatch, FileType, BatchStatus } from '../../shared/types';

interface BatchRow {
  id: number;
  file_name: string;
  file_type: FileType;
  record_count: number;
  exception_count: number;
  imported_at: string;
  status: BatchStatus;
  error_message?: string;
}

function rowToBatch(row: BatchRow): ImportBatch {
  return {
    id: row.id,
    fileName: row.file_name,
    fileType: row.file_type,
    recordCount: row.record_count,
    exceptionCount: row.exception_count,
    importedAt: row.imported_at,
    status: row.status,
    errorMessage: row.error_message,
  };
}

export class BatchRepository {
  create(
    fileName: string,
    fileType: FileType,
    status: BatchStatus,
    recordCount = 0,
    exceptionCount = 0,
    errorMessage?: string
  ): ImportBatch {
    const db = getDb();
    const stmt = db.prepare(
      'INSERT INTO import_batch (file_name, file_type, record_count, exception_count, imported_at, status, error_message) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    const now = new Date().toISOString();
    const result = stmt.run(fileName, fileType, recordCount, exceptionCount, now, status, errorMessage ?? null);
    const id = Number(result.lastInsertRowid);
    const row = db.prepare('SELECT * FROM import_batch WHERE id = ?').get(id) as BatchRow;
    return rowToBatch(row);
  }

  updateCounts(id: number, recordCount: number, exceptionCount: number): void {
    const db = getDb();
    db.prepare(
      'UPDATE import_batch SET record_count = ?, exception_count = ? WHERE id = ?'
    ).run(recordCount, exceptionCount, id);
  }

  updateStatus(id: number, status: BatchStatus, errorMessage?: string): void {
    const db = getDb();
    db.prepare(
      'UPDATE import_batch SET status = ?, error_message = ? WHERE id = ?'
    ).run(status, errorMessage ?? null, id);
  }

  findAll(): ImportBatch[] {
    const db = getDb();
    const rows = db.prepare(
      'SELECT * FROM import_batch ORDER BY imported_at DESC'
    ).all() as BatchRow[];
    return rows.map(rowToBatch);
  }

  findById(id: number): ImportBatch | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM import_batch WHERE id = ?').get(id) as BatchRow | undefined;
    return row ? rowToBatch(row) : null;
  }

  delete(id: number): void {
    const db = getDb();
    const tx = db.transaction((batchId: number) => {
      db.prepare('DELETE FROM exception_record WHERE import_batch_id = ?').run(batchId);
      db.prepare('DELETE FROM purchase_order WHERE import_batch_id = ?').run(batchId);
      db.prepare('DELETE FROM receipt_order WHERE import_batch_id = ?').run(batchId);
      db.prepare('DELETE FROM qc_record WHERE import_batch_id = ?').run(batchId);
      db.prepare('DELETE FROM import_batch WHERE id = ?').run(batchId);
    });
    tx(id);
  }
}

export default new BatchRepository();
