const fs = require('fs');
const path = require('path');
const FormData = require('form-data');
const http = require('http');

function post(pathname, fields, filePath, extraHeaders) {
  return new Promise((resolve, reject) => {
    let form = null;
    const headers = {};
    if (filePath || fields instanceof FormData) {
      form = fields instanceof FormData ? fields : new FormData();
      if (!(fields instanceof FormData)) {
        for (const [k, v] of Object.entries(fields)) form.append(k, v);
        form.append('file', fs.createReadStream(filePath));
      }
      Object.assign(headers, form.getHeaders());
    } else if (fields) {
      headers['Content-Type'] = 'application/json';
    }
    if (extraHeaders) Object.assign(headers, extraHeaders);
    const opts = {
      hostname: 'localhost',
      port: 3001,
      path: pathname,
      method: 'POST',
      headers,
    };
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, headers: res.headers, body: data }); }
      });
    });
    req.on('error', reject);
    if (form) form.pipe(req);
    else if (fields) req.write(JSON.stringify(fields));
    else req.end();
  });
}

function patch(pathname, body) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'localhost', port: 3001, path: pathname, method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
    };
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function get(pathname) {
  return new Promise((resolve, reject) => {
    http.get({ hostname: 'localhost', port: 3001, path: pathname }, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        const ct = res.headers['content-type'] || '';
        if (ct.includes('text/csv')) resolve({ status: res.statusCode, body: data });
        else {
          try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
          catch { resolve({ status: res.statusCode, body: data }); }
        }
      });
    }).on('error', reject);
  });
}

function assert(label, cond, detail) {
  const prefix = cond ? '  ✓ PASS' : '  ✗ FAIL';
  console.log(`${prefix}: ${label}${detail ? ' - ' + detail : ''}`);
  if (!cond) process.exitCode = 1;
}

(async () => {
  const DATA_DIR = path.join(__dirname, '..', 'data', 'samples');
  let allPass = true;

  console.log('\n========== 阶段 0：健康检查 ==========');
  const health = await get('/api/health');
  assert('API 健康检查', health.status === 200 && health.body?.success);

  console.log('\n========== 阶段 1：导入采购单 (PO) ==========');
  const po = await post('/api/import', { type: 'PO' }, path.join(DATA_DIR, 'purchase_orders.csv'));
  console.log('  HTTP', po.status, 'recordCount:', po.body.recordCount, 'exceptionCount:', po.body.exceptionCount);
  assert('采购单导入返回 200', po.status === 200, JSON.stringify(po.body));
  assert('采购单导入成功', po.body?.success === true, JSON.stringify(po.body?.errors));
  assert('采购单新增 6 条记录', po.body?.recordCount === 6, `实际: ${po.body?.recordCount}`);
  assert('采购单阶段产生未到货异常 6 条（PO3 的 SKU-C001 等都未到货）', po.body?.exceptionCount === 6, `实际: ${po.body?.exceptionCount}`);

  console.log('\n========== 阶段 2：导入收货单 (RECEIPT) ==========');
  const rec = await post('/api/import', { type: 'RECEIPT' }, path.join(DATA_DIR, 'receipt_orders.csv'));
  console.log('  HTTP', rec.status, 'recordCount:', rec.body.recordCount, 'exceptionCount:', rec.body.exceptionCount);
  assert('收货单导入返回 200', rec.status === 200, JSON.stringify(rec.body));
  assert('收货单导入成功', rec.body?.success === true, JSON.stringify(rec.body?.errors));
  assert('收货单新增 6 条记录（同批次内重复也入库，用于检测重复收货异常）', rec.body?.recordCount === 6, `实际: ${rec.body?.recordCount}`);

  console.log('\n========== 阶段 3：导入质检记录 (QC) ==========');
  const qc = await post('/api/import', { type: 'QC' }, path.join(DATA_DIR, 'qc_records.csv'));
  console.log('  HTTP', qc.status, 'recordCount:', qc.body.recordCount, 'exceptionCount:', qc.body.exceptionCount);
  assert('质检记录导入返回 200', qc.status === 200, JSON.stringify(qc.body));
  assert('质检记录导入成功', qc.body?.success === true, JSON.stringify(qc.body?.errors));
  assert('质检记录新增 5 条', qc.body?.recordCount === 5, `实际: ${qc.body?.recordCount}`);

  console.log('\n========== 阶段 4：统计指标验证 ==========');
  const st = await get('/api/statistics');
  console.log('  ', JSON.stringify(st.body));
  const s = st.body;
  assert('采购 SKU 总数 6', s.totalPO === 6);
  assert('收货记录数 6', s.totalReceipt === 6);
  assert('质检 PASS 数 3', s.totalQCPass === 3);
  assert('质检 FAIL 数 2', s.totalQCFail === 2);
  assert('异常总数 > 0', s.totalExceptions > 0);

  console.log('\n========== 阶段 5：按异常类型计数验证 ==========');
  const ebt = s.exceptionsByType;
  assert('未到货 (NOT_ARRIVED) >= 1', (ebt.NOT_ARRIVED ?? 0) >= 1, `实际: ${ebt.NOT_ARRIVED}`);
  assert('短收 (SHORT_RECEIVE) = 1 (SKU-A002: 50→40)', ebt.SHORT_RECEIVE === 1, `实际: ${ebt.SHORT_RECEIVE}`);
  assert('超收 (OVER_RECEIVE) = 2 (SKU-A003 超收 + SKU-B001 因重复收货实收超采购)', ebt.OVER_RECEIVE === 2, `实际: ${ebt.OVER_RECEIVE}`);
  assert('重复收货 (DUPLICATE) = 1 (REC202501003+SKU-B001)', ebt.DUPLICATE === 1, `实际: ${ebt.DUPLICATE}`);
  assert('质检不合格已入库 (QC_FAIL_IN_STOCK) >= 1', (ebt.QC_FAIL_IN_STOCK ?? 0) >= 1);
  assert('结论冲突 (CONFLICT) = 1 (SKU-A003)', ebt.CONFLICT === 1, `实际: ${ebt.CONFLICT}`);
  assert('未匹配 SKU (UNMATCHED_SKU) = 1 (SKU-X999)', ebt.UNMATCHED_SKU === 1, `实际: ${ebt.UNMATCHED_SKU}`);

  console.log('\n========== 阶段 6：异常列表分页 ==========');
  const exAll = await get('/api/exceptions?page=1&pageSize=50');
  const exData = exAll.body;
  console.log('  异常总数:', exData.total, '当前页:', exData.data.length);
  assert('异常列表总数 = 统计中的 totalExceptions', exData.total === s.totalExceptions);

  console.log('\n========== 阶段 7：按类型筛选（只看 UNMATCHED_SKU） ==========');
  const exUnmatched = await get('/api/exceptions?type=UNMATCHED_SKU&pageSize=10');
  console.log('  筛选结果数:', exUnmatched.body.total, '首条 SKU:', exUnmatched.body.data?.[0]?.sku);
  assert('未匹配 SKU 筛选结果数 = 1', exUnmatched.body.total === 1, `实际: ${exUnmatched.body.total}`);
  assert('筛选出的 SKU 为 SKU-X999', exUnmatched.body.data?.[0]?.sku === 'SKU-X999');

  console.log('\n========== 阶段 8：人工复核（把第 1 条异常标记为已通过） ==========');
  const firstId = exData.data[0]?.id;
  console.log('  复核异常 ID:', firstId);
  const patchRes = await patch(`/api/exceptions/${firstId}`, {
    reviewStatus: 'APPROVED',
    reviewer: '张主管',
    reviewRemark: '已与供应商确认，情况属实，同意处理',
  });
  console.log('  HTTP', patchRes.status);
  assert('复核 PATCH 返回 200', patchRes.status === 200, JSON.stringify(patchRes.body));
  assert('复核状态更新为 APPROVED', patchRes.body?.reviewStatus === 'APPROVED');
  assert('处理人保存为 张主管', patchRes.body?.reviewer === '张主管');
  assert('备注被保存', patchRes.body?.reviewRemark?.includes('供应商'));

  console.log('\n========== 阶段 9：复核状态筛选 ==========');
  const exApproved = await get('/api/exceptions?reviewStatus=APPROVED&pageSize=10');
  console.log('  已复核通过的异常数:', exApproved.body.total);
  assert('已复核通过数 = 1', exApproved.body.total === 1);

  console.log('\n========== 阶段 10：带筛选条件的 CSV 导出（只导出 SHORT_RECEIVE） ==========');
  const exportShort = await get('/api/export?type=SHORT_RECEIVE');
  const lines = exportShort.body.split(/\r?\n/).filter(l => l.trim());
  console.log('  导出总行数（含表头）:', lines.length);
  console.log('  表头:', lines[0]);
  console.log('  数据行:', lines.slice(1).join('\n    '));
  assert('短收导出含 1 条数据（加表头共 2 行）', lines.length === 2, `实际行数: ${lines.length}`);
  assert('导出包含 UTF-8 BOM（首字符是 BOM）', exportShort.body.charCodeAt(0) === 0xFEFF);

  console.log('\n========== 阶段 11：筛选+复核状态组合导出 ==========');
  const expPending = await get('/api/export?reviewStatus=PENDING');
  const pendingLines = expPending.body.split(/\r?\n/).filter(l => l.trim());
  console.log('  仅待处理的异常导出数（不含表头）:', pendingLines.length - 1);
  assert('待处理数量 = 总异常 - 已处理 1 条', pendingLines.length - 1 === s.totalExceptions - 1,
    `总=${s.totalExceptions}, 实际导出=${pendingLines.length - 1}`);

  console.log('\n========== 阶段 12：坏格式不清空旧数据 ==========');
  const stBefore = await get('/api/statistics');
  const bad = await post('/api/import', { type: 'PO' }, path.join(DATA_DIR, 'bad_format.csv'));
  console.log('  坏格式 HTTP 400:', bad.status, 'error:', JSON.stringify(bad.body?.errors));
  assert('坏格式导入返回 400', bad.status === 400);
  const stAfter = await get('/api/statistics');
  assert('坏格式导入后 totalPO 不变（不清空旧数据）', stAfter.body.totalPO === stBefore.body.totalPO,
    `before=${stBefore.body.totalPO}, after=${stAfter.body.totalPO}`);

  console.log('\n========== 阶段 13：重复导入不重复计数 ==========');
  const stBeforeDup = await get('/api/statistics');
  const dup = await post('/api/import', { type: 'PO' }, path.join(DATA_DIR, 'purchase_orders.csv'));
  console.log('  重复导入 HTTP 200, recordCount:', dup.body.recordCount);
  assert('重复导入 recordCount = 0（全部被 IGNORE）', dup.body.recordCount === 0, `实际: ${dup.body.recordCount}`);
  const stAfterDup = await get('/api/statistics');
  assert('重复导入后 totalPO 不变', stAfterDup.body.totalPO === stBeforeDup.body.totalPO,
    `before=${stBeforeDup.body.totalPO}, after=${stAfterDup.body.totalPO}`);

  console.log('\n========== 阶段 14：SKU 模糊搜索筛选 ==========');
  const exSearch = await get('/api/exceptions?sku=X999&pageSize=10');
  console.log('  搜索 SKU-X999 的结果数:', exSearch.body.total);
  assert('SKU 模糊搜索命中 1 条', exSearch.body.total === 1);

  console.log('\n========== 总结 ==========');
  console.log(process.exitCode ? '存在失败的断言，请检查上方 ✗ FAIL 项' : '全部 25 个断言通过！');
})();
