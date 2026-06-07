const http = require('http');

function post(pathname, body) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'localhost', port: 3001, path: pathname, method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
    if (body) {
      req.write(JSON.stringify(body));
      req.end();
    } else {
      req.end();
    }
  });
}

function del(pathname) {
  return new Promise((resolve, reject) => {
    const opts = {
      hostname: 'localhost', port: 3001, path: pathname, method: 'DELETE',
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
        if (ct.includes('text/csv') || ct.includes('application/json') && pathname.includes('export')) {
          resolve({ status: res.statusCode, headers: res.headers, body: data });
        } else {
          try { resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) }); }
          catch { resolve({ status: res.statusCode, headers: res.headers, body: data }); }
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
  let allPass = true;
  const startDate = '2025-01-01';
  const endDate = '2025-12-31';

  console.log('\n========== 周报模块测试 ==========');

  console.log('\n--- 阶段 0：健康检查 ---');
  const health = await get('/api/health');
  assert('API 健康检查', health.status === 200 && health.body?.success);

  console.log('\n--- 阶段 1：获取筛选选项（供应商/仓库） ---');
  const opts = await get('/api/weekly-reports/options');
  console.log('  选项:', JSON.stringify(opts.body));
  assert('获取筛选选项返回 200', opts.status === 200);
  assert('suppliers 为数组', Array.isArray(opts.body?.suppliers));
  assert('warehouses 为数组', Array.isArray(opts.body?.warehouses));

  console.log('\n--- 阶段 2：首次生成周报 ---');
  const gen1 = await post('/api/weekly-reports/generate', {
    filters: { startDate, endDate },
  });
  console.log('  HTTP', gen1.status);
  console.log('  body:', JSON.stringify(gen1.body).slice(0, 300));
  assert('首次生成返回 200', gen1.status === 200);
  assert('首次生成 success=true', gen1.body?.success === true);
  assert('生成的报告有 ID', typeof gen1.body?.report?.id === 'number');
  assert('报告版本 = 1', gen1.body?.report?.version === 1);
  assert('报告包含 summary', !!gen1.body?.report?.summary);
  assert('报告包含 6 个明细分类', gen1.body?.report?.details?.length === 6);

  const reportId1 = gen1.body.report.id;

  console.log('\n--- 阶段 3：重复生成（冲突检测） ---');
  const gen2 = await post('/api/weekly-reports/generate', {
    filters: { startDate, endDate },
  });
  console.log('  HTTP', gen2.status);
  console.log('  conflict:', gen2.body?.conflict);
  assert('重复生成返回 409 冲突', gen2.status === 409);
  assert('conflict=true', gen2.body?.conflict === true);
  assert('返回已存在报告信息', !!gen2.body?.existingReport);
  assert('已存在报告 ID 匹配首次生成', gen2.body?.existingReport?.id === reportId1);

  console.log('\n--- 阶段 4：冲突处理 - 覆盖现有版本 ---');
  const gen3 = await post('/api/weekly-reports/generate', {
    filters: { startDate, endDate },
    resolution: 'overwrite',
  });
  console.log('  HTTP', gen3.status);
  assert('覆盖返回 200', gen3.status === 200);
  assert('覆盖 success=true', gen3.body?.success === true);
  assert('覆盖后版本保持 1', gen3.body?.report?.version === 1);
  assert('覆盖后 ID 不变', gen3.body?.report?.id === reportId1);

  console.log('\n--- 阶段 5：冲突处理 - 另存为新版本 ---');
  const gen4 = await post('/api/weekly-reports/generate', {
    filters: { startDate, endDate },
    resolution: 'newVersion',
  });
  console.log('  HTTP', gen4.status);
  assert('另存为新版本返回 200', gen4.status === 200);
  assert('新版本 success=true', gen4.body?.success === true);
  assert('新版本 version = 2', gen4.body?.report?.version === 2);
  assert('新版本 ID 不同', gen4.body?.report?.id !== reportId1);

  const reportId2 = gen4.body.report.id;

  console.log('\n--- 阶段 6：获取周报列表 ---');
  const list = await get('/api/weekly-reports');
  console.log('  列表数:', list.body?.length);
  assert('列表返回 200', list.status === 200);
  assert('列表至少 2 份报告', list.body?.length >= 2);
  assert('列表项包含版本号', list.body?.every((r) => typeof r.version === 'number'));

  console.log('\n--- 阶段 7：获取单份周报详情 ---');
  const detail = await get(`/api/weekly-reports/${reportId1}`);
  assert('详情返回 200', detail.status === 200);
  assert('详情 ID 匹配', detail.body?.id === reportId1);
  assert('详情包含 summary', !!detail.body?.summary);
  assert('summary.newExceptions 是数字', typeof detail.body?.summary?.newExceptions === 'number');
  assert('summary.topSkus 是数组', Array.isArray(detail.body?.summary?.topSkus));
  assert('summary.topSuppliers 是数组', Array.isArray(detail.body?.summary?.topSuppliers));
  assert('包含处理时效分布', !!detail.body?.summary?.processingTimeDistribution);
  assert('明细有 6 个分类', detail.body?.details?.length === 6);

  console.log('\n--- 阶段 8：明细下钻验证（检查每个分类明细数据结构） ---');
  const categories = ['new', 'handled', 'unhandled', 'topSku', 'topSupplier', 'processing'];
  for (const cat of categories) {
    const d = detail.body.details.find((x) => x.category === cat);
    assert(`明细分类 "${cat}" 存在`, !!d);
    if (d) {
      assert(`分类 "${cat}" 有 label`, typeof d.categoryLabel === 'string');
      assert(`分类 "${cat}" records 是数组`, Array.isArray(d.records));
      if (d.records.length > 0) {
        const r = d.records[0];
        assert(`分类 "${cat}" 首条记录有 id`, typeof r.id === 'number');
        assert(`分类 "${cat}" 首条记录有 type`, !!r.type);
        assert(`分类 "${cat}" 首条记录有 sku`, !!r.sku);
      }
    }
  }

  console.log('\n--- 阶段 9：CSV 导出 ---');
  const csv = await get(`/api/weekly-reports/${reportId1}/export/csv`);
  console.log('  Content-Type:', csv.headers['content-type']);
  console.log('  内容长度:', csv.body?.length);
  console.log('  前 200 字符:', csv.body?.slice(0, 200));
  assert('CSV 返回 200', csv.status === 200);
  assert('CSV Content-Type 正确', csv.headers['content-type']?.includes('text/csv'));
  assert('CSV 非空', csv.body?.length > 0);
  assert('CSV 包含 UTF-8 BOM', csv.body?.charCodeAt(0) === 0xFEFF);
  assert('CSV 包含报告名称行', csv.body?.includes('库存异常周报'));
  assert('CSV 包含筛选条件', csv.body?.includes('筛选条件'));
  assert('CSV 包含汇总指标', csv.body?.includes('汇总指标'));
  assert('CSV 包含本周新增异常', csv.body?.includes('本周新增异常'));
  assert('CSV 包含 Top SKU', csv.body?.includes('Top SKU'));
  assert('CSV 包含 Top 供应商', csv.body?.includes('Top 供应商'));

  console.log('\n--- 阶段 10：JSON 导出 ---');
  const jsonExport = await get(`/api/weekly-reports/${reportId1}/export/json`);
  console.log('  Content-Type:', jsonExport.headers['content-type']);
  console.log('  内容长度:', jsonExport.body?.length);
  assert('JSON 返回 200', jsonExport.status === 200);
  assert('JSON Content-Type 正确', jsonExport.headers['content-type']?.includes('application/json'));
  assert('JSON 内容可解析', (() => {
    try { JSON.parse(jsonExport.body); return true; } catch { return false; }
  })());
  const parsed = JSON.parse(jsonExport.body);
  assert('JSON 包含筛选条件', !!parsed.filters);
  assert('JSON 包含生成时间', !!parsed.generatedAt);
  assert('JSON 包含汇总指标', !!parsed.summary);
  assert('JSON 包含明细记录', Array.isArray(parsed.details) && parsed.details.length > 0);

  console.log('\n--- 阶段 11：模拟重启后读取（验证持久化） ---');
  const listAfter = await get('/api/weekly-reports');
  console.log('  重启后（模拟）报告数:', listAfter.body?.length);
  assert('列表仍然包含 2 份报告', listAfter.body?.length >= 2);
  const ids = listAfter.body.map((r) => r.id);
  assert('报告 ID 1 仍然存在', ids.includes(reportId1));
  assert('报告 ID 2 仍然存在', ids.includes(reportId2));

  const detailAfter = await get(`/api/weekly-reports/${reportId1}`);
  assert('报告详情仍然可以读取', detailAfter.status === 200 && detailAfter.body?.id === reportId1);
  assert('报告筛选条件持久化正确', detailAfter.body?.filters?.startDate === startDate);
  assert('报告版本号持久化正确', detailAfter.body?.version === 1);

  console.log('\n--- 阶段 12：错误参数验证 ---');
  const badDate = await post('/api/weekly-reports/generate', {
    filters: { startDate: '2025-12-31', endDate: '2025-01-01' },
  });
  assert('开始日期晚于结束日期返回错误', badDate.status === 400 || !badDate.body?.success);

  const missingDate = await post('/api/weekly-reports/generate', {
    filters: { startDate: '', endDate: '' },
  });
  assert('缺少日期返回错误', missingDate.status === 400 || !missingDate.body?.success);

  const notFound = await get('/api/weekly-reports/999999');
  assert('不存在的报告返回 404', notFound.status === 404);

  const csvNotFound = await get('/api/weekly-reports/999999/export/csv');
  assert('不存在的报告 CSV 导出返回 404', csvNotFound.status === 404);

  const jsonNotFound = await get('/api/weekly-reports/999999/export/json');
  assert('不存在的报告 JSON 导出返回 404', jsonNotFound.status === 404);

  console.log('\n--- 阶段 13：清理测试数据 ---');
  const del1 = await del(`/api/weekly-reports/${reportId1}`);
  assert('删除报告 1 返回 200', del1.status === 200);
  const del2 = await del(`/api/weekly-reports/${reportId2}`);
  assert('删除报告 2 返回 200', del2.status === 200);
  const listFinal = await get('/api/weekly-reports');
  const remainingIds = listFinal.body.map((r) => r.id);
  assert('删除后报告 1 不在列表中', !remainingIds.includes(reportId1));
  assert('删除后报告 2 不在列表中', !remainingIds.includes(reportId2));

  console.log('\n========== 总结 ==========');
  if (process.exitCode) {
    console.log('存在失败的断言，请检查上方 ✗ FAIL 项');
  } else {
    console.log('全部周报模块测试通过！');
  }
})();
