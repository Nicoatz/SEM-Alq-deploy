/**
 * verificacion-mock.adapter.ts — la identidad y las solicitudes de verificación en modo mock.
 *
 * Qué es: lee las solicitudes del elenco (`lib/mocks/verificaciones.mock.ts`) más las guardadas en
 * este navegador (`rentar:mock:verificaciones`), y de ahí saca el estado de la identidad de cada
 * cuenta, con las mismas reglas que la base (migraciones `20261211*_us45_*` y
 * `20261212000001_us21_identidad_al_modificar_datos.sql`).
 * Cubre: US-45 Acreditar identidad, US-46, US-47 y la parte de US-21 que toca la identidad.
 * Quién lo usa: la rama mock de `perfil.service.ts`, `solicitudes.service.ts` y
 * `verificaciones.service.ts`. Está aparte de este último para que `perfil.service` lo pueda usar sin
 * importar `verificaciones.service` (que a su vez usa el perfil).
 */
import type { IdentidadUsuario } from '@rentar/shared-types'
import { dniDePrueba, verificaciones as verificacionesElenco, type VerificacionMock } from '@/lib/mocks'
import { ahoraIso } from '@/lib/utils/fechas'
import { formatoTitularidad } from '@/lib/validation/titularidad.rules'
import { ServiceError } from '../shared/errors'
import { CODIGO_IDENTIDAD_NO_VERIFICADA, mensajeIdentidadRequerida, type AccionConIdentidad } from './verificacion.adapter'
import { readMockCollection, saveMockRecord } from '../shared/mockStore'

/** Todas las solicitudes: el elenco con lo guardado en el navegador encima. */
export function readVerificacionesMock(): VerificacionMock[] {
  return readMockCollection('verificaciones', verificacionesElenco)
}

/** Guarda (o reemplaza) una solicitud. `false` si `localStorage` está lleno o bloqueado. */
export function guardarVerificacionMock(verificacion: VerificacionMock): boolean {
  return saveMockRecord('verificaciones', verificacion)
}

/** La solicitud de identidad de una cuenta (hay una sola por usuario: los reenvíos la reabren). */
export function verificacionIdentidadMockDe(userId: string): VerificacionMock | null {
  return readVerificacionesMock().find((item) => item.tipo === 'identidad' && item.userId === userId) ?? null
}

/**
 * La identidad de una cuenta, como la devuelve `GET /verificaciones/identidad` (`aIdentidadDTO` del
 * back): el motivo solo si está rechazada, la fecha de envío salvo "Sin acreditar" y la de resolución
 * solo si está aprobada o rechazada. Sin solicitud, o invalidada por un cambio de datos (US-21):
 * "Sin acreditar".
 */
export function identidadMockDe(userId: string): IdentidadUsuario {
  const verificacion = verificacionIdentidadMockDe(userId)
  if (!verificacion || verificacion.invalidada) {
    return { estado: 'sin_acreditar', motivoRechazo: null, fechaEnvio: null, fechaResolucion: null }
  }
  const resuelta = verificacion.estado !== 'pendiente'
  return {
    estado: verificacion.estado,
    motivoRechazo: verificacion.estado === 'rechazada' ? verificacion.motivoRechazo : null,
    fechaEnvio: verificacion.fechaEnvio,
    fechaResolucion: resuelta ? verificacion.fechaResolucion : null,
  }
}

/**
 * US-21: el usuario cambió nombre, apellido, DNI o fecha de nacimiento con la identidad acreditada.
 * Vuelve a "Sin acreditar" y se borra el motivo de un rechazo anterior (como el trigger de la base).
 * @returns `false` si no se pudo guardar.
 */
export function invalidarIdentidadMock(userId: string): boolean {
  const verificacion = verificacionIdentidadMockDe(userId)
  if (!verificacion || verificacion.estado !== 'aprobada' || verificacion.invalidada) return true
  return guardarVerificacionMock({ ...verificacion, invalidada: true, motivoRechazo: null })
}

/**
 * Para solicitar un alquiler (US-35) o registrar una propiedad (US-01) hace falta la identidad
 * acreditada (US-45). Mismo 403 que el back (`IDENTIDAD_NO_VERIFICADA`), con el texto que explica qué
 * falta según el estado.
 */
export function exigirIdentidadMock(userId: string, accion: AccionConIdentidad): void {
  const { estado } = identidadMockDe(userId)
  if (estado !== 'aprobada') {
    throw new ServiceError('forbidden', mensajeIdentidadRequerida(estado, accion), CODIGO_IDENTIDAD_NO_VERIFICADA)
  }
}

/** Los documentos de titularidad de prueba de una solicitud (ver la NOTA de {@link crearVerificacionPropiedadMock}). */
function documentosTitularidadMock(id: string, direccion: string, documentos: readonly File[], ahora: string): VerificacionMock['documentos'] {
  return documentos.map((file, indice) => ({
    id: `${id}-titularidad-${indice + 1}`,
    tipo: 'titularidad',
    nombreOriginal: file.name,
    formato: formatoTitularidad(file) ?? 'pdf',
    tamanoBytes: file.size,
    subidoEn: ahora,
    url: dniDePrueba('titularidad', `${direccion} · ${file.name}`),
  }))
}

/**
 * US-01 en mock: la solicitud de verificación de la titularidad que crea el alta, pendiente, con los
 * documentos adjuntos. NOTA: los documentos no se guardan (no entran en `localStorage`): el detalle
 * del administrador muestra una imagen de prueba con el nombre de cada uno.
 * @returns `false` si no se pudo guardar.
 */
export function crearVerificacionPropiedadMock(userId: string, propertyId: string, direccion: string, documentos: readonly File[]): boolean {
  const ahora = ahoraIso()
  const id = `ver-${propertyId}`
  return guardarVerificacionMock({
    id,
    tipo: 'propiedad',
    estado: 'pendiente',
    userId,
    propertyId,
    cantidadEnvios: 1,
    fechaCreacion: ahora,
    fechaEnvio: ahora,
    fechaResolucion: null,
    motivoRechazo: null,
    revisorId: null,
    documentos: documentosTitularidadMock(id, direccion, documentos, ahora),
  })
}

/**
 * US-03 en mock: la propiedad vuelve a revisión (reenvío de una rechazada o cambio de dirección de una
 * aprobada). Como la función SQL `actualizar_propiedad_con_revision`: se reabre la misma solicitud
 * (pendiente, un envío más, fecha nueva); después de un rechazo se conservan el motivo y la fecha para
 * el administrador, y si estaba aprobada se borra el motivo viejo. Los documentos nuevos reemplazan a
 * los anteriores; sin documentos se mantienen. Una propiedad sin solicitud (las del elenco, anteriores a
 * la verificación) estrena una.
 * @returns `false` si no se pudo guardar.
 */
export function reabrirVerificacionPropiedadMock(userId: string, propertyId: string, direccion: string, documentos: readonly File[]): boolean {
  const anterior = readVerificacionesMock().find((item) => item.tipo === 'propiedad' && item.propertyId === propertyId)
  if (!anterior) return crearVerificacionPropiedadMock(userId, propertyId, direccion, documentos)
  const ahora = ahoraIso()
  return guardarVerificacionMock({
    ...anterior,
    estado: 'pendiente',
    cantidadEnvios: anterior.cantidadEnvios + 1,
    fechaEnvio: ahora,
    motivoRechazo: anterior.estado === 'aprobada' ? null : anterior.motivoRechazo,
    documentos: documentos.length > 0 ? documentosTitularidadMock(`${anterior.id}-${anterior.cantidadEnvios + 1}`, direccion, documentos, ahora) : anterior.documentos,
  })
}
