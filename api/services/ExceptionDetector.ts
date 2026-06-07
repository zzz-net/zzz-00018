import purchaseOrderRepo from '../repositories/PurchaseOrderRepository';
import receiptOrderRepo from '../repositories/ReceiptOrderRepository';
import qcRecordRepo from '../repositories/QCRecordRepository';
import type { ExceptionRecord, ExceptionType } from '../../shared/types';

type NewException = Omit<ExceptionRecord, 'id' | 'createdAt' | 'updatedAt'>;

function makeException(
  type: ExceptionType,
  sku: string,
  description: string,
  batchId: number,
  opts: Partial<NewException> = {}
): NewException {
  return {
    type,
    sku,
    description,
    importBatchId: batchId,
    reviewStatus: 'PENDING',
    ...opts,
  };
}

export function detectExceptions(batchId: number): NewException[] {
  const exceptions: NewException[] = [];

  const purchaseOrders = purchaseOrderRepo.findAll();
  const receiptOrders = receiptOrderRepo.findAll();
  const qcRecords = qcRecordRepo.findAll();

  const poByPoSku = new Map<string, typeof purchaseOrders[number]>();
  const supplierByPoSku = new Map<string, string>();
  for (const po of purchaseOrders) {
    const key = `${po.poNo}|${po.sku}`;
    poByPoSku.set(key, po);
    if (po.supplier) supplierByPoSku.set(key, po.supplier);
  }

  const supplierBySku = new Map<string, string>();
  const expectedDateByPoSku = new Map<string, string>();
  for (const po of purchaseOrders) {
    const key = `${po.poNo}|${po.sku}`;
    if (po.supplier) supplierBySku.set(po.sku, po.supplier);
    if (po.expectedDate) expectedDateByPoSku.set(key, po.expectedDate);
  }

  const receivedDateByReceiptSku = new Map<string, string>();
  for (const r of receiptOrders) {
    const key = `${r.receiptNo}|${r.sku}`;
    if (r.receivedDate) receivedDateByReceiptSku.set(key, r.receivedDate);
  }

  const qcDateByReceiptSku = new Map<string, string>();
  for (const q of qcRecords) {
    const key = `${q.receiptNo}|${q.sku}`;
    if (q.qcDate) qcDateByReceiptSku.set(key, q.qcDate);
  }

  const poSkus = purchaseOrderRepo.findAllSkus();
  const receiptByPoSku = receiptOrderRepo.groupByPoAndSku();
  const receiptBySku = new Map<string, number>();
  for (const r of receiptOrders) {
    receiptBySku.set(r.sku, (receiptBySku.get(r.sku) ?? 0) + r.quantity);
  }

  for (const po of purchaseOrders) {
    const key = `${po.poNo}|${po.sku}`;
    const received = receiptByPoSku.get(key) ?? 0;
    const supplier = supplierByPoSku.get(key) ?? supplierBySku.get(po.sku);
    const refDate = expectedDateByPoSku.get(key);

    if (received === 0) {
      exceptions.push(
        makeException(
          'NOT_ARRIVED',
          po.sku,
          `采购单 ${po.poNo} 的 SKU ${po.sku}(${po.skuName ?? ''}) 尚未到货，采购数量 ${po.quantity}`,
          batchId,
          {
            poNo: po.poNo,
            skuName: po.skuName,
            supplier,
            refDate,
            expectedQty: po.quantity,
            actualQty: 0,
            diffQty: -po.quantity,
          }
        )
      );
    } else if (received < po.quantity) {
      exceptions.push(
        makeException(
          'SHORT_RECEIVE',
          po.sku,
          `采购单 ${po.poNo} 的 SKU ${po.sku}(${po.skuName ?? ''}) 短收，采购 ${po.quantity}，实收 ${received}，短少 ${po.quantity - received}`,
          batchId,
          {
            poNo: po.poNo,
            skuName: po.skuName,
            supplier,
            refDate,
            expectedQty: po.quantity,
            actualQty: received,
            diffQty: received - po.quantity,
          }
        )
      );
    } else if (received > po.quantity) {
      exceptions.push(
        makeException(
          'OVER_RECEIVE',
          po.sku,
          `采购单 ${po.poNo} 的 SKU ${po.sku}(${po.skuName ?? ''}) 超收，采购 ${po.quantity}，实收 ${received}，超出 ${received - po.quantity}`,
          batchId,
          {
            poNo: po.poNo,
            skuName: po.skuName,
            supplier,
            refDate,
            expectedQty: po.quantity,
            actualQty: received,
            diffQty: received - po.quantity,
          }
        )
      );
    }
  }

  for (const r of receiptOrders) {
    if (!poSkus.has(r.sku)) {
      const supplier = supplierBySku.get(r.sku);
      const refDate = receivedDateByReceiptSku.get(`${r.receiptNo}|${r.sku}`);
      exceptions.push(
        makeException(
          'UNMATCHED_SKU',
          r.sku,
          `收货单 ${r.receiptNo} 的 SKU ${r.sku} 不在任何采购单中，数量 ${r.quantity}`,
          batchId,
          {
            poNo: r.poNo,
            receiptNo: r.receiptNo,
            supplier,
            refDate,
            actualQty: r.quantity,
          }
        )
      );
    }
  }

  const seenReceiptSku = new Set<string>();
  const receiptCount = new Map<string, number>();
  for (const r of receiptOrders) {
    const key = `${r.receiptNo}|${r.sku}`;
    receiptCount.set(key, (receiptCount.get(key) ?? 0) + 1);
  }
  for (const [key, cnt] of receiptCount.entries()) {
    if (cnt > 1) {
      const [receiptNo, sku] = key.split('|');
      if (!seenReceiptSku.has(key)) {
        seenReceiptSku.add(key);
        const supplier = supplierBySku.get(sku);
        const refDate = receivedDateByReceiptSku.get(key);
        exceptions.push(
          makeException(
            'DUPLICATE',
            sku,
            `收货单 ${receiptNo} 的 SKU ${sku} 重复收货 ${cnt} 次`,
            batchId,
            { receiptNo, supplier, refDate }
          )
        );
      }
    }
  }

  const qcByReceiptSku = new Map<string, typeof qcRecords>();
  for (const q of qcRecords) {
    const key = `${q.receiptNo}|${q.sku}`;
    if (!qcByReceiptSku.has(key)) qcByReceiptSku.set(key, []);
    qcByReceiptSku.get(key)!.push(q);
  }

  for (const [key, qcs] of qcByReceiptSku.entries()) {
    const results = new Set(qcs.map((q) => q.result));
    if (results.size > 1) {
      const [receiptNo, sku] = key.split('|');
      const supplier = supplierBySku.get(sku);
      const refDate = qcDateByReceiptSku.get(key);
      exceptions.push(
        makeException(
          'CONFLICT',
          sku,
          `收货单 ${receiptNo} 的 SKU ${sku} 质检结论冲突：${Array.from(results).join('/')}`,
          batchId,
          {
            receiptNo,
            qcNo: qcs[0]?.qcNo,
            supplier,
            refDate,
          }
        )
      );
    }
  }

  const qcReceiptNos = new Set<string>();
  for (const q of qcRecords) {
    qcReceiptNos.add(q.receiptNo);
  }

  for (const r of receiptOrders) {
    const key = `${r.receiptNo}|${r.sku}`;
    const qcs = qcByReceiptSku.get(key) ?? [];
    const hasFail = qcs.some((q) => q.result === 'FAIL');
    if (hasFail) {
      const supplier = supplierBySku.get(r.sku);
      const refDate = qcDateByReceiptSku.get(key) ?? receivedDateByReceiptSku.get(key);
      exceptions.push(
        makeException(
          'QC_FAIL_IN_STOCK',
          r.sku,
          `收货单 ${r.receiptNo} 的 SKU ${r.sku} 质检不合格却已入库，数量 ${r.quantity}`,
          batchId,
          {
            receiptNo: r.receiptNo,
            qcNo: qcs.find((q) => q.result === 'FAIL')?.qcNo,
            supplier,
            refDate,
            actualQty: r.quantity,
          }
        )
      );
    }
  }

  return exceptions;
}

export default detectExceptions;
