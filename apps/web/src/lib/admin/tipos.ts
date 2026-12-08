/**
 * tipos.ts — los tipos de vista del panel del administrador.
 *
 * Qué es: lo que usa la pantalla de uso de la plataforma, igual en modo mock y
 * en real. El adaptador (`services/adapters/reporte-uso.adapter.ts`) traduce a
 * esto el `ReporteUsoResponse` del back, y el mock (`lib/mocks/reporteUso.mock.ts`)
 * ya viene con esta forma. Un dato que el back no manda queda en `null`.
 * Vive en el front porque `packages/shared-types` no tiene todavía el reporte de
 * uso. TODO(front): pasarlo al paquete cuando se pueda tocar (anotado para el equipo).
 * Cubre: US-29 Generar y emitir reportes de uso de la plataforma.
 * Quién lo usa: `services/admin.service.ts`, `lib/admin/*` y `components/admin/*`.
 */

/** Un mes de "Actividad mes a mes" (US-29: tres series). */
export interface MesDeUso {
  /** `AAAA-MM`. */
  mes: string
  altas: number
  publicaciones: number
  contratosFirmados: number
}

/** El reporte de uso de la plataforma (US-29). */
export interface ReporteUso {
  /** ISO del momento en que se calculó. */
  generadoEl: string
  periodo: {
    /** `AAAA-MM`. */
    desde: string
    /** `AAAA-MM`: el mes en curso. */
    hasta: string
    diasTranscurridos: number
    diasDelMes: number
    /** US-29: "si el último mes está en curso, se dibuja igual y se aclara". */
    mesIncompleto: boolean
    /** Alguna métrica no tiene datos desde el principio del período. */
    datosIncompletos: boolean
    /** Métricas que el back todavía no registra. */
    fuentesSinDatos: string[]
  }
  totales: {
    usuarios: number
    propiedadesPublicadas: number
    contratosVigentes: number
    pagosDelMes: number
  }
  /** Seis meses en orden; el último es el actual. */
  meses: MesDeUso[]
  /** Variación del último mes contra el anterior, en %; `null` si no hay base. */
  variaciones: { altas: number | null; publicaciones: number | null; contratosFirmados: number | null }
  beneficios: {
    /** B-01: días promedio entre la solicitud aceptada y la firma completa; `null` sin casos. */
    diasAceptacionAFirma: number | null
    casosConFechas: number
    /** B-02: % de contratos con al menos una firma remota (0 a 100). */
    porcentajeFirmaRemota: number
    contratosFirmaRemota: number
    contratosFirmados: number
  }
  embudo: {
    visitantesQueBuscaron: number
    registrados: number
    conSolicitud: number
    solicitudesAceptadas: number
    contratosFirmados: number
    contratosConGarante: number
  }
}
