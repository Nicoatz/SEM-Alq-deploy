/**
 * notificaciones.mock.ts — los avisos del elenco (US-22 Recibir notificación y
 * US-23 Consultar notificación, modo mock).
 *
 * Qué es: una lista fija por usuario. No se simulan los triggers de la base:
 * cada aviso cuenta algo que ya pasó en el elenco (una solicitud, un reclamo, un
 * cobro, un mensaje o el envío a firma de CT-2026-0207), con la fecha de ese
 * hecho. Ver la tabla en `README.md`, "Las notificaciones".
 *
 * Textos: los mismos formatos que arma la base (`trg_notificar_*` en
 * `supabase/migrations/20261201000000_us22_notificaciones.sql` y
 * `20261202000000_us22_textos_notificaciones.sql`): dirección con calle y
 * número sin piso, título del reclamo "Reclamo: <tipo>" (como lo genera el back)
 * y el monto del pago con `$ ` y puntos de miles.
 *
 * NOTA: Matías no tiene avisos (no le respondieron nada): es la cuenta para ver
 * el estado vacío. Lo que se marca como leído se guarda en
 * `rentar:mock:notificaciones`.
 *
 * Quién lo usa: `services/adapters/notificacion-mock.adapter.ts`.
 */
import type { TipoNotificacion } from '@/lib/notificaciones/tipos'

/** Un aviso del elenco. Los ids de las referencias son los del resto del elenco. */
export interface NotificacionMock {
  id: string
  /** Cuenta que recibe el aviso. */
  userId: string
  rolDestino: 'locador' | 'locatario'
  tipo: TipoNotificacion
  titulo: string
  mensaje: string
  propertyId: string | null
  solicitudId: string | null
  reclamoId: string | null
  contractId: string | null
  conversationId: string | null
  cantidad: number
  leida: boolean
  /** Fecha y hora ISO del hecho (`fecha_actualizacion`). */
  fecha: string
}

/** Lo común de un aviso: sin referencias, uno solo y sin leer. */
function aviso(datos: Pick<NotificacionMock, 'id' | 'userId' | 'rolDestino' | 'tipo' | 'titulo' | 'mensaje' | 'fecha'> & Partial<NotificacionMock>): NotificacionMock {
  return { propertyId: null, solicitudId: null, reclamoId: null, contractId: null, conversationId: null, cantidad: 1, leida: false, ...datos }
}

export const notificaciones: NotificacionMock[] = [
  // ─── Nicolás (locador) ────────────────────────────────────────────────
  aviso({
    id: 'NTF-0001',
    userId: 'usr-nicolas',
    rolDestino: 'locador',
    tipo: 'mensaje_nuevo',
    titulo: 'Mensaje nuevo',
    mensaje: 'Julieta Peralta te envió un mensaje sobre Rondeau 480.',
    propertyId: 'prop-rondeau-480',
    conversationId: 'CNV-0002',
    fecha: '2026-09-22T19:40:00-03:00',
  }),
  aviso({
    id: 'NTF-0002',
    userId: 'usr-nicolas',
    rolDestino: 'locador',
    tipo: 'mensaje_nuevo',
    titulo: 'Mensaje nuevo',
    mensaje: 'Matías Quiroga te envió un mensaje sobre Fructuoso Rivera 785.',
    propertyId: 'prop-rivera-785',
    conversationId: 'CNV-0003',
    fecha: '2026-09-21T10:15:00-03:00',
  }),
  aviso({
    id: 'NTF-0003',
    userId: 'usr-nicolas',
    rolDestino: 'locador',
    tipo: 'solicitud_recibida',
    titulo: 'Nueva solicitud de alquiler',
    mensaje: 'Matías Quiroga quiere alquilar Rondeau 480.',
    propertyId: 'prop-rondeau-480',
    solicitudId: 'SOL-2026-0032',
    fecha: '2026-09-19T18:40:00-03:00',
  }),
  aviso({
    id: 'NTF-0004',
    userId: 'usr-nicolas',
    rolDestino: 'locador',
    tipo: 'mensaje_nuevo',
    titulo: 'Mensaje nuevo',
    mensaje: 'Sofía Ledesma te envió un mensaje sobre Obispo Trejo 1250.',
    propertyId: 'prop-obispo-trejo-1250',
    conversationId: 'CNV-0001',
    leida: true,
    fecha: '2026-09-18T11:24:00-03:00',
  }),
  aviso({
    id: 'NTF-0005',
    userId: 'usr-nicolas',
    rolDestino: 'locador',
    tipo: 'reclamo_registrado',
    titulo: 'Nuevo reclamo',
    mensaje: 'Sofía Ledesma registró el reclamo "Reclamo: Reparación de artefactos" sobre Obispo Trejo 1250.',
    propertyId: 'prop-obispo-trejo-1250',
    reclamoId: 'RCL-2026-0043',
    contractId: 'CT-2026-0148',
    fecha: '2026-09-16T08:05:00-03:00',
  }),
  aviso({
    id: 'NTF-0006',
    userId: 'usr-nicolas',
    rolDestino: 'locador',
    tipo: 'mensaje_nuevo',
    titulo: 'Mensaje nuevo',
    mensaje: 'Sofía Ledesma te envió un mensaje en el reclamo "Reclamo: Reparación del inmueble" de Obispo Trejo 1250.',
    propertyId: 'prop-obispo-trejo-1250',
    reclamoId: 'RCL-2026-0041',
    contractId: 'CT-2026-0148',
    conversationId: 'CNV-RCL-2026-0041',
    leida: true,
    fecha: '2026-09-14T11:24:00-03:00',
  }),
  aviso({
    id: 'NTF-0007',
    userId: 'usr-nicolas',
    rolDestino: 'locador',
    tipo: 'solicitud_cancelada',
    titulo: 'Cancelaron una solicitud',
    mensaje: 'Matías Quiroga canceló su solicitud de alquiler para Fructuoso Rivera 785.',
    propertyId: 'prop-rivera-785',
    solicitudId: 'SOL-2026-0035',
    leida: true,
    fecha: '2026-09-10T08:45:00-03:00',
  }),
  aviso({
    id: 'NTF-0008',
    userId: 'usr-nicolas',
    rolDestino: 'locador',
    tipo: 'reclamo_resuelto',
    titulo: 'Reclamo resuelto',
    mensaje: 'Sofía Ledesma marcó como resuelto el reclamo "Reclamo: Pintura" sobre Obispo Trejo 1250.',
    propertyId: 'prop-obispo-trejo-1250',
    reclamoId: 'RCL-2026-0032',
    contractId: 'CT-2026-0148',
    leida: true,
    fecha: '2026-07-21T18:02:00-03:00',
  }),

  // ─── Sofía (locataria de Obispo Trejo y locadora de Mariano Moreno) ───
  aviso({
    id: 'NTF-0009',
    userId: 'usr-sofia',
    rolDestino: 'locador',
    tipo: 'reclamo_registrado',
    titulo: 'Nuevo reclamo',
    mensaje: 'Camila Ríos registró el reclamo "Reclamo: Reparación de artefactos" sobre Mariano Moreno 285.',
    propertyId: 'prop-mariano-moreno-285',
    reclamoId: 'RCL-2026-0040',
    contractId: 'CT-2026-0133',
    fecha: '2026-09-21T20:10:00-03:00',
  }),
  aviso({
    id: 'NTF-0010',
    userId: 'usr-sofia',
    rolDestino: 'locatario',
    tipo: 'mensaje_nuevo',
    titulo: 'Mensaje nuevo',
    mensaje: 'Nicolás Arrieta te envió un mensaje sobre Obispo Trejo 1250.',
    propertyId: 'prop-obispo-trejo-1250',
    conversationId: 'CNV-0001',
    fecha: '2026-09-18T11:31:00-03:00',
  }),
  aviso({
    id: 'NTF-0011',
    userId: 'usr-sofia',
    rolDestino: 'locador',
    tipo: 'reclamo_registrado',
    titulo: 'Nuevo reclamo',
    mensaje: 'Camila Ríos registró el reclamo "Reclamo: Reparación del inmueble" sobre Mariano Moreno 285.',
    propertyId: 'prop-mariano-moreno-285',
    reclamoId: 'RCL-2026-0039',
    contractId: 'CT-2026-0133',
    leida: true,
    fecha: '2026-09-15T10:30:00-03:00',
  }),
  aviso({
    id: 'NTF-0012',
    userId: 'usr-sofia',
    rolDestino: 'locatario',
    tipo: 'mensaje_nuevo',
    titulo: 'Mensaje nuevo',
    mensaje: 'Nicolás Arrieta te envió un mensaje en el reclamo "Reclamo: Reparación del inmueble" de Obispo Trejo 1250.',
    propertyId: 'prop-obispo-trejo-1250',
    reclamoId: 'RCL-2026-0041',
    contractId: 'CT-2026-0148',
    conversationId: 'CNV-RCL-2026-0041',
    fecha: '2026-09-14T11:31:00-03:00',
  }),
  aviso({
    id: 'NTF-0013',
    userId: 'usr-sofia',
    rolDestino: 'locatario',
    tipo: 'reclamo_en_proceso',
    titulo: 'Tu reclamo está en proceso',
    mensaje: 'Tu reclamo "Reclamo: Reparación del inmueble" sobre Obispo Trejo 1250 está en proceso: el locador respondió.',
    propertyId: 'prop-obispo-trejo-1250',
    reclamoId: 'RCL-2026-0041',
    contractId: 'CT-2026-0148',
    leida: true,
    fecha: '2026-09-14T10:41:00-03:00',
  }),
  aviso({
    id: 'NTF-0014',
    userId: 'usr-sofia',
    rolDestino: 'locador',
    tipo: 'mensaje_nuevo',
    titulo: 'Mensaje nuevo',
    mensaje: 'Camila Ríos te envió un mensaje sobre Mariano Moreno 285.',
    propertyId: 'prop-mariano-moreno-285',
    conversationId: 'CNV-0006',
    leida: true,
    fecha: '2026-09-10T12:20:00-03:00',
  }),
  aviso({
    id: 'NTF-0015',
    userId: 'usr-sofia',
    rolDestino: 'locatario',
    tipo: 'pago_registrado',
    titulo: 'Se registró tu pago de septiembre · $ 470.000',
    mensaje: 'Se registró tu pago del período 09/2026 de Obispo Trejo 1250. Ya podés ver el comprobante RC-2026-0911.',
    propertyId: 'prop-obispo-trejo-1250',
    contractId: 'CT-2026-0148',
    leida: true,
    fecha: '2026-09-03T11:15:00-03:00',
  }),
  aviso({
    id: 'NTF-0016',
    userId: 'usr-sofia',
    rolDestino: 'locatario',
    tipo: 'pago_registrado',
    titulo: 'Se registró tu pago de agosto · $ 470.000',
    mensaje: 'Se registró tu pago del período 08/2026 de Obispo Trejo 1250. Ya podés ver el comprobante RC-2026-0811.',
    propertyId: 'prop-obispo-trejo-1250',
    contractId: 'CT-2026-0148',
    leida: true,
    fecha: '2026-08-05T09:40:00-03:00',
  }),

  // ─── Julieta (locataria) ──────────────────────────────────────────────
  aviso({
    id: 'NTF-0017',
    userId: 'usr-julieta',
    rolDestino: 'locatario',
    tipo: 'contrato_enviado_firma',
    titulo: 'Tenés un contrato para firmar',
    mensaje: 'El contrato de Rondeau 480 está listo para tu firma.',
    propertyId: 'prop-rondeau-480',
    contractId: 'CT-2026-0207',
    fecha: '2026-09-22T11:40:00-03:00',
  }),
  aviso({
    id: 'NTF-0018',
    userId: 'usr-julieta',
    rolDestino: 'locatario',
    tipo: 'solicitud_aceptada',
    titulo: 'Aceptaron tu solicitud',
    mensaje: 'Tu solicitud de alquiler para Achával Rodríguez 245 fue aceptada.',
    propertyId: 'prop-otro-05',
    solicitudId: 'SOL-2026-0036',
    fecha: '2026-09-21T12:30:00-03:00',
  }),
  aviso({
    id: 'NTF-0019',
    userId: 'usr-julieta',
    rolDestino: 'locatario',
    tipo: 'solicitud_rechazada',
    titulo: 'Rechazaron tu solicitud',
    mensaje: 'Tu solicitud de alquiler para 27 de Abril 370 fue rechazada.',
    propertyId: 'prop-otro-03',
    solicitudId: 'SOL-2026-0037',
    leida: true,
    fecha: '2026-09-08T10:00:00-03:00',
  }),

  // ─── Diego (locatario) ────────────────────────────────────────────────
  aviso({
    id: 'NTF-0020',
    userId: 'usr-diego',
    rolDestino: 'locatario',
    tipo: 'solicitud_aceptada',
    titulo: 'Aceptaron tu solicitud',
    mensaje: 'Tu solicitud de alquiler para Fructuoso Rivera 785 fue aceptada.',
    propertyId: 'prop-rivera-785',
    solicitudId: 'SOL-2026-0034',
    fecha: '2026-09-14T11:00:00-03:00',
  }),
  aviso({
    id: 'NTF-0021',
    userId: 'usr-diego',
    rolDestino: 'locatario',
    tipo: 'mensaje_nuevo',
    titulo: 'Mensaje nuevo',
    mensaje: 'Nicolás Arrieta te envió un mensaje sobre Rondeau 480.',
    propertyId: 'prop-rondeau-480',
    conversationId: 'CNV-0005',
    leida: true,
    fecha: '2026-09-08T12:30:00-03:00',
  }),
  aviso({
    id: 'NTF-0022',
    userId: 'usr-diego',
    rolDestino: 'locatario',
    tipo: 'solicitud_rechazada',
    titulo: 'Rechazaron tu solicitud',
    mensaje: 'Tu solicitud de alquiler para Rondeau 480 fue rechazada.',
    propertyId: 'prop-rondeau-480',
    solicitudId: 'SOL-2026-0033',
    leida: true,
    fecha: '2026-09-04T09:30:00-03:00',
  }),

  // ─── Camila (locataria) ───────────────────────────────────────────────
  aviso({
    id: 'NTF-0023',
    userId: 'usr-camila',
    rolDestino: 'locatario',
    tipo: 'reclamo_en_proceso',
    titulo: 'Tu reclamo está en proceso',
    mensaje: 'Tu reclamo "Reclamo: Reparación del inmueble" sobre Mariano Moreno 285 está en proceso: el locador respondió.',
    propertyId: 'prop-mariano-moreno-285',
    reclamoId: 'RCL-2026-0039',
    contractId: 'CT-2026-0133',
    fecha: '2026-09-15T18:05:00-03:00',
  }),
  aviso({
    id: 'NTF-0024',
    userId: 'usr-camila',
    rolDestino: 'locatario',
    tipo: 'mensaje_nuevo',
    titulo: 'Mensaje nuevo',
    mensaje: 'Sofía Ledesma te envió un mensaje sobre Mariano Moreno 285.',
    propertyId: 'prop-mariano-moreno-285',
    conversationId: 'CNV-0006',
    leida: true,
    fecha: '2026-09-10T12:00:00-03:00',
  }),
  aviso({
    id: 'NTF-0025',
    userId: 'usr-camila',
    rolDestino: 'locatario',
    tipo: 'pago_registrado',
    titulo: 'Se registró tu pago de agosto · $ 510.000',
    mensaje: 'Se registró tu pago del período 08/2026 de Mariano Moreno 285. Ya podés ver el comprobante RC-2026-0805.',
    propertyId: 'prop-mariano-moreno-285',
    contractId: 'CT-2026-0133',
    leida: true,
    fecha: '2026-08-04T10:25:00-03:00',
  }),

  // ─── Verificación de identidad (US-22 con US-47) ─────────────────────
  // Los avisos de las solicitudes ya resueltas del elenco (`verificaciones.mock.ts`), con los textos
  // de `notificar_verificacion_resuelta`. Llegan como locatario (la tabla exige un rol), pero son de la
  // cuenta: Sofía, que tiene los dos roles, no ve "Como locatario" ni cambia de rol al abrirlo. Los de
  // propiedad no tienen semilla (no hay ninguna resuelta en el elenco): aparecen al resolver una como admin.
  aviso({
    id: 'NTF-0026',
    userId: 'usr-sofia',
    rolDestino: 'locatario',
    tipo: 'identidad_aprobada',
    titulo: 'Aprobaron tu identidad',
    mensaje: 'Revisaron tu DNI y acreditaron tu identidad. Ya podés publicar propiedades y solicitar alquileres.',
    leida: true,
    fecha: '2026-08-06T11:05:00-03:00',
  }),
  aviso({
    id: 'NTF-0027',
    userId: 'usr-camila',
    rolDestino: 'locatario',
    tipo: 'identidad_rechazada',
    titulo: 'Rechazaron tu identidad',
    mensaje:
      'Revisaron tu DNI y no acreditaron tu identidad. Motivo: La foto del frente está borrosa y no se puede leer el número de documento. Podés corregir tus datos y volver a enviarlos desde Mi perfil.',
    fecha: '2026-09-11T10:20:00-03:00',
  }),
]
