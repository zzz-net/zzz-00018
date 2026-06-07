import { Request, Response } from 'express';
import weeklyReportService from '../services/WeeklyReportService';
import logger from '../services/Logger';
import type {
  WeeklyReportFilters,
  ConflictResolution,
  ExceptionType,
} from '../../shared/types';

export class WeeklyReportController {
  async listReports(_req: Request, res: Response) {
    try {
      const reports = weeklyReportService.listReports();
      res.json(reports);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error('获取周报列表失败', { error: msg });
      res.status(500).json({ error: '获取周报列表失败，请稍后重试' });
    }
  }

  async getReport(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id) {
        res.status(400).json({ error: '无效的周报ID' });
        return;
      }
      const report = weeklyReportService.getReport(id);
      if (!report) {
        res.status(404).json({ error: '周报不存在' });
        return;
      }
      res.json(report);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error('获取周报详情失败', { id: req.params.id, error: msg });
      res.status(500).json({ error: '获取周报详情失败，请稍后重试' });
    }
  }

  async deleteReport(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id) {
        res.status(400).json({ error: '无效的周报ID' });
        return;
      }
      weeklyReportService.deleteReport(id);
      res.json({ success: true });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error('删除周报失败', { id: req.params.id, error: msg });
      res.status(500).json({ error: '删除周报失败，请稍后重试' });
    }
  }

  async getOptions(_req: Request, res: Response) {
    try {
      const suppliers = weeklyReportService.getSuppliers();
      const warehouses = weeklyReportService.getWarehouses();
      res.json({ suppliers, warehouses });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error('获取筛选选项失败', { error: msg });
      res.status(500).json({ error: '获取筛选选项失败' });
    }
  }

  async generateReport(req: Request, res: Response) {
    try {
      const body = req.body as {
        filters: WeeklyReportFilters;
        resolution?: ConflictResolution;
        reportName?: string;
      };
      if (!body.filters) {
        res.status(400).json({ error: '缺少筛选条件' });
        return;
      }
      if (body.resolution && !['overwrite', 'newVersion'].includes(body.resolution)) {
        res.status(400).json({ error: '无效的冲突处理方式' });
        return;
      }
      const result = weeklyReportService.generateReport(
        body.filters,
        body.resolution,
        body.reportName
      );
      if (!result.success) {
        if (result.conflict) {
          res.status(409).json(result);
        } else {
          res.status(400).json(result);
        }
        return;
      }
      res.json(result);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error('生成周报异常', { body: req.body, error: msg });
      res.status(500).json({ success: false, error: '生成周报失败，请稍后重试' });
    }
  }

  async exportCsv(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id) {
        res.status(400).json({ error: '无效的周报ID' });
        return;
      }
      const csv = weeklyReportService.exportCsv(id);
      if (csv === null) {
        logger.error('导出CSV失败：周报不存在或导出出错', { id });
        res.status(404).json({ error: '导出失败：周报不存在或格式错误' });
        return;
      }
      const report = weeklyReportService.getReport(id);
      const filename = report
        ? `weekly-report-${report.filters.startDate}-${report.filters.endDate}-v${report.version}.csv`
        : `weekly-report-${id}.csv`;
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(csv);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error('导出CSV异常', { id: req.params.id, error: msg });
      res.status(500).json({ error: '导出CSV失败，请稍后重试' });
    }
  }

  async exportJson(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      if (!id) {
        res.status(400).json({ error: '无效的周报ID' });
        return;
      }
      const json = weeklyReportService.exportJson(id);
      if (json === null) {
        logger.error('导出JSON失败：周报不存在或导出出错', { id });
        res.status(404).json({ error: '导出失败：周报不存在或格式错误' });
        return;
      }
      const report = weeklyReportService.getReport(id);
      const filename = report
        ? `weekly-report-${report.filters.startDate}-${report.filters.endDate}-v${report.version}.json`
        : `weekly-report-${id}.json`;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(json);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      logger.error('导出JSON异常', { id: req.params.id, error: msg });
      res.status(500).json({ error: '导出JSON失败，请稍后重试' });
    }
  }
}

export default new WeeklyReportController();
