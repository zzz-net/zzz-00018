import { Request, Response } from 'express';
import purchaseOrderRepo from '../repositories/PurchaseOrderRepository';
import receiptOrderRepo from '../repositories/ReceiptOrderRepository';
import qcRecordRepo from '../repositories/QCRecordRepository';
import exceptionRepo from '../repositories/ExceptionRecordRepository';
import batchRepo from '../repositories/BatchRepository';
import fieldMappingRepo from '../repositories/FieldMappingRepository';
import importLogRepo from '../repositories/ImportLogRepository';
import importService from '../services/ImportService';
import type {
  ExceptionQueryParams,
  ExceptionType,
  ReviewStatus,
  FileType,
  FieldMappingConfig,
  SourceRecords,
  ConflictStrategy,
  LogLevel,
} from '../../shared/types';
import { EXCEPTION_TYPE_LABELS } from '../../shared/types';

function toCsvLine(values: (string | number | undefined)[]): string {
  return values
    .map((v) => {
      const s = v === undefined || v === null ? '' : String(v);
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    })
    .join(',');
}

export class DashboardController {
  async getStatistics(_req: Request, res: Response) {
    try {
      const stats = {
        totalPO: purchaseOrderRepo.getTotalCount(),
        totalPOQty: purchaseOrderRepo.getTotalQuantity(),
        totalReceipt: receiptOrderRepo.getTotalCount(),
        totalReceiptQty: receiptOrderRepo.getTotalQuantity(),
        totalQCPass: qcRecordRepo.countByResult('PASS'),
        totalQCFail: qcRecordRepo.countByResult('FAIL'),
        totalExceptions: exceptionRepo.countAll(),
        pendingExceptions: exceptionRepo.countByStatus('PENDING'),
        approvedExceptions: exceptionRepo.countByStatus('APPROVED'),
        rejectedExceptions: exceptionRepo.countByStatus('REJECTED'),
        exceptionsByType: exceptionRepo.countByType(),
      };
      res.json(stats);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async getSuppliers(_req: Request, res: Response) {
    try {
      const suppliers = exceptionRepo.getDistinctSuppliers();
      res.json(suppliers);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async getBatches(_req: Request, res: Response) {
    try {
      const batches = batchRepo.findAll();
      res.json(batches);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async deleteBatch(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id) {
        res.status(400).json({ error: '无效的批次ID' });
        return;
      }
      batchRepo.delete(id);
      res.json({ success: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async getExceptions(req: Request, res: Response) {
    try {
      const params: ExceptionQueryParams = {
        type: (req.query.type as ExceptionType) || undefined,
        reviewStatus: (req.query.reviewStatus as ReviewStatus) || undefined,
        sku: (req.query.sku as string) || undefined,
        supplier: (req.query.supplier as string) || undefined,
        dateFrom: (req.query.dateFrom as string) || undefined,
        dateTo: (req.query.dateTo as string) || undefined,
        batchId: req.query.batchId ? Number(req.query.batchId) : undefined,
        page: req.query.page ? Number(req.query.page) : 1,
        pageSize: req.query.pageSize ? Number(req.query.pageSize) : 20,
      };
      const result = exceptionRepo.findAll(params);
      res.json(result);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async getExceptionSources(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id) {
        res.status(400).json({ error: '无效的异常ID' });
        return;
      }
      const ex = exceptionRepo.findById(id);
      if (!ex) {
        res.status(404).json({ error: '异常记录不存在' });
        return;
      }
      const result: SourceRecords = {
        purchaseOrders: [],
        receiptOrders: [],
        qcRecords: [],
      };
      if (ex.poNo) {
        const po = purchaseOrderRepo.findByPoAndSku(ex.poNo, ex.sku);
        if (po) result.purchaseOrders.push(po);
      }
      if (ex.receiptNo) {
        const ro = receiptOrderRepo.findByReceiptAndSku(ex.receiptNo, ex.sku);
        if (ro) result.receiptOrders.push(ro);
        const ros = receiptOrderRepo.findByReceiptNo(ex.receiptNo);
        for (const r of ros) {
          if (!result.receiptOrders.find((x) => x.id === r.id)) {
            result.receiptOrders.push(r);
          }
        }
        const qcs = qcRecordRepo.findByReceiptNo(ex.receiptNo);
        result.qcRecords.push(...qcs);
      }
      if (ex.qcNo) {
        const qc = qcRecordRepo.findByQcNo(ex.qcNo, ex.sku);
        if (qc && !result.qcRecords.find((x) => x.id === qc.id)) {
          result.qcRecords.push(qc);
        }
      }
      res.json(result);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async patchException(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id) {
        res.status(400).json({ error: '无效的异常ID' });
        return;
      }
      const { reviewStatus, reviewer, reviewRemark } = req.body as {
        reviewStatus: ReviewStatus;
        reviewer?: string;
        reviewRemark?: string;
      };
      if (!reviewStatus || !['PENDING', 'APPROVED', 'REJECTED'].includes(reviewStatus)) {
        res.status(400).json({ error: '无效的复核状态' });
        return;
      }
      exceptionRepo.updateReview(id, reviewStatus, reviewer, reviewRemark);
      const updated = exceptionRepo.findById(id);
      res.json(updated);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async importFile(req: Request, res: Response) {
    try {
      const type = req.body?.type as FileType | undefined;
      if (!type || !['PO', 'RECEIPT', 'QC'].includes(type)) {
        res.status(400).json({ error: '无效的文件类型，必须是 PO / RECEIPT / QC' });
        return;
      }
      const strategy = (req.body?.strategy as ConflictStrategy) || 'SKIP';
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: '未上传文件' });
        return;
      }
      const result = await importService.import(type, file.originalname, file.buffer, strategy);
      if (!result.success) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async checkImportConflict(req: Request, res: Response) {
    try {
      const type = req.body?.type as FileType | undefined;
      if (!type || !['PO', 'RECEIPT', 'QC'].includes(type)) {
        res.status(400).json({ error: '无效的文件类型' });
        return;
      }
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: '未上传文件' });
        return;
      }
      const result = await importService.checkConflict(type, file.originalname, file.buffer);
      res.json(result);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async exportCsv(req: Request, res: Response) {
    try {
      const params: ExceptionQueryParams = {
        type: (req.query.type as ExceptionType) || undefined,
        reviewStatus: (req.query.reviewStatus as ReviewStatus) || undefined,
        sku: (req.query.sku as string) || undefined,
        supplier: (req.query.supplier as string) || undefined,
        dateFrom: (req.query.dateFrom as string) || undefined,
        dateTo: (req.query.dateTo as string) || undefined,
        batchId: req.query.batchId ? Number(req.query.batchId) : undefined,
      };
      const records = exceptionRepo.findAllForExport(params);
      const header = [
        'ID',
        '异常类型',
        '供应商',
        '参考日期',
        '采购单号',
        '收货单号',
        '质检单号',
        'SKU',
        'SKU名称',
        '预期数量',
        '实际数量',
        '差异数量',
        '描述',
        '复核状态',
        '处理人',
        '备注',
        '复核时间',
        '导入批次',
        '创建时间',
        '更新时间',
      ];
      const lines = [toCsvLine(header)];
      for (const r of records) {
        lines.push(
          toCsvLine([
            r.id,
            EXCEPTION_TYPE_LABELS[r.type] ?? r.type,
            r.supplier,
            r.refDate,
            r.poNo,
            r.receiptNo,
            r.qcNo,
            r.sku,
            r.skuName,
            r.expectedQty,
            r.actualQty,
            r.diffQty,
            r.description,
            r.reviewStatus,
            r.reviewer,
            r.reviewRemark,
            r.reviewedAt,
            r.importBatchId,
            r.createdAt,
            r.updatedAt,
          ])
        );
      }
      const csv = '\uFEFF' + lines.join('\r\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="exceptions.csv"');
      res.send(csv);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async getFieldMapping(_req: Request, res: Response) {
    try {
      const config = fieldMappingRepo.getAll();
      res.json(config);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async saveFieldMapping(req: Request, res: Response) {
    try {
      const body = req.body as Partial<FieldMappingConfig> | { fileType: FileType; mappings: Record<string, string> };
      if ('fileType' in body && 'mappings' in body) {
        if (!body.fileType || !['PO', 'RECEIPT', 'QC'].includes(body.fileType)) {
          res.status(400).json({ error: '无效的文件类型' });
          return;
        }
        fieldMappingRepo.save(body.fileType, body.mappings);
      } else {
        const config = body as FieldMappingConfig;
        if (config.PO) fieldMappingRepo.save('PO', config.PO);
        if (config.RECEIPT) fieldMappingRepo.save('RECEIPT', config.RECEIPT);
        if (config.QC) fieldMappingRepo.save('QC', config.QC);
      }
      const updated = fieldMappingRepo.getAll();
      res.json({ success: true, config: updated });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async resetFieldMapping(req: Request, res: Response) {
    try {
      const fileType = req.query.fileType as FileType | undefined;
      if (fileType && !['PO', 'RECEIPT', 'QC'].includes(fileType)) {
        res.status(400).json({ error: '无效的文件类型' });
        return;
      }
      fieldMappingRepo.reset(fileType);
      const updated = fieldMappingRepo.getAll();
      res.json({ success: true, config: updated });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }

  async getImportLogs(req: Request, res: Response) {
    try {
      const batchId = req.query.batchId ? Number(req.query.batchId) : undefined;
      const fileType = (req.query.fileType as FileType) || undefined;
      const level = (req.query.level as LogLevel) || undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 200;
      const logs = importLogRepo.findAll({ batchId, fileType, level, limit });
      res.json(logs);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      res.status(500).json({ error: msg });
    }
  }
}

export default new DashboardController();
