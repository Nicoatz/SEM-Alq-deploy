import { Router } from 'express';
import { ajusteIndicesController } from '../../controllers/ajuste-indices.controller';

const router = Router();

// Vercel Cron invoca la ruta con Authorization: Bearer CRON_SECRET.
router.get('/aplicar-ajustes-indices', ajusteIndicesController.procesar.bind(ajusteIndicesController));

export default router;