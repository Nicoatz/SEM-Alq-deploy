import { Router } from 'express';
import { ajusteIndicesController } from '../../controllers/ajuste-indices.controller';
import { limpiezaDocumentosController } from '../../controllers/limpieza-documentos.controller';

const router = Router();

// Vercel Cron invoca la ruta con Authorization: Bearer CRON_SECRET.
router.get('/aplicar-ajustes-indices', ajusteIndicesController.procesar.bind(ajusteIndicesController));

// Borra los DNI y documentos de titularidad que se subieron al bucket y nunca se registraron (US-45, US-01
// y US-03). Misma autenticación que la anterior.
router.get(
  '/limpiar-documentos-verificacion',
  limpiezaDocumentosController.limpiar.bind(limpiezaDocumentosController)
);

export default router;