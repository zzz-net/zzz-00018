import { getDb } from '../db/init';
import type { ImportLogEntry, LogLevel, FileType } from '../../shared/types';

interface LogRow {
  id: number;
  batch_id?: number;
  file_type?: FileType;
  level: LogLevel;
  message: string;
  details?: string;
  created_at: string;
}

function rowToLog(row: LogRow): ImportLogEntry {
  return {
    id: row.id,
    batchId: row.batch_id,
    fileType: row.file_type,
    level: row.level,
    message: row.message,
    details: row.details,
    createdAt: row.created_at,
  };
}

export class ImportLogRepository {
  create(
    level: LogLevel,
    message: string,
    opts: { batchId?: number; fileType?: FileType; details?: string } = {}
  ): ImportLogEntry {
    const db = getDb();
    const now = new Date().toISOString();
    const norm = (v: unknown) => (v === undefined || v === null ? null : v);
    const result = db.prepare(
      `INSERT INTO import_log (batch_id, file_type, level, message, details, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      norm(opts.batchId),
      norm(opts.fileType),
      level,
      message,
      norm(opts.details),
      now
    );
    const id = Number(result.lastInsertRowid);
    const row = db.prepare('SELECT * FROM import_log WHERE id = ?').get(id) as LogRow;
    return rowToLog(row);
  }

  findAll(opts: { batchId?: number; fileType?: FileType; level?: LogLevel; limit?: number } = {}): ImportLogEntry[] {
    const db = getDb();
    const conditions: string[] = [];
    const values: (string | number)[] = [];

    if (opts.batchId) {
      conditions.push('batch_id = ?');
      values.push(opts.batchId);
    }
    if (opts.fileType) {
      conditions.push('file_type = ?');
      values.push(opts.fileType);
    }
    if (opts.level) {
      conditions.push('level = ?');
      values.push(opts.level);
    }

    const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
    const limit = opts.limit ?? 200;

    const rows = db.prepare(
      `SELECT * FROM import_log ${whereClause} ORDER BY created_at DESC LIMIT ?`
    ).all(...values, limit) as LogRow[];
    return rows.map(rowToLog);
  }

  findById(id: number): ImportLogEntry | null {
    const db = getDb();
    const row = db.prepare('SELECT * FROM import_log WHERE id = ?').get(id) as LogRow | undefined;
    return row ? rowToLog(row) : null;
  }

  deleteByBatchId(batchId: number): void {
    const db = getDb();
    db.prepare('DELETE FROM import_log WHERE batch_id = ?').run(batchId);
  }

  clearAll(): void {
    const db = getDb();
    db.prepare('DELETE FROM import_log').run();
  }
}

export default new ImportLogRepository();
