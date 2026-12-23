/**
 * index.ts — barrel del elenco único de mocks.
 *
 * Qué es: re-exporta los mocks de este directorio para que `services/`
 * importe desde un solo lugar (`@/lib/mocks`). Ver `README.md` para las
 * reglas del elenco. Solo lo importan los services (y, como excepción
 * documentada, el catálogo `/design-system`).
 */
export { usuarios, MOCK_PASSWORD, type UsuarioMock } from './usuarios.mock'
export { propiedades, type PropiedadMock, type FotoMock, type AlquilerMock } from './propiedades.mock'
export { reclamos, type FotoReclamoMock, type ReclamoMock } from './reclamos.mock'
export { conversacionDeReclamo, conversaciones, mensajes, SIN_CUENTA_PREFIJO, type ConversacionMock, type MensajeMock } from './mensajes.mock'
export { solicitudes, type SolicitudMock } from './solicitudes.mock'
export { notificaciones, type NotificacionMock } from './notificaciones.mock'
export { reporteUso } from './reporteUso.mock'
export { contratos, type CondicionesContratoMock, type ContratoMock, type FirmaMock, type FirmasMock } from './contratos.mock'
export {
  cobrosDePeriodos,
  periodos,
  periodosDeContrato,
  PLAZO_POR_CONTRATO,
  type CobroRegistradoMock,
  type PeriodoMock,
} from './periodos.mock'
export { dniDePrueba, verificaciones, type DocumentoMock, type VerificacionMock } from './verificaciones.mock'
