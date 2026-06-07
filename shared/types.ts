export type FileType = 'PO' | 'RECEIPT' | 'QC';

export type ExceptionType =
  | 'NOT_ARRIVED'
  | 'SHORT_RECEIVE'
  | 'OVER_RECEIVE'
  | 'DUPLICATE'
  | 'QC_FAIL_IN_STOCK'
  | 'CONFLICT'
  | 'UNMATCHED_SKU';

export type ReviewStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export type BatchStatus = 'SUCCESS' | 'FAILED';

export type ConflictStrategy = 'SKIP' | 'OVERWRITE' | 'PROMPT';

export type LogLevel = 'INFO' | 'WARN' | 'ERROR';

export interface PurchaseOrder {
  id: number;
  poNo: string;
  sku: string;
  skuName?: string;
  quantity: number;
  unit?: string;
  expectedDate?: string;
  supplier?: string;
  importBatchId: number;
  createdAt: string;
}

export interface ReceiptOrder {
  id: number;
  receiptNo: string;
  poNo: string;
  sku: string;
  quantity: number;
  receivedDate?: string;
  warehouse?: string;
  operator?: string;
  importBatchId: number;
  createdAt: string;
}

export interface QCRecord {
  id: number;
  qcNo: string;
  receiptNo: string;
  sku: string;
  quantity: number;
  result: 'PASS' | 'FAIL';
  inspector?: string;
  qcDate?: string;
  remark?: string;
  importBatchId: number;
  createdAt: string;
}

export interface ExceptionRecord {
  id: number;
  type: ExceptionType;
  poNo?: string;
  receiptNo?: string;
  qcNo?: string;
  sku: string;
  skuName?: string;
  supplier?: string;
  refDate?: string;
  expectedQty?: number;
  actualQty?: number;
  diffQty?: number;
  description: string;
  reviewStatus: ReviewStatus;
  reviewer?: string;
  reviewRemark?: string;
  reviewedAt?: string;
  importBatchId: number;
  createdAt: string;
  updatedAt: string;
}

export interface ImportBatch {
  id: number;
  fileName: string;
  fileType: FileType;
  recordCount: number;
  exceptionCount: number;
  importedAt: string;
  status: BatchStatus;
  errorMessage?: string;
}

export interface Statistics {
  totalPO: number;
  totalPOQty: number;
  totalReceipt: number;
  totalReceiptQty: number;
  totalQCPass: number;
  totalQCFail: number;
  totalExceptions: number;
  pendingExceptions: number;
  approvedExceptions: number;
  rejectedExceptions: number;
  exceptionsByType: Record<ExceptionType, number>;
}

export interface ExceptionQueryParams {
  type?: ExceptionType;
  reviewStatus?: ReviewStatus;
  sku?: string;
  supplier?: string;
  dateFrom?: string;
  dateTo?: string;
  batchId?: number;
  page?: number;
  pageSize?: number;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
}

export const EXCEPTION_TYPE_LABELS: Record<ExceptionType, string> = {
  NOT_ARRIVED: '未到货',
  SHORT_RECEIVE: '短收',
  OVER_RECEIVE: '超收',
  DUPLICATE: '重复收货',
  QC_FAIL_IN_STOCK: '质检不合格已入库',
  CONFLICT: '结论冲突',
  UNMATCHED_SKU: '未匹配SKU',
};

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  PENDING: '待处理',
  APPROVED: '已通过',
  REJECTED: '已驳回',
};

export const FILE_TYPE_LABELS: Record<FileType, string> = {
  PO: '采购单',
  RECEIPT: '收货单',
  QC: '质检记录',
};

export interface WeeklyReportFilters {
  startDate: string;
  endDate: string;
  supplier?: string;
  warehouse?: string;
  exceptionType?: ExceptionType;
}

export interface WeeklyReportSummary {
  newExceptions: number;
  handledExceptions: number;
  unhandledExceptions: number;
  topSkus: { sku: string; count: number; skuName?: string }[];
  topSuppliers: { supplier: string; count: number }[];
  processingTimeDistribution: {
    under24h: number;
    oneToThreeDays: number;
    threeToSevenDays: number;
    overSevenDays: number;
    unhandled: number;
  };
}

export interface WeeklyReportDetail {
  category:
    | 'new'
    | 'handled'
    | 'unhandled'
    | 'topSku'
    | 'topSupplier'
    | 'processing';
  categoryLabel: string;
  records: ExceptionRecord[];
}

export interface WeeklyReport {
  id: number;
  reportName: string;
  version: number;
  filters: WeeklyReportFilters;
  summary: WeeklyReportSummary;
  details: WeeklyReportDetail[];
  generatedAt: string;
}

export interface WeeklyReportListItem {
  id: number;
  reportName: string;
  version: number;
  startDate: string;
  endDate: string;
  supplier?: string;
  warehouse?: string;
  exceptionType?: string;
  generatedAt: string;
  newExceptions: number;
  handledExceptions: number;
  unhandledExceptions: number;
}

export type ConflictResolution = 'overwrite' | 'newVersion';

export interface GenerateReportResult {
  success: boolean;
  conflict?: boolean;
  existingReport?: WeeklyReportListItem;
  report?: WeeklyReport;
  message?: string;
}

export interface FieldMapping {
  fileType: FileType;
  mappings: Record<string, string>;
}

export interface FieldMappingConfig {
  PO: Record<string, string>;
  RECEIPT: Record<string, string>;
  QC: Record<string, string>;
}

export const DEFAULT_FIELD_MAPPING: FieldMappingConfig = {
  PO: {
    poNo: 'poNo',
    sku: 'sku',
    skuName: 'skuName',
    expectedQty: 'expectedQty',
    expectedDate: 'expectedDate',
    supplier: 'supplier',
  },
  RECEIPT: {
    receiptNo: 'receiptNo',
    poNo: 'poNo',
    sku: 'sku',
    receivedQty: 'receivedQty',
    receivedDate: 'receivedDate',
    warehouse: 'warehouse',
  },
  QC: {
    qcNo: 'qcNo',
    receiptNo: 'receiptNo',
    sku: 'sku',
    qcResult: 'qcResult',
    qcDate: 'qcDate',
    qcRemark: 'qcRemark',
  },
};

export const PO_STANDARD_FIELDS: string[] = [
  'poNo', 'sku', 'skuName', 'expectedQty', 'expectedDate', 'supplier',
];

export const RECEIPT_STANDARD_FIELDS: string[] = [
  'receiptNo', 'poNo', 'sku', 'receivedQty', 'receivedDate', 'warehouse',
];

export const QC_STANDARD_FIELDS: string[] = [
  'qcNo', 'receiptNo', 'sku', 'qcResult', 'qcDate', 'qcRemark',
];

export interface ImportLogEntry {
  id: number;
  batchId?: number;
  fileType?: FileType;
  level: LogLevel;
  message: string;
  details?: string;
  createdAt: string;
}

export interface SourceRecords {
  purchaseOrders: PurchaseOrder[];
  receiptOrders: ReceiptOrder[];
  qcRecords: QCRecord[];
}

export interface DuplicateConflict {
  fileType: FileType;
  keyName: string;
  count: number;
  samples: string[];
}

export interface ImportConflictResult {
  hasConflict: boolean;
  conflicts: DuplicateConflict[];
  totalDuplicateCount: number;
  newCount: number;
}

export const CONFLICT_STRATEGY_LABELS: Record<ConflictStrategy, string> = {
  SKIP: '跳过重复（默认）',
  OVERWRITE: '覆盖已有记录',
  PROMPT: '每次提示确认',
};

export const LOG_LEVEL_LABELS: Record<LogLevel, string> = {
  INFO: '信息',
  WARN: '警告',
  ERROR: '错误',
};
