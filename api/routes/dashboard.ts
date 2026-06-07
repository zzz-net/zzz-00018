import { Router } from 'express';
import multer from 'multer';
import dashboardController from '../controllers/DashboardController';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

router.get('/statistics', dashboardController.getStatistics.bind(dashboardController));
router.get('/suppliers', dashboardController.getSuppliers.bind(dashboardController));
router.get('/batches', dashboardController.getBatches.bind(dashboardController));
router.delete('/batches/:id', dashboardController.deleteBatch.bind(dashboardController));
router.get('/exceptions', dashboardController.getExceptions.bind(dashboardController));
router.get('/exceptions/:id/sources', dashboardController.getExceptionSources.bind(dashboardController));
router.patch('/exceptions/:id', dashboardController.patchException.bind(dashboardController));
router.post('/import', upload.single('file'), dashboardController.importFile.bind(dashboardController));
router.post('/import/check-conflict', upload.single('file'), dashboardController.checkImportConflict.bind(dashboardController));
router.get('/export', dashboardController.exportCsv.bind(dashboardController));
router.get('/field-mapping', dashboardController.getFieldMapping.bind(dashboardController));
router.post('/field-mapping', dashboardController.saveFieldMapping.bind(dashboardController));
router.delete('/field-mapping', dashboardController.resetFieldMapping.bind(dashboardController));
router.get('/logs', dashboardController.getImportLogs.bind(dashboardController));

export default router;
