import { Request, Response } from 'express';
import purchaseOrderRepo from '../repositories/PurchaseOrderRepository';
import receiptOrderRepo from '../repositories/ReceiptOrderRepository';
import qcRecordRepo from '../repositories/QCRecordRepository';
import exceptionRepo from '../repositories/ExceptionRecordRepository';
import batchRepo from '../repositories/BatchRepository';
import importService from '../services/ImportService';
import type {
  ExceptionQueryParams,
  ExceptionType,
  ReviewStatus,
  FileType,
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
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: '未上传文件' });
        return;
      }
      const result = await importService.import(type, file.originalname, file.buffer);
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

  async exportCsv(req: Request, res: Response) {
    try {
      const params: ExceptionQueryParams = {
        type: (req.query.type as ExceptionType) || undefined,
        reviewStatus: (req.query.reviewStatus as ReviewStatus) || undefined,
        sku: (req.query.sku as string) || undefined,
        batchId: req.query.batchId ? Number(req.query.batchId) : undefined,
      };
      const records = exceptionRepo.findAllForExport(params);
      const header = [
        'ID',
        '异常类型',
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
}

export default new DashboardController();
