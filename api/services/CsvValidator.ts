import type { FileType } from '../../shared/types';
import {
  DEFAULT_FIELD_MAPPING,
  PO_STANDARD_FIELDS,
  RECEIPT_STANDARD_FIELDS,
  QC_STANDARD_FIELDS,
} from '../../shared/types';
import type { FieldMappingConfig } from '../../shared/types';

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
}

export interface QCRow {
  qcNo: string;
  receiptNo: string;
  sku: string;
  quantity?: number;
  result: 'PASS' | 'FAIL';
  qcDate?: string;
  remark?: string;
}

const PO_REQUIRED_FIELDS = ['poNo', 'sku', 'quantity'];
const RECEIPT_REQUIRED_FIELDS = ['receiptNo', 'poNo', 'sku', 'quantity'];
const QC_REQUIRED_FIELDS = ['qcNo', 'receiptNo', 'sku', 'result'];

export function applyFieldMapping(
  fileType: FileType,
  rows: Record<string, unknown>[],
  mappingConfig?: FieldMappingConfig
): Record<string, unknown>[] {
  const mapping = mappingConfig?.[fileType] ?? DEFAULT_FIELD_MAPPING[fileType];
  if (!rows || rows.length === 0) return rows;

  const reverseMap = new Map<string, string>();
  for (const [standardField, csvColumn] of Object.entries(mapping)) {
    if (csvColumn && csvColumn.trim()) {
      reverseMap.set(csvColumn.trim(), standardField);
    }
  }

  return rows.map((row) => {
    const remapped: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(row)) {
      const standardKey = reverseMap.get(key.trim()) ?? key;
      remapped[standardKey] = value;
    }
    return remapped;
  });
}

export function getMappedRequiredFields(
  fileType: FileType,
  mappingConfig?: FieldMappingConfig
): { standard: string[]; csvColumns: string[] } {
  const mapping = mappingConfig?.[fileType] ?? DEFAULT_FIELD_MAPPING[fileType];
  const internalMap = STANDARD_TO_INTERNAL[fileType];
  const internalToStandard = new Map<string, string>();
  for (const [std, internal] of Object.entries(internalMap)) {
    internalToStandard.set(internal, std);
  }
  let requiredInternal: string[];
  switch (fileType) {
    case 'PO':
      requiredInternal = PO_REQUIRED_FIELDS;
      break;
    case 'RECEIPT':
      requiredInternal = RECEIPT_REQUIRED_FIELDS;
      break;
    case 'QC':
      requiredInternal = QC_REQUIRED_FIELDS;
      break;
  }
  const csvColumns = requiredInternal
    .map((internal) => {
      const standard = internalToStandard.get(internal) ?? internal;
      return mapping[standard] ?? standard;
    })
    .filter((c) => c && c.trim());
  return { standard: requiredInternal, csvColumns };
}

function isEmpty(val: unknown): boolean {
  return val === undefined || val === null || String(val).trim() === '';
}

function parseIntSafe(val: unknown): number | null {
  if (isEmpty(val)) return null;
  const n = Number(val);
  return Number.isFinite(n) && Number.isInteger(n) ? n : null;
}

export function validatePO(
  rows: Record<string, unknown>[],
  columnLabels?: Map<string, string>
): ValidationResult<PORow> {
  const errors: string[] = [];
  const data: PORow[] = [];
  const label = (field: string) => columnLabels?.get(field) ?? field;

  if (!rows || rows.length === 0) {
    return { valid: false, errors: ['CSV文件为空'], data: [] };
  }

  const headerKeys = Object.keys(rows[0] ?? {});
  const missing = PO_REQUIRED_FIELDS.filter((f) => !headerKeys.includes(f));
  if (missing.length > 0) {
    return { valid: false, errors: [`缺少必填列: ${missing.map(label).join(', ')}`], data: [] };
  }

  rows.forEach((row, idx) => {
    const lineNo = idx + 2;
    for (const f of PO_REQUIRED_FIELDS) {
      if (isEmpty(row[f])) {
        errors.push(`第${lineNo}行: ${label(f)} 不能为空`);
      }
    }
    const qty = parseIntSafe(row.quantity);
    if (qty === null) {
      errors.push(`第${lineNo}行: ${label('quantity')} 必须是整数`);
    } else if (qty <= 0) {
      errors.push(`第${lineNo}行: ${label('quantity')} 必须大于0`);
    }
    if (errors.length > 100) return;
    if (!errors.some((e) => e.startsWith(`第${lineNo}行`))) {
      data.push({
        poNo: String(row.poNo).trim(),
        sku: String(row.sku).trim(),
        skuName: row.skuName ? String(row.skuName).trim() : undefined,
        quantity: qty!,
        expectedDate: row.expectedDate ? String(row.expectedDate).trim() : undefined,
        supplier: row.supplier ? String(row.supplier).trim() : undefined,
      });
    }
  });

  return { valid: errors.length === 0, errors, data };
}

export function validateReceipt(
  rows: Record<string, unknown>[],
  columnLabels?: Map<string, string>
): ValidationResult<ReceiptRow> {
  const errors: string[] = [];
  const data: ReceiptRow[] = [];
  const label = (field: string) => columnLabels?.get(field) ?? field;

  if (!rows || rows.length === 0) {
    return { valid: false, errors: ['CSV文件为空'], data: [] };
  }

  const headerKeys = Object.keys(rows[0] ?? {});
  const missing = RECEIPT_REQUIRED_FIELDS.filter((f) => !headerKeys.includes(f));
  if (missing.length > 0) {
    return { valid: false, errors: [`缺少必填列: ${missing.map(label).join(', ')}`], data: [] };
  }

  rows.forEach((row, idx) => {
    const lineNo = idx + 2;
    for (const f of RECEIPT_REQUIRED_FIELDS) {
      if (isEmpty(row[f])) {
        errors.push(`第${lineNo}行: ${label(f)} 不能为空`);
      }
    }
    const qty = parseIntSafe(row.quantity);
    if (qty === null) {
      errors.push(`第${lineNo}行: ${label('quantity')} 必须是整数`);
    } else if (qty <= 0) {
      errors.push(`第${lineNo}行: ${label('quantity')} 必须大于0`);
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
      });
    }
  });

  return { valid: errors.length === 0, errors, data };
}

export function validateQC(
  rows: Record<string, unknown>[],
  columnLabels?: Map<string, string>
): ValidationResult<QCRow> {
  const errors: string[] = [];
  const data: QCRow[] = [];
  const label = (field: string) => columnLabels?.get(field) ?? field;

  if (!rows || rows.length === 0) {
    return { valid: false, errors: ['CSV文件为空'], data: [] };
  }

  const headerKeys = Object.keys(rows[0] ?? {});
  const missing = QC_REQUIRED_FIELDS.filter((f) => !headerKeys.includes(f));
  if (missing.length > 0) {
    return { valid: false, errors: [`缺少必填列: ${missing.map(label).join(', ')}`], data: [] };
  }

  rows.forEach((row, idx) => {
    const lineNo = idx + 2;
    for (const f of QC_REQUIRED_FIELDS) {
      if (isEmpty(row[f])) {
        errors.push(`第${lineNo}行: ${label(f)} 不能为空`);
      }
    }
    const qty = parseIntSafe(row.quantity);
    const resultRaw = String(row.result ?? '').trim().toUpperCase();
    if (resultRaw !== 'PASS' && resultRaw !== 'FAIL') {
      errors.push(`第${lineNo}行: ${label('result')} 必须是 PASS 或 FAIL`);
    }
    if (errors.length > 100) return;
    if (!errors.some((e) => e.startsWith(`第${lineNo}行`))) {
      data.push({
        qcNo: String(row.qcNo).trim(),
        receiptNo: String(row.receiptNo).trim(),
        sku: String(row.sku).trim(),
        quantity: qty ?? 0,
        result: resultRaw as 'PASS' | 'FAIL',
        qcDate: row.qcDate ? String(row.qcDate).trim() : undefined,
        remark: row.remark ? String(row.remark).trim() : undefined,
      });
    }
  });

  return { valid: errors.length === 0, errors, data };
}

const STANDARD_TO_INTERNAL: Record<FileType, Record<string, string>> = {
  PO: { expectedQty: 'quantity' },
  RECEIPT: { receivedQty: 'quantity' },
  QC: { qcResult: 'result', qcRemark: 'remark' },
};

function renameToInternal(
  fileType: FileType,
  rows: Record<string, unknown>[]
): Record<string, unknown>[] {
  const map = STANDARD_TO_INTERNAL[fileType];
  return rows.map((row) => {
    const out: Record<string, unknown> = { ...row };
    for (const [std, internal] of Object.entries(map)) {
      if (std in out && !(internal in out)) {
        out[internal] = out[std];
      }
    }
    return out;
  });
}

export function validateByType(
  type: FileType,
  rows: Record<string, unknown>[],
  mappingConfig?: FieldMappingConfig
): ValidationResult<PORow | ReceiptRow | QCRow> {
  const mappedRows = renameToInternal(type, applyFieldMapping(type, rows, mappingConfig));
  const { standard, csvColumns } = getMappedRequiredFields(type, mappingConfig);
  const columnLabelMap = new Map<string, string>();
  standard.forEach((s, i) => {
    columnLabelMap.set(s, csvColumns[i] ?? s);
  });

  let result: ValidationResult<PORow | ReceiptRow | QCRow>;
  switch (type) {
    case 'PO':
      result = validatePO(mappedRows, columnLabelMap);
      break;
    case 'RECEIPT':
      result = validateReceipt(mappedRows, columnLabelMap);
      break;
    case 'QC':
      result = validateQC(mappedRows, columnLabelMap);
      break;
  }
  return result;
}
