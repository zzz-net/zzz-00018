import { parse } from 'csv-parse/sync';
import batchRepo from '../repositories/BatchRepository';
import purchaseOrderRepo from '../repositories/PurchaseOrderRepository';
import receiptOrderRepo from '../repositories/ReceiptOrderRepository';
import qcRecordRepo from '../repositories/QCRecordRepository';
import exceptionRepo from '../repositories/ExceptionRecordRepository';
import fieldMappingRepo from '../repositories/FieldMappingRepository';
import importLogRepo from '../repositories/ImportLogRepository';
import { validateByType, type ValidationResult } from './CsvValidator';
import { detectExceptions } from './ExceptionDetector';
import type {
  FileType,
  ImportBatch,
  ConflictStrategy,
  ImportConflictResult,
  DuplicateConflict,
} from '../../shared/types';

export interface ImportResult {
  success: boolean;
  batch?: ImportBatch;
  errors?: string[];
  recordCount?: number;
  exceptionCount?: number;
  conflict?: ImportConflictResult;
  duplicateCount?: number;
  newCount?: number;
}

function parseCsv(buffer: Buffer): Record<string, unknown>[] {
  return parse(buffer.toString('utf-8'), {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
    relax_column_count: true,
  });
}

function buildConflictInfo(
  fileType: FileType,
  conflicts: Array<{ key: string }>,
): DuplicateConflict {
  const keyName =
    fileType === 'PO'
      ? 'poNo + sku'
      : fileType === 'RECEIPT'
        ? 'receiptNo + sku'
        : 'qcNo + sku';
  const samples = conflicts.slice(0, 5).map((c) => c.key);
  return {
    fileType,
    keyName,
    count: conflicts.length,
    samples,
  };
}

export class ImportService {
  async checkConflict(
    fileType: FileType,
    fileName: string,
    buffer: Buffer
  ): Promise<ImportConflictResult> {
    let parsedRows: Record<string, unknown>[];
    try {
      parsedRows = parseCsv(buffer);
    } catch (e) {
      return { hasConflict: false, conflicts: [], totalDuplicateCount: 0, newCount: 0 };
    }

    const mapping = fieldMappingRepo.getAll();
    const validation = validateByType(fileType, parsedRows, mapping) as ValidationResult<unknown>;
    if (!validation.valid) {
      return { hasConflict: false, conflicts: [], totalDuplicateCount: 0, newCount: 0 };
    }

    let conflicts: Array<{ key: string }> = [];
    let totalCount = 0;

    if (fileType === 'PO') {
      const data = validation.data as Array<{
        poNo: string; sku: string; skuName?: string; quantity: number;
        expectedDate?: string; supplier?: string;
      }>;
      totalCount = data.length;
      const withBatch = data.map((d) => ({ ...d, importBatchId: 0 }));
      conflicts = purchaseOrderRepo.findConflicts(withBatch).map((c) => ({ key: c.key }));
    } else if (fileType === 'RECEIPT') {
      const data = validation.data as Array<{
        receiptNo: string; poNo: string; sku: string; quantity: number;
        receivedDate?: string; warehouse?: string;
      }>;
      totalCount = data.length;
      const withBatch = data.map((d) => ({ ...d, importBatchId: 0 }));
      conflicts = receiptOrderRepo.findConflicts(withBatch).map((c) => ({ key: c.key }));
    } else if (fileType === 'QC') {
      const data = validation.data as Array<{
        qcNo: string; receiptNo: string; sku: string; quantity: number;
        result: 'PASS' | 'FAIL'; qcDate?: string; remark?: string;
      }>;
      totalCount = data.length;
      const withBatch = data.map((d) => ({ ...d, importBatchId: 0 }));
      conflicts = qcRecordRepo.findConflicts(withBatch).map((c) => ({ key: c.key }));
    }

    const totalDuplicateCount = conflicts.length;
    const newCount = Math.max(0, totalCount - totalDuplicateCount);

    if (totalDuplicateCount === 0) {
      return { hasConflict: false, conflicts: [], totalDuplicateCount: 0, newCount };
    }

    return {
      hasConflict: true,
      conflicts: [buildConflictInfo(fileType, conflicts)],
      totalDuplicateCount,
      newCount,
    };
  }

  async import(
    fileType: FileType,
    fileName: string,
    buffer: Buffer,
    strategy: ConflictStrategy = 'SKIP'
  ): Promise<ImportResult> {
    const overwrite = strategy === 'OVERWRITE';
    let parsedRows: Record<string, unknown>[];
    try {
      parsedRows = parseCsv(buffer);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const batch = batchRepo.create(fileName, fileType, 'FAILED', 0, 0, `CSV解析失败: ${msg}`);
      importLogRepo.create('ERROR', `CSV解析失败: ${msg}`, { batchId: batch.id, fileType });
      return { success: false, batch, errors: [`CSV解析失败: ${msg}`] };
    }

    importLogRepo.create('INFO', `开始解析 ${fileName}，共 ${parsedRows.length} 行`, { fileType });

    const mapping = fieldMappingRepo.getAll();
    const validation = validateByType(fileType, parsedRows, mapping) as ValidationResult<unknown>;
    if (!validation.valid) {
      const batch = batchRepo.create(
        fileName,
        fileType,
        'FAILED',
        0,
        0,
        validation.errors.slice(0, 5).join('; ')
      );
      importLogRepo.create('ERROR', '字段校验失败', {
        batchId: batch.id,
        fileType,
        details: validation.errors.join('\n'),
      });
      return { success: false, batch, errors: validation.errors };
    }

    importLogRepo.create('INFO', '字段校验通过', { fileType });

    const batch = batchRepo.create(fileName, fileType, 'SUCCESS');

    let recordCount = 0;
    let duplicateCount = 0;
    try {
      if (fileType === 'PO') {
        const data = validation.data as Array<{
          poNo: string;
          sku: string;
          skuName?: string;
          quantity: number;
          unit?: string;
          expectedDate?: string;
          supplier?: string;
        }>;
        const mappedData = data.map((d) => ({ ...d, importBatchId: batch.id }));
        if (!overwrite) {
          const conflicts = purchaseOrderRepo.findConflicts(mappedData);
          duplicateCount = conflicts.length;
          if (conflicts.length > 0) {
            importLogRepo.create('WARN', `检测到 ${conflicts.length} 条重复采购单，已跳过`, {
              batchId: batch.id,
              fileType,
              details: conflicts.map((c) => c.key).join(', '),
            });
          }
        }
        recordCount = purchaseOrderRepo.bulkInsert(mappedData, overwrite);
      } else if (fileType === 'RECEIPT') {
        const data = validation.data as Array<{
          receiptNo: string;
          poNo: string;
          sku: string;
          quantity: number;
          receivedDate?: string;
          warehouse?: string;
          operator?: string;
        }>;
        const mappedData = data.map((d) => ({ ...d, importBatchId: batch.id }));
        if (!overwrite) {
          const conflicts = receiptOrderRepo.findConflicts(mappedData);
          duplicateCount = conflicts.length;
          if (conflicts.length > 0) {
            importLogRepo.create('WARN', `检测到 ${conflicts.length} 条重复收货单，已跳过`, {
              batchId: batch.id,
              fileType,
              details: conflicts.map((c) => c.key).join(', '),
            });
          }
        }
        recordCount = receiptOrderRepo.bulkInsert(mappedData, overwrite);
      } else if (fileType === 'QC') {
        const data = validation.data as Array<{
          qcNo: string;
          receiptNo: string;
          sku: string;
          quantity: number;
          result: 'PASS' | 'FAIL';
          inspector?: string;
          qcDate?: string;
          remark?: string;
        }>;
        const mappedData = data.map((d) => ({ ...d, importBatchId: batch.id }));
        if (!overwrite) {
          const conflicts = qcRecordRepo.findConflicts(mappedData);
          duplicateCount = conflicts.length;
          if (conflicts.length > 0) {
            importLogRepo.create('WARN', `检测到 ${conflicts.length} 条重复质检记录，已跳过`, {
              batchId: batch.id,
              fileType,
              details: conflicts.map((c) => c.key).join(', '),
            });
          }
        }
        recordCount = qcRecordRepo.bulkInsert(mappedData, overwrite);
      }

      importLogRepo.create('INFO', `入库 ${recordCount} 条记录，重复 ${duplicateCount} 条`, {
        batchId: batch.id,
        fileType,
      });

      const reviewedBackup = exceptionRepo.findAllReviewed();
      exceptionRepo.deleteAll();
      const newExceptions = detectExceptions(batch.id).map((e) => {
        const key = `${e.type}|${e.poNo ?? ''}|${e.receiptNo ?? ''}|${e.qcNo ?? ''}|${e.sku}`;
        const reviewed = reviewedBackup.get(key);
        return reviewed ? { ...e, ...reviewed } : e;
      });
      const exceptionCount = exceptionRepo.bulkInsert(newExceptions);

      importLogRepo.create('INFO', `检测到 ${exceptionCount} 条异常`, {
        batchId: batch.id,
        fileType,
      });

      batchRepo.updateCounts(batch.id, recordCount, exceptionCount);

      const updatedBatch = batchRepo.findById(batch.id)!;
      const result: ImportResult = {
        success: true,
        batch: updatedBatch,
        recordCount,
        exceptionCount,
        duplicateCount,
        newCount: recordCount,
      };
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      batchRepo.updateStatus(batch.id, 'FAILED', msg);
      importLogRepo.create('ERROR', `导入失败: ${msg}`, {
        batchId: batch.id,
        fileType,
      });
      batchRepo.delete(batch.id);
      return { success: false, errors: [`导入失败: ${msg}`] };
    }
  }
}

export default new ImportService();
