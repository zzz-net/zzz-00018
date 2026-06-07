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
