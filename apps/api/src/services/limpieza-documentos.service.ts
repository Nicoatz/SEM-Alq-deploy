/**
 * Limpieza diaria de documentos de verificación que quedaron sin registro (US-45, US-01 y US-03).
 *
 * Por qué: el navegador sube el DNI o la titularidad al bucket privado antes de mandar el envío. Si el envío
 * falla y el usuario no reintenta (o reintenta con otros archivos), el archivo queda en el bucket sin dueño.
 * Son datos personales: no se pueden acumular. Detalle en la migración
 * `20261224000000_documentos_verificacion_huerfanos.sql`.
 *
 * Quién lo usa: `limpieza-documentos.controller.ts`, que llama la tarea programada de Vercel
 * (`schedules` en `vercel.json`). Contra qué: `documentos-huerfanos.repository.ts`.
 */
import {
  documentosHuerfanosRepository,
  IDocumentosHuerfanosRepository,
} from '../repositories/documentos-huerfanos.repository';

/**
 * Antigüedad mínima para borrar un archivo sin registro. NOTA: la URL firmada para subir dura 2 horas, así
 * que con un día no se borra nada que todavía pueda estar esperando su envío.
 */
export const ANTIGUEDAD_HORAS_HUERFANOS = 24;

/** Archivos por corrida. Con una corrida por día alcanza de sobra; si quedan más, siguen al día siguiente. */
export const LIMITE_HUERFANOS_POR_CORRIDA = 1000;

export interface ResultadoLimpiezaDocumentos {
  encontrados: number;
  borrados: number;
  /** Encontrados que Storage no confirmó como borrados: se reintentan en la próxima corrida. */
  pendientes: number;
  /** True si se llegó al límite: puede haber más para la próxima corrida. */
  hay_mas: boolean;
}

export class LimpiezaDocumentosService {
  constructor(private readonly repo: IDocumentosHuerfanosRepository = documentosHuerfanosRepository) {}

  async limpiarHuerfanos(): Promise<ResultadoLimpiezaDocumentos> {
    const huerfanos = await this.repo.listar(ANTIGUEDAD_HORAS_HUERFANOS, LIMITE_HUERFANOS_POR_CORRIDA);
    const paths = huerfanos.map(h => h.storage_path);
    const borrados = await this.repo.eliminar(paths);

    return {
      encontrados: paths.length,
      borrados: borrados.length,
      pendientes: paths.length - borrados.length,
      hay_mas: paths.length === LIMITE_HUERFANOS_POR_CORRIDA,
    };
  }
}

export const limpiezaDocumentosService = new LimpiezaDocumentosService();
