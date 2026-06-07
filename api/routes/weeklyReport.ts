import { Router } from 'express';
import weeklyReportController from '../controllers/WeeklyReportController';

const router = Router();

router.get('/options', weeklyReportController.getOptions.bind(weeklyReportController));
router.get('/', weeklyReportController.listReports.bind(weeklyReportController));
router.get('/:id', weeklyReportController.getReport.bind(weeklyReportController));
router.delete('/:id', weeklyReportController.deleteReport.bind(weeklyReportController));
router.post('/generate', weeklyReportController.generateReport.bind(weeklyReportController));
router.get('/:id/export/csv', weeklyReportController.exportCsv.bind(weeklyReportController));
router.get('/:id/export/json', weeklyReportController.exportJson.bind(weeklyReportController));

export default router;
