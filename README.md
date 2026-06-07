# 到货质检复核看板

本地仓库到货质检复核看板，支持三类 CSV 导入（采购单、收货单、质检记录），自动识别异常，支持人工复核与结果导出。

## 功能特性

- **三类 CSV 联合导入**：采购单(PO)、收货单(RECEIPT)、质检记录(QC)
- **库存差异看板**：自动生成可筛选的差异看板，按供应商、SKU、日期范围、差异类型、复核状态多维度筛选
- **5 类核心差异 + 2 类扩展异常**：未到货、短收、超收、质检不合格、无法匹配 SKU，另含重复收货、结论冲突
- **来源行追溯**：点开单条异常可查看由哪些原始行（PO/收货单/QC）计算得出
- **字段映射配置**：CSV 列名与标准字段的映射可配置，保存在数据库，重启后仍然生效
- **冲突检测与策略**：重复导入时自动检测冲突，支持「跳过重复」「覆盖更新」两种策略，不静默制造重复差异
- **导入日志**：导入失败、字段缺失、匹配异常时留下 INFO/WARN/ERROR 三级日志，关联批次 ID 方便定位
- **字段校验**：必填列缺失、数据格式错误实时反馈，**校验失败不清空旧数据**
- **人工复核**：更新复核状态、处理人、备注
- **数据持久化**：SQLite 保存复核状态、字段映射等，重启后筛选导出一致
- **筛选导出 CSV**：导出内容与当前看板筛选条件完全一致

## 异常类型

| 类型 | 说明
|------|-----
| 未到货 (NOT_ARRIVED) | 采购单中的 SKU 无对应收货
| 短收 (SHORT_RECEIVE) | 实际收货数量 < 采购数量
| 超收 (OVER_RECEIVE) | 实际收货数量 > 采购数量
| 重复收货 (DUPLICATE) | 同一收货单+SKU 多次入库
| 质检不合格已入库 (QC_FAIL_IN_STOCK) | 质检 FAIL 但货物已入库
| 结论冲突 (CONFLICT) | 同一收货单+SKU 同时有 PASS 和 FAIL 两种结论
| 未匹配 SKU (UNMATCHED_SKU) | 收货单 SKU 不在任何采购单中

## 快速启动

### 环境要求

- Node.js >= 18+
- npm（或 pnpm)

### 安装依赖：

```bash
npm install
```

### 启动开发环境（前端+后端同时启动）：

```bash
npm run dev
```

启动后：
- 前端： http://localhost:5173
- 后端 API：http://localhost:3001
- 数据库文件：`data/warehouse.db（自动创建）

### 其他命令：

```bash
npm run client:dev   # 仅前端
npm run server:dev   # 仅后端
npm run build     # 生产构建
npm run check     # TypeScript 类型检查
npm run lint      # ESLint 检查
```

## CSV 文件格式

### 1. 采购单 (purchase_orders.csv)

| 列名 | 必填 | 说明
|--------|------|-----
| poNo | ✅ | 采购单号
| sku | ✅ | 商品 SKU
| quantity | ✅ | 采购数量（正整数）
| skuName | | 商品名称
| unit | | 单位
| expectedDate | | 期望到货日期
| supplier | | 供应商

示例见 `data/samples/purchase_orders.csv`

### 2. 收货单 (receipt_orders.csv)

| 列名 | 必填 | 说明
|--------|------|-----
| receiptNo | ✅ | 收货单号
| poNo | ✅ | 关联采购单号
| sku | ✅ | 商品 SKU
| quantity | ✅ | 收货数量（正整数）
| receivedDate | | 收货日期
| warehouse | | 仓库
| operator | | 操作人

示例见 `data/samples/receipt_orders.csv`

### 3. 收货单 (qc_records.csv)

| 列名 | 必填 | 说明
|--------|------|-----
| qcNo | ✅ | 质检单号
| receiptNo | ✅ | 关联收货单号
| sku | ✅ | 商品 SKU
| quantity | ✅ | 质检数量
| result | ✅ | 质检结果：PASS / FAIL
| inspector | | 质检员
| qcDate | | 质检日期
| remark | | 备注

示例见 `data/samples/qc_records.csv`

## 异常复现指南

使用 `data/samples/` 下的示例数据按以下顺序导入，可复现全部异常：

### 步骤 1：导入采购单
文件：`purchase_orders.csv`（类型选 **PO**）

此时应无异常，因为还没有收货和质检数据。

### 步骤 2：导入收货单
文件：`receipt_orders.csv`（类型选 **RECEIPT**）

导入后将识别以下异常：

| 异常类型 | 触发数据 | 说明
|----------|-----------|------
| 短收 | SKU-A002 | 采购50，实收40 | 采购50 vs 实收40
| 超收 | SKU-A003 | 采购30，实收35 | 采购30 vs 实收35
| 未到货 | SKU-B002, SKU-C001 | 采购但未到货
| 重复收货 | REC202501003 + SKU-B001 | 同一单号 SKU 出现两次
| 未匹配 SKU | SKU-X999 | 采购单中不存在该 SKU

### 步骤 3：导入质检记录
文件：`qc_records.csv`（类型选 **QC**）

导入后新增异常：

| 异常类型 | 触发数据 | 说明
|----------|-----------|------
| 质检不合格已入库 | SKU-A002 | QC 结论为 FAIL 但已入库
| 结论冲突 | SKU-A003 | 同一收货 SKU 质检结果既有 PASS 又有 FAIL

### 步骤 4：失败路径验证

#### 失败路径 1：坏格式不清空旧数据

1. 先按上述步骤 1-3 导入正常数据，看板显示正常
2. 导入 `data/samples/bad_format.csv`（任意类型）
3. 导入失败，查看导入历史显示红色失败标记
4. 刷新页面，确认之前导入的数据仍然存在（未被清空）

#### 失败路径 2：重复导入不重复计数

1. 再次导入 `data/samples/purchase_orders.csv`
2. 查看导入批次，记录数显示为 0（全部已存在，未重复插入）
3. 看板指标中的采购 SKU 总数保持不变

#### 失败路径 3：采购单外 SKU 标记未匹配异常

1. 在收货单中包含 SKU-X999（采购单中不存在）
2. 导入收货单后自动标记为「未匹配 SKU」异常
3. 可在异常明细中按类型筛选查看

## 复核与导出

- **人工复核**：点击异常表格中的「复核」按钮，选择复核状态（待处理 / 已通过 / 已驳回），填写处理人和备注。所有复核信息保存至 SQLite，服务重启后仍然存在。
- **筛选导出**：导出 CSV 会携带当前看板所有筛选条件（异常类型、复核状态、SKU关键字、批次ID），与页面展示完全一致。可通过 URL 参数 `?type=SHORT_RECEIVE&reviewStatus=PENDING&sku=A002&batchId=3` 程序化调用。
- **数据持久化**：所有数据（含复核状态、处理人、备注、更新时间）保存在 `data/warehouse.db`，服务重启后筛选和导出结果一致。
- **失败路径保障**：坏格式导入不清空旧数据；重复导入基于业务唯一键去重不重复计数；采购单外SKU自动标记为「未匹配 SKU」异常。

## 技术架构

```
前端 (React 18 + Vite + Zustand + TailwindCSS + lucide-react)
    ↓  /api 代理
后端 (Express 4 + TypeScript)
    ↓
SQLite (better-sqlite3)
```

## 目录结构

```
├── api/                    # 后端代码
│   ├── controllers/        # 控制器层
│   ├── db/                # 数据库初始化
│   ├── repositories/       # 数据访问层
│   ├── routes/           # 路由
│   ├── services/          # 业务逻辑（CSV 校验、异常识别）
│   ├── app.ts             # Express 应用
│   └── server.ts        # 服务启动入口
├── data/
│   ├── samples/           # 样例 CSV
│   └── warehouse.db     # SQLite 数据库文件（运行后自动创建）
├── shared/                 # 前后端共享类型
├── src/                    # 前端代码
│   ├── components/      # React 组件
│   ├── pages/           # 页面
│   ├── store/          # Zustand 状态管理
│   └── utils/           # 工具函数
└── ...
```
