/**
 * reporteUso.mock.ts — el reporte de uso de la plataforma que ve el
 * administrador en modo mock (US-29).
 *
 * Qué es: un agregado fijo, ya con la forma del tipo de vista (`ReporteUso`).
 * NOTA: no se calcula del elenco a propósito: las personas y propiedades del
 * elenco no tienen fecha de alta ni de publicación, y el embudo cuenta
 * visitantes que no tienen cuenta. Son números chicos, del tamaño del piloto, y
 * coherentes entre sí (el embudo baja etapa por etapa y los contratos firmados
 * del período son la suma de los meses). "Hoy" es el 23/09/2026 del elenco.
 * Las búsquedas (`busqueda_exitosa`) figuran como fuente sin datos completos:
 * es el caso del aviso de cobertura de la pantalla, como pasa hoy en real.
 *
 * Quién lo usa: la rama mock de `services/admin.service.ts`. Ninguna pantalla lo
 * importa directo.
 */
import type { ReporteUso } from '@/lib/admin/tipos'

/** El reporte de abril a septiembre de 2026 (septiembre en curso: 23 de 30 días). */
export const reporteUso: ReporteUso = {
  generadoEl: '2026-09-23T12:00:00.000Z',
  periodo: {
    desde: '2026-04',
    hasta: '2026-09',
    diasTranscurridos: 23,
    diasDelMes: 30,
    mesIncompleto: true,
    datosIncompletos: true,
    fuentesSinDatos: ['busqueda_exitosa'],
  },
  totales: {
    // Las seis cuentas del elenco más la del administrador.
    usuarios: 7,
    propiedadesPublicadas: 19,
    contratosVigentes: 6,
    pagosDelMes: 5,
  },
  meses: [
    { mes: '2026-04', altas: 1, publicaciones: 3, contratosFirmados: 1 },
    { mes: '2026-05', altas: 2, publicaciones: 4, contratosFirmados: 1 },
    { mes: '2026-06', altas: 1, publicaciones: 2, contratosFirmados: 0 },
    { mes: '2026-07', altas: 0, publicaciones: 3, contratosFirmados: 1 },
    { mes: '2026-08', altas: 2, publicaciones: 2, contratosFirmados: 1 },
    { mes: '2026-09', altas: 3, publicaciones: 4, contratosFirmados: 0 },
  ],
  // Septiembre contra agosto: altas +50 %, publicaciones +100 %, contratos de 1 a 0 (−100 %).
  variaciones: { altas: 50, publicaciones: 100, contratosFirmados: -100 },
  beneficios: {
    diasAceptacionAFirma: 6.5,
    casosConFechas: 4,
    porcentajeFirmaRemota: 75,
    contratosFirmaRemota: 3,
    contratosFirmados: 4,
  },
  embudo: {
    visitantesQueBuscaron: 48,
    registrados: 9,
    conSolicitud: 7,
    solicitudesAceptadas: 5,
    contratosFirmados: 4,
    contratosConGarante: 2,
  },
}
