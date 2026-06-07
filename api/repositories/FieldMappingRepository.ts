import { getDb } from '../db/init';
import { DEFAULT_FIELD_MAPPING } from '../../shared/types';
import type { FileType, FieldMappingConfig } from '../../shared/types';

interface FieldMappingRow {
  id: number;
  file_type: FileType;
  mappings_json: string;
  updated_at: string;
}

export class FieldMappingRepository {
  getAll(): FieldMappingConfig {
    const db = getDb();
    const rows = db.prepare('SELECT * FROM field_mapping_config').all() as FieldMappingRow[];
    const result: FieldMappingConfig = {
      PO: { ...DEFAULT_FIELD_MAPPING.PO },
      RECEIPT: { ...DEFAULT_FIELD_MAPPING.RECEIPT },
      QC: { ...DEFAULT_FIELD_MAPPING.QC },
    };
    for (const row of rows) {
      try {
        const parsed = JSON.parse(row.mappings_json);
        result[row.file_type] = { ...result[row.file_type], ...parsed };
      } catch {
        // ignore invalid JSON, keep default
      }
    }
    return result;
  }

  getByFileType(fileType: FileType): Record<string, string> {
    const all = this.getAll();
    return all[fileType];
  }

  save(fileType: FileType, mappings: Record<string, string>): void {
    const db = getDb();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO field_mapping_config (file_type, mappings_json, updated_at)
       VALUES (?, ?, ?)
       ON CONFLICT(file_type) DO UPDATE SET mappings_json = excluded.mappings_json, updated_at = excluded.updated_at`
    ).run(fileType, JSON.stringify(mappings), now);
  }

  saveAll(config: FieldMappingConfig): void {
    this.save('PO', config.PO);
    this.save('RECEIPT', config.RECEIPT);
    this.save('QC', config.QC);
  }

  reset(fileType?: FileType): void {
    const db = getDb();
    if (fileType) {
      db.prepare('DELETE FROM field_mapping_config WHERE file_type = ?').run(fileType);
    } else {
      db.prepare('DELETE FROM field_mapping_config').run();
    }
  }
}

export default new FieldMappingRepository();
