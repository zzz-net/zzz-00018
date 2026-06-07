## 1. 架构设计

```mermaid
graph TD
    A["React前端(Vite)"] --> B["Express后端API"]
    B --> C["SQLite数据库(better-sqlite3)"]
    B --> D["CSV解析(Papa Parse/csv-parse)"]
    A --> E["Zustand状态管理"]
    A --> F["Tailwind CSS样式"]
    C --> G["采购单表"]
    C --> H["收货单表"]
    C --> I["质检记录表"]
    C --> J["异常记录表"]
    C --> K["导入批次表"]
    C --> L["复核记录表"]
```

## 2. 技术描述
- 前端：React@18 + TypeScript + Vite + TailwindCSS@3 + Zustand + lucide-react + Papa Parse
- 后端：Express@4 + TypeScript + better-sqlite3 + csv-parse
- 初始化工具：vite-init（react-express-ts模板）
- 数据库：SQLite（本地文件，无需额外服务）

## 3. 路由定义
| Route | 用途 |
|-------|------|
| / | 看板首页 |

## 4. API 定义

### 4.1 类型定义
```typescript
// 采购单
interface PurchaseOrder {
  id: number;
  poNo: string;
  sku: string;
  skuName: string;
  quantity: number;
  unit: string;
  expectedDate: string;
  supplier: string;
  importBatchId: number;
  createdAt: string;
}

// 收货单
interface ReceiptOrder {
  id: number;
  receiptNo: string;
  poNo: string;
  sku: string;
  quantity: number;
  receivedDate: string;
  warehouse: string;
  operator: string;
  importBatchId: number;
  createdAt: string;
}

// 质检记录
interface QCRecord {
  id: number;
  qcNo: string;
  receiptNo: string;
  sku: string;
  quantity: number;
  result: 'PASS' | 'FAIL';
  inspector: string;
  qcDate: string;
  remark: string;
  importBatchId: number;
  createdAt: string;
}

// 异常记录
type ExceptionType = 
  | 'NOT_ARRIVED'      // 未到货
  | 'SHORT_RECEIVE'    // 短收
  | 'OVER_RECEIVE'     // 超收
  | 'DUPLICATE'        // 重复收货
  | 'QC_FAIL_IN_STOCK' // 质检不合格却已入库
  | 'CONFLICT'         // 结论冲突
  | 'UNMATCHED_SKU';   // 采购单外的SKU

interface ExceptionRecord {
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
  reviewStatus: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewer?: string;
  reviewRemark?: string;
  reviewedAt?: string;
  importBatchId: number;
  createdAt: string;
  updatedAt: string;
}

// 导入批次
interface ImportBatch {
  id: number;
  fileName: string;
  fileType: 'PO' | 'RECEIPT' | 'QC';
  recordCount: number;
  exceptionCount: number;
  importedAt: string;
  status: 'SUCCESS' | 'FAILED';
  errorMessage?: string;
}
```

### 4.2 接口列表
| Method | Path | 说明 |
|--------|------|------|
| POST | /api/import | 导入CSV文件（multipart/form-data，含type字段） |
| GET | /api/batches | 获取导入批次历史 |
| GET | /api/statistics | 获取看板汇总指标 |
| GET | /api/exceptions | 获取异常明细（支持筛选参数） |
| PATCH | /api/exceptions/:id | 更新异常复核状态 |
| GET | /api/export | 导出复核结果CSV |
| DELETE | /api/batches/:id | 删除导入批次（级联删除关联数据） |

## 5. 服务端架构

```mermaid
graph LR
    A["Routes层"] --> B["Controller层"]
    B --> C["Service层(业务逻辑/异常识别)"]
    C --> D["Repository层(DAO)"]
    D --> E["SQLite数据库"]
```

## 6. 数据模型

### 6.1 ER图

```mermaid
erDiagram
    IMPORT_BATCH ||--o{ PURCHASE_ORDER : contains
    IMPORT_BATCH ||--o{ RECEIPT_ORDER : contains
    IMPORT_BATCH ||--o{ QC_RECORD : contains
    IMPORT_BATCH ||--o{ EXCEPTION_RECORD : generates
    PURCHASE_ORDER ||--o{ RECEIPT_ORDER : references
    RECEIPT_ORDER ||--o{ QC_RECORD : references
    EXCEPTION_RECORD {
        INTEGER id PK
        TEXT type
        TEXT poNo FK
        TEXT receiptNo FK
        TEXT qcNo FK
        TEXT sku
        TEXT description
        TEXT reviewStatus
        TEXT reviewer
        TEXT reviewRemark
        TEXT reviewedAt
        INTEGER importBatchId FK
    }
```

### 6.2 DDL

```sql
CREATE TABLE IF NOT EXISTS import_batch (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('PO', 'RECEIPT', 'QC')),
  record_count INTEGER NOT NULL DEFAULT 0,
  exception_count INTEGER NOT NULL DEFAULT 0,
  imported_at TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('SUCCESS', 'FAILED')),
  error_message TEXT
);

CREATE TABLE IF NOT EXISTS purchase_order (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  po_no TEXT NOT NULL,
  sku TEXT NOT NULL,
  sku_name TEXT,
  quantity INTEGER NOT NULL,
  unit TEXT,
  expected_date TEXT,
  supplier TEXT,
  import_batch_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(po_no, sku),
  FOREIGN KEY (import_batch_id) REFERENCES import_batch(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS receipt_order (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  receipt_no TEXT NOT NULL,
  po_no TEXT NOT NULL,
  sku TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  received_date TEXT,
  warehouse TEXT,
  operator TEXT,
  import_batch_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(receipt_no, sku),
  FOREIGN KEY (import_batch_id) REFERENCES import_batch(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS qc_record (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  qc_no TEXT NOT NULL,
  receipt_no TEXT NOT NULL,
  sku TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('PASS', 'FAIL')),
  inspector TEXT,
  qc_date TEXT,
  remark TEXT,
  import_batch_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(qc_no, sku),
  FOREIGN KEY (import_batch_id) REFERENCES import_batch(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS exception_record (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL,
  po_no TEXT,
  receipt_no TEXT,
  qc_no TEXT,
  sku TEXT NOT NULL,
  sku_name TEXT,
  expected_qty INTEGER,
  actual_qty INTEGER,
  diff_qty INTEGER,
  description TEXT NOT NULL,
  review_status TEXT NOT NULL DEFAULT 'PENDING' CHECK (review_status IN ('PENDING', 'APPROVED', 'REJECTED')),
  reviewer TEXT,
  review_remark TEXT,
  reviewed_at TEXT,
  import_batch_id INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (import_batch_id) REFERENCES import_batch(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_exception_type ON exception_record(type);
CREATE INDEX IF NOT EXISTS idx_exception_status ON exception_record(review_status);
CREATE INDEX IF NOT EXISTS idx_exception_sku ON exception_record(sku);
```
