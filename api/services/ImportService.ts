import { parse } from 'csv-parse/sync';
import batchRepo from '../repositories/BatchRepository';
import purchaseOrderRepo from '../repositories/PurchaseOrderRepository';
import receiptOrderRepo from '../repositories/ReceiptOrderRepository';
import qcRecordRepo from '../repositories/QCRecordRepository';
import exceptionRepo from '../repositories/ExceptionRecordRepository';
import { validateByType, type ValidationResult } from './CsvValidator';
import { detectExceptions } from './ExceptionDetector';
import type { FileType, ImportBatch } from '../../shared/types';

export interface ImportResult {
  success: boolean;
  batch?: ImportBatch;
  errors?: string[];
  recordCount?: number;
  exceptionCount?: number;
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

export class ImportService {
  async import(fileType: FileType, fileName: string, buffer: Buffer): Promise<ImportResult> {
    let parsedRows: Record<string, unknown>[];
    try {
      parsedRows = parseCsv(buffer);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const batch = batchRepo.create(fileName, fileType, 'FAILED', 0, 0, `CSV解析失败: ${msg}`);
      return { success: false, batch, errors: [`CSV解析失败: ${msg}`] };
    }

    const validation = validateByType(fileType, parsedRows) as ValidationResult<unknown>;
    if (!validation.valid) {
      const batch = batchRepo.create(
        fileName,
        fileType,
        'FAILED',
        0,
        0,
        validation.errors.slice(0, 5).join('; ')
      );
      return { success: false, batch, errors: validation.errors };
    }

    const batch = batchRepo.create(fileName, fileType, 'SUCCESS');

    let recordCount = 0;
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
        recordCount = purchaseOrderRepo.bulkInsert(
          data.map((d) => ({ ...d, importBatchId: batch.id }))
        );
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
        recordCount = receiptOrderRepo.bulkInsert(
          data.map((d) => ({ ...d, importBatchId: batch.id }))
        );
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
        recordCount = qcRecordRepo.bulkInsert(
          data.map((d) => ({ ...d, importBatchId: batch.id }))
        );
      }

      const reviewedBackup = exceptionRepo.findAllReviewed();
      exceptionRepo.deleteAll();
      const newExceptions = detectExceptions(batch.id).map((e) => {
        const key = `${e.type}|${e.poNo ?? ''}|${e.receiptNo ?? ''}|${e.qcNo ?? ''}|${e.sku}`;
        const reviewed = reviewedBackup.get(key);
        return reviewed ? { ...e, ...reviewed } : e;
      });
      const exceptionCount = exceptionRepo.bulkInsert(newExceptions);

      batchRepo.updateCounts(batch.id, recordCount, exceptionCount);

      const updatedBatch = batchRepo.findById(batch.id)!;
      return {
        success: true,
        batch: updatedBatch,
        recordCount,
        exceptionCount,
      };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      batchRepo.updateStatus(batch.id, 'FAILED', msg);
      batchRepo.delete(batch.id);
      return { success: false, errors: [`导入失败: ${msg}`] };
    }
  }
}

export default new ImportService();
