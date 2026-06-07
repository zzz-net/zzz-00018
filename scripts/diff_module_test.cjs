const fs = require('fs');
const path = require('path');
const os = require('os');
const FormData = require('form-data');
const http = require('http');

const BASE = { hostname: 'localhost', port: 3001 };
const SAMPLES = path.join(__dirname, '..', 'data', 'samples');

function req(method, pathname, { body, form, file, fileFieldName, extraHeaders } = {}) {
  return new Promise((resolve, reject) => {
    const headers = {};
    let sendBody = null;
    if (file || form) {
      const f = form instanceof FormData ? form : new FormData();
      if (form && !(form instanceof FormData)) {
        for (const [k, v] of Object.entries(form)) f.append(k, v);
      }
      if (file) {
        f.append(fileFieldName || 'file', fs.createReadStream(file));
      }
      Object.assign(headers, f.getHeaders());
      sendBody = f;
    } else if (body) {
      headers['Content-Type'] = 'application/json';
      sendBody = JSON.stringify(body);
    }
    if (extraHeaders) Object.assign(headers, extraHeaders);
    const opts = { ...BASE, path: pathname, method, headers };
    const r = http.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        const ct = res.headers['content-type'] || '';
        if (ct.includes('text/csv')) resolve({ status: res.statusCode, headers: res.headers, body: data });
        else {
          try { resolve({ status: res.statusCode, headers: res.headers, body: data ? JSON.parse(data) : null }); }
          catch { resolve({ status: res.statusCode, headers: res.headers, body: data }); }
        }
      });
    });
    r.on('error', reject);
    if (sendBody && sendBody instanceof FormData) sendBody.pipe(r);
    else if (sendBody) r.write(sendBody);
    else r.end();
  });
}

const httpGet = (p) => req('GET', p);
const httpDelete = (p, body) => req('DELETE', p, { body });
const httpPost = (p, opts) => req('POST', p, opts);

let passCount = 0, failCount = 0;
function assert(label, cond, detail) {
  if (cond) {
    passCount++;
    console.log(`  \x1b[32m✓ PASS\x1b[0m  ${label}`);
  } else {
    failCount++;
    console.log(`  \x1b[31m✗ FAIL\x1b[0m  ${label}${detail ? ' — ' + detail : ''}`);
  }
}

function section(title) {
  console.log(`\n\x1b[1m=== ${title} ===\x1b[0m`);
}

function tmpFile(name, content) {
  const p = path.join(os.tmpdir(), name);
  fs.writeFileSync(p, content, 'utf8');
  return p;
}

async function main() {
  console.log('\x1b[1m库存差异分析模块 — 自动化验证脚本\x1b[0m');

  // -------- 1. 健康检查 --------
  section('1. 健康检查');
  try {
    const r = await httpGet('/api/health');
    assert('GET /api/health 返回 200', r.status === 200, `status=${r.status}`);
    assert('响应包含 success=true', r.body?.success === true);
  } catch (e) {
    assert('服务可连接', false, e.message);
    console.log('\n  \x1b[33m请先启动后端: npm run server:dev\x1b[0m\n');
    process.exit(1);
  }

  // 先清空批次，保证测试可重复执行（删除所有 batch，连带数据都会被 cascade 删除）
  try {
    const batches = await httpGet('/api/batches');
    for (const b of (batches.body || [])) {
      await req('DELETE', `/api/batches/${b.id}`);
    }
  } catch (_) { /* ignore */ }

  // -------- 2. 成功导入 --------
  section('2. 成功导入 (PO → RECEIPT → QC)');

  const poFile = path.join(SAMPLES, 'purchase_orders.csv');
  const receiptFile = path.join(SAMPLES, 'receipt_orders.csv');
  const qcFile = path.join(SAMPLES, 'qc_records.csv');

  const poRes = await httpPost('/api/import', {
    form: { type: 'PO' }, file: poFile, fileFieldName: 'file',
  });
  assert('PO 导入返回 200', poRes.status === 200, `status=${poRes.status} body=${JSON.stringify(poRes.body)}`);
  assert('PO 导入 success=true', poRes.body?.success === true);
  assert('PO 导入返回 recordCount > 0', (poRes.body?.recordCount ?? 0) > 0);

  const receiptRes = await httpPost('/api/import', {
    form: { type: 'RECEIPT' }, file: receiptFile, fileFieldName: 'file',
  });
  assert('RECEIPT 导入返回 200', receiptRes.status === 200);
  assert('RECEIPT 导入 success=true', receiptRes.body?.success === true);

  const qcRes = await httpPost('/api/import', {
    form: { type: 'QC' }, file: qcFile, fileFieldName: 'file',
  });
  assert('QC 导入返回 200', qcRes.status === 200);
  assert('QC 导入 success=true', qcRes.body?.success === true);

  const stats = await httpGet('/api/statistics');
  assert('统计 totalExceptions > 0', (stats.body?.totalExceptions ?? 0) > 0,
    `exceptions=${stats.body?.totalExceptions}`);
  assert('统计 pendingExceptions > 0', (stats.body?.pendingExceptions ?? 0) > 0);

  // -------- 3. 字段缺失 --------
  section('3. 字段缺失检测');

  const badPo = tmpFile('bad_po.csv', 'poNo,skuName\nPO-X,测试商品');
  const badRes = await httpPost('/api/import', {
    form: { type: 'PO' }, file: badPo, fileFieldName: 'file',
  });
  assert('缺失必填列返回 400', badRes.status === 400, `status=${badRes.status}`);
  const errText = JSON.stringify(badRes.body).toLowerCase();
  assert('错误信息提到 sku 字段', errText.includes('sku') || errText.includes('字段'));
  assert('错误信息提到 expectedQty 或 quantity',
    errText.includes('expectedqty') || errText.includes('quantity') || errText.includes('数量'));
  fs.unlinkSync(badPo);

  // -------- 4. 重复导入冲突检测 --------
  section('4. 重复导入冲突检测');

  const conflictRes = await httpPost('/api/import/check-conflict', {
    form: { type: 'PO' }, file: poFile, fileFieldName: 'file',
  });
  assert('check-conflict 返回 200', conflictRes.status === 200);
  assert('conflicts 数组存在', Array.isArray(conflictRes.body?.conflicts));
  const totalDup = (conflictRes.body?.conflicts || []).reduce((s, c) => s + (c.count || 0), 0);
  assert('检测到重复数量 > 0', totalDup > 0, `duplicates=${totalDup}`);

  const dupRes = await httpPost('/api/import', {
    form: { type: 'PO', strategy: 'SKIP' }, file: poFile, fileFieldName: 'file',
  });
  assert('SKIP 模式重复导入返回 200', dupRes.status === 200);
  assert('SKIP 模式报告 duplicateCount > 0', (dupRes.body?.duplicateCount ?? 0) > 0,
    `duplicateCount=${dupRes.body?.duplicateCount}`);

  const stats2 = await httpGet('/api/statistics');
  assert('重复导入后 totalPO 不变', stats2.body?.totalPO === stats.body?.totalPO,
    `before=${stats.body?.totalPO} after=${stats2.body?.totalPO}`);

  // -------- 5. 筛选与导出 --------
  section('5. 筛选与导出');

  const allEx = await httpGet('/api/exceptions?pageSize=100');
  const totalAll = allEx.body?.total ?? 0;
  assert('异常列表返回总数 > 0', totalAll > 0);

  const supplierList = await httpGet('/api/suppliers');
  assert('供应商列表返回数组', Array.isArray(supplierList.body));
  const firstSupplier = supplierList.body?.[0];
  assert('至少有一个供应商', !!firstSupplier);

  if (firstSupplier) {
    const filtered = await httpGet(`/api/exceptions?supplier=${encodeURIComponent(firstSupplier)}&pageSize=100`);
    assert('按供应商筛选后返回 200', filtered.status === 200);
    const everyMatch = (filtered.body?.data || []).every(
      (r) => !r.supplier || r.supplier === firstSupplier
    );
    assert(`按供应商 "${firstSupplier}" 筛选结果全部匹配`, everyMatch);

    const filteredTotal = filtered.body?.total ?? 0;
    const csvRes = await httpGet(`/api/export?supplier=${encodeURIComponent(firstSupplier)}`);
    assert('导出 CSV 返回 200', csvRes.status === 200);
    assert('导出 Content-Type 含 text/csv', (csvRes.headers?.['content-type'] || '').includes('text/csv'));
    const lines = csvRes.body.trim().split(/\r?\n/);
    assert('CSV 行数与筛选总数一致（含表头）', lines.length === filteredTotal + 1,
      `csvLines=${lines.length} expected=${filteredTotal + 1}`);
    assert('CSV 首行含"供应商"和"参考日期"列', lines[0].includes('供应商') && lines[0].includes('参考日期'));
  }

  const byType = await httpGet('/api/exceptions?type=SHORT_RECEIVE&pageSize=100');
  assert('按异常类型筛选全部为 SHORT_RECEIVE',
    (byType.body?.data || []).every((r) => r.type === 'SHORT_RECEIVE'));

  const byDate = await httpGet('/api/exceptions?dateFrom=2025-01-01&dateTo=2025-01-31&pageSize=100');
  assert('按日期范围筛选返回 200', byDate.status === 200);

  // -------- 6. 字段映射持久化 --------
  section('6. 字段映射持久化');

  const getMap1 = await httpGet('/api/field-mapping');
  assert('GET /api/field-mapping 返回 200', getMap1.status === 200);
  assert('响应包含 PO/RECEIPT/QC 三类',
    !!getMap1.body?.PO && !!getMap1.body?.RECEIPT && !!getMap1.body?.QC);

  const saveMap = await httpPost('/api/field-mapping', {
    body: { fileType: 'PO', mappings: { expectedQty: '采购数量' } },
  });
  assert('保存字段映射返回 200', saveMap.status === 200);
  assert('保存后 PO.expectedQty = "采购数量"', saveMap.body?.config?.PO?.expectedQty === '采购数量');

  const getMap2 = await httpGet('/api/field-mapping');
  assert('再次读取映射持久化生效', getMap2.body?.PO?.expectedQty === '采购数量');

  const resetOne = await httpDelete('/api/field-mapping?fileType=PO');
  assert('重置单个类型后 PO 回到默认',
    !resetOne.body?.config?.PO?.expectedQty || resetOne.body.config.PO.expectedQty !== '采购数量');

  const saveAll = await httpPost('/api/field-mapping', {
    body: { fileType: 'PO', mappings: { sku: '商品编码' } },
  });
  const resetAll = await httpDelete('/api/field-mapping');
  assert('全部重置返回 200', resetAll.status === 200);
  assert('全部重置后 PO.sku 恢复默认',
    !resetAll.body?.config?.PO?.sku || resetAll.body.config.PO.sku !== '商品编码');

  // -------- 7. 来源记录查询 + 日志 --------
  section('7. 来源记录查询 + 导入日志');

  const exList = await httpGet('/api/exceptions?pageSize=10');
  const firstEx = (exList.body?.data || [])[0];
  if (firstEx) {
    const src = await httpGet(`/api/exceptions/${firstEx.id}/sources`);
    assert('GET /api/exceptions/:id/sources 返回 200', src.status === 200);
    assert('来源包含 purchaseOrders/receiptOrders/qcRecords 三个数组',
      Array.isArray(src.body?.purchaseOrders) &&
      Array.isArray(src.body?.receiptOrders) &&
      Array.isArray(src.body?.qcRecords));
  } else {
    assert('存在异常记录用于来源查询', false);
  }

  const logs = await httpGet('/api/logs?limit=50');
  assert('GET /api/logs 返回数组', Array.isArray(logs.body));
  assert('至少有一条导入日志', logs.body?.length > 0);
  const hasLevels = logs.body?.every((l) => ['INFO', 'WARN', 'ERROR'].includes(l.level));
  assert('所有日志 level 合法 (INFO/WARN/ERROR)', !!hasLevels,
    `sample levels=${JSON.stringify(logs.body?.slice(0, 3).map((l) => l.level))}`);

  // -------- 8. OVERWRITE 策略验证 --------
  section('8. OVERWRITE 策略验证');

  const overwriteCsv = tmpFile('overwrite_po.csv',
    'poNo,sku,skuName,expectedQty,expectedDate,supplier\nPO20250001,SKU-A001,无线鼠标（新版）,999,2025-02-01,供应商Overwrite\n');
  const overwriteRes = await httpPost('/api/import', {
    form: { type: 'PO', strategy: 'OVERWRITE' }, file: overwriteCsv, fileFieldName: 'file',
  });
  assert('OVERWRITE 模式返回 200', overwriteRes.status === 200);
  fs.unlinkSync(overwriteCsv);

  // -------- 汇总 --------
  console.log(`\n\x1b[1m──────────────────────────────\x1b[0m`);
  console.log(`  \x1b[32m通过: ${passCount}\x1b[0m   \x1b[31m失败: ${failCount}\x1b[0m   总计: ${passCount + failCount}`);
  console.log(`\x1b[1m──────────────────────────────\x1b[0m\n`);
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((e) => {
  console.error('\n\x1b[31m脚本运行出错:\x1b[0m', e);
  process.exit(2);
});
