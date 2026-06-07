import type { FileType } from '../../shared/types';

export interface ValidationResult<T> {
  valid: boolean;
  errors: string[];
  data: T[];
}

export interface PORow {
  poNo: string;
  sku: string;
  skuName?: string;
  quantity: number;
  unit?: string;
  expectedDate?: string;
  supplier?: string;
}

export interface ReceiptRow {
  receiptNo: string;
  poNo: string;
  sku: string;
  quantity: number;
  receivedDate?: string;
  warehouse?: string;
  operator?: string;
}

export interface QCRow {
  qcNo: string;
  receiptNo: string;
  sku: string;
  quantity: number;
  result: 'PASS' | 'FAIL';
  inspector?: string;
  qcDate?: string;
  remark?: string;
}

const PO_REQUIRED_FIELDS = ['poNo', 'sku', 'quantity'];
const RECEIPT_REQUIRED_FIELDS = ['receiptNo', 'poNo', 'sku', 'quantity'];
const QC_REQUIRED_FIELDS = ['qcNo', 'receiptNo', 'sku', 'quantity', 'result'];

function isEmpty(val: unknown): boolean {
  return val === undefined || val === null || String(val).trim() === '';
}

function parseIntSafe(val: unknown): number | null {
  if (isEmpty(val)) return null;
  const n = Number(val);
  return Number.isFinite(n) && Number.isInteger(n) ? n : null;
}

export function validatePO(rows: Record<string, unknown>[]): ValidationResult<PORow> {
  const errors: string[] = [];
  const data: PORow[] = [];

  if (!rows || rows.length === 0) {
    return { valid: false, errors: ['CSV文件为空'], data: [] };
  }

  const headerKeys = Object.keys(rows[0] ?? {});
  const missing = PO_REQUIRED_FIELDS.filter((f) => !headerKeys.includes(f));
  if (missing.length > 0) {
    return { valid: false, errors: [`缺少必填列: ${missing.join(', ')}`], data: [] };
  }

  rows.forEach((row, idx) => {
    const lineNo = idx + 2;
    for (const f of PO_REQUIRED_FIELDS) {
      if (isEmpty(row[f])) {
        errors.push(`第${lineNo}行: ${f} 不能为空`);
      }
    }
    const qty = parseIntSafe(row.quantity);
    if (qty === null) {
      errors.push(`第${lineNo}行: quantity 必须是整数`);
    } else if (qty <= 0) {
      errors.push(`第${lineNo}行: quantity 必须大于0`);
    }
    if (errors.length > 100) return;
    if (!errors.some((e) => e.startsWith(`第${lineNo}行`))) {
      data.push({
        poNo: String(row.poNo).trim(),
        sku: String(row.sku).trim(),
        skuName: row.skuName ? String(row.skuName).trim() : undefined,
        quantity: qty!,
        unit: row.unit ? String(row.unit).trim() : undefined,
        expectedDate: row.expectedDate ? String(row.expectedDate).trim() : undefined,
        supplier: row.supplier ? String(row.supplier).trim() : undefined,
      });
    }
  });

  return { valid: errors.length === 0, errors, data };
}

export function validateReceipt(rows: Record<string, unknown>[]): ValidationResult<ReceiptRow> {
  const errors: string[] = [];
  const data: ReceiptRow[] = [];

  if (!rows || rows.length === 0) {
    return { valid: false, errors: ['CSV文件为空'], data: [] };
  }

  const headerKeys = Object.keys(rows[0] ?? {});
  const missing = RECEIPT_REQUIRED_FIELDS.filter((f) => !headerKeys.includes(f));
  if (missing.length > 0) {
    return { valid: false, errors: [`缺少必填列: ${missing.join(', ')}`], data: [] };
  }

  rows.forEach((row, idx) => {
    const lineNo = idx + 2;
    for (const f of RECEIPT_REQUIRED_FIELDS) {
      if (isEmpty(row[f])) {
        errors.push(`第${lineNo}行: ${f} 不能为空`);
      }
    }
    const qty = parseIntSafe(row.quantity);
    if (qty === null) {
      errors.push(`第${lineNo}行: quantity 必须是整数`);
    } else if (qty <= 0) {
      errors.push(`第${lineNo}行: quantity 必须大于0`);
    }
    if (errors.length > 100) return;
    if (!errors.some((e) => e.startsWith(`第${lineNo}行`))) {
      data.push({
        receiptNo: String(row.receiptNo).trim(),
        poNo: String(row.poNo).trim(),
        sku: String(row.sku).trim(),
        quantity: qty!,
        receivedDate: row.receivedDate ? String(row.receivedDate).trim() : undefined,
        warehouse: row.warehouse ? String(row.warehouse).trim() : undefined,
        operator: row.operator ? String(row.operator).trim() : undefined,
      });
    }
  });

  return { valid: errors.length === 0, errors, data };
}

export function validateQC(rows: Record<string, unknown>[]): ValidationResult<QCRow> {
  const errors: string[] = [];
  const data: QCRow[] = [];

  if (!rows || rows.length === 0) {
    return { valid: false, errors: ['CSV文件为空'], data: [] };
  }

  const headerKeys = Object.keys(rows[0] ?? {});
  const missing = QC_REQUIRED_FIELDS.filter((f) => !headerKeys.includes(f));
  if (missing.length > 0) {
    return { valid: false, errors: [`缺少必填列: ${missing.join(', ')}`], data: [] };
  }

  rows.forEach((row, idx) => {
    const lineNo = idx + 2;
    for (const f of QC_REQUIRED_FIELDS) {
      if (isEmpty(row[f])) {
        errors.push(`第${lineNo}行: ${f} 不能为空`);
      }
    }
    const qty = parseIntSafe(row.quantity);
    if (qty === null) {
      errors.push(`第${lineNo}行: quantity 必须是整数`);
    } else if (qty <= 0) {
      errors.push(`第${lineNo}行: quantity 必须大于0`);
    }
    const resultRaw = String(row.result ?? '').trim().toUpperCase();
    if (resultRaw !== 'PASS' && resultRaw !== 'FAIL') {
      errors.push(`第${lineNo}行: result 必须是 PASS 或 FAIL`);
    }
    if (errors.length > 100) return;
    if (!errors.some((e) => e.startsWith(`第${lineNo}行`))) {
      data.push({
        qcNo: String(row.qcNo).trim(),
        receiptNo: String(row.receiptNo).trim(),
        sku: String(row.sku).trim(),
        quantity: qty!,
        result: resultRaw as 'PASS' | 'FAIL',
        inspector: row.inspector ? String(row.inspector).trim() : undefined,
        qcDate: row.qcDate ? String(row.qcDate).trim() : undefined,
        remark: row.remark ? String(row.remark).trim() : undefined,
      });
    }
  });

  return { valid: errors.length === 0, errors, data };
}

export function validateByType(
  type: FileType,
  rows: Record<string, unknown>[]
): ValidationResult<PORow | ReceiptRow | QCRow> {
  switch (type) {
    case 'PO':
      return validatePO(rows);
    case 'RECEIPT':
      return validateReceipt(rows);
    case 'QC':
      return validateQC(rows);
  }
}
