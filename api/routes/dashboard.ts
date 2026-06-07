import { Router } from 'express';
import multer from 'multer';
import dashboardController from '../controllers/DashboardController';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

router.get('/statistics', dashboardController.getStatistics.bind(dashboardController));
router.get('/batches', dashboardController.getBatches.bind(dashboardController));
router.delete('/batches/:id', dashboardController.deleteBatch.bind(dashboardController));
router.get('/exceptions', dashboardController.getExceptions.bind(dashboardController));
router.patch('/exceptions/:id', dashboardController.patchException.bind(dashboardController));
router.post('/import', upload.single('file'), dashboardController.importFile.bind(dashboardController));
router.get('/export', dashboardController.exportCsv.bind(dashboardController));

export default router;
