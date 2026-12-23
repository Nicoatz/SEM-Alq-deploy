/**
 * verificaciones.mock.ts — las solicitudes de verificación del elenco (modo mock).
 *
 * Qué es: una fila por solicitud, como la tabla `verificacion` del back: la de identidad de cada
 * usuario que envió las fotos del DNI (US-45) y la de una propiedad (US-01, se aprueba con US-48).
 * El estado de la identidad de una cuenta sale de acá: sin fila = "Sin acreditar".
 * Cubre: US-45, US-46 y US-47.
 *
 * El elenco (OK pendiente del PO, 22/12):
 * - Nicolás, Sofía y Julieta: identidad acreditada, como las cuentas del seed real (todas
 *   `aprobada`). Así siguen andando la publicación y la solicitud de Rondeau 480 (Julieta).
 * - Matías: en revisión después de un rechazo (dos envíos): el caso "reenviada" de US-46.
 * - Diego: en revisión, primer envío.
 * - Camila: rechazada, con el motivo a la vista en su perfil (US-47).
 * - Una cuenta nueva del registro: sin acreditar (no tiene fila).
 * - Av. Colón 2450 (Nicolás): una de propiedad pendiente, para que la lista muestre los dos tipos.
 *
 * NOTA: las "fotos" del DNI son dibujos SVG generados acá (`dniDePrueba`), con el texto "Documento
 * de prueba": nunca un DNI real. En modo real son archivos privados de Storage con enlaces de 5 minutos.
 * Quién lo usa: la rama mock de `services/verificaciones.service.ts` (y, por el estado de la
 * identidad, la de `perfil.service.ts` y `solicitudes.service.ts`).
 * TODO(db): son filas de `verificacion` y `documento_verificacion` (migraciones `20261211*_us45_*`).
 */
import type { DocumentoVerificacion, EstadoVerificacion, TipoVerificacion } from '@rentar/shared-types'

/** Un documento presentado, sin el enlace temporal (lo arma el service al pedir el detalle). */
export type DocumentoMock = Omit<DocumentoVerificacion, 'urlVenceEn'>

/** Una solicitud de verificación del elenco o creada en este navegador. */
export interface VerificacionMock {
  id: string
  tipo: TipoVerificacion
  estado: EstadoVerificacion
  /** `UsuarioSesion.id` de quien la pidió (en las de propiedad, el locador). */
  userId: string
  /** Solo en las de propiedad. */
  propertyId: string | null
  cantidadEnvios: number
  fechaCreacion: string
  /** Último envío (ISO). */
  fechaEnvio: string
  /** Última resolución (ISO). Como en la base, se conserva al reabrirla (es la del rechazo anterior). */
  fechaResolucion: string | null
  /** Último motivo de rechazo. Como en la base, se conserva al reabrirla. */
  motivoRechazo: string | null
  /** `UsuarioSesion.id` del administrador que la resolvió por última vez. */
  revisorId: string | null
  documentos: DocumentoMock[]
  /**
   * `true` si, después de aprobada, el usuario cambió su nombre, apellido, DNI o fecha de nacimiento
   * (US-21): la identidad vuelve a "Sin acreditar" y la solicitud queda como historial (`aprobada`),
   * igual que el trigger `trg_identidad_al_modificar_datos` de la base.
   */
  invalidada?: boolean
}

/**
 * Dibujo de un DNI de prueba como data URL (SVG). No es una foto real: sirve para ver el detalle
 * del administrador sin datos sensibles.
 */
export function dniDePrueba(lado: 'frente' | 'dorso' | 'titularidad', nombre: string): string {
  const titulo = lado === 'titularidad' ? 'Escritura · documento de prueba' : `DNI · ${lado} · documento de prueba`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="400" viewBox="0 0 640 400">
<rect width="640" height="400" rx="24" fill="#e8eef6"/>
<rect x="24" y="24" width="592" height="352" rx="16" fill="#ffffff" stroke="#9fb3c8" stroke-width="2"/>
<rect x="56" y="96" width="150" height="190" rx="10" fill="#cfd9e5"/>
<text x="56" y="70" font-family="sans-serif" font-size="22" font-weight="700" fill="#24364b">${titulo}</text>
<text x="236" y="140" font-family="sans-serif" font-size="26" fill="#24364b">${nombre}</text>
<text x="236" y="190" font-family="sans-serif" font-size="18" fill="#5b6b7d">Solo para el modo de prueba</text>
</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Frente y dorso del DNI de una cuenta, subidos en `fecha`. */
function fotosDni(prefijo: string, nombre: string, fecha: string): DocumentoMock[] {
  return [
    { id: `${prefijo}-frente`, tipo: 'dni_frente', nombreOriginal: 'dni-frente.jpg', formato: 'jpg', tamanoBytes: 812_400, subidoEn: fecha, url: dniDePrueba('frente', nombre) },
    { id: `${prefijo}-dorso`, tipo: 'dni_dorso', nombreOriginal: 'dni-dorso.jpg', formato: 'jpg', tamanoBytes: 766_100, subidoEn: fecha, url: dniDePrueba('dorso', nombre) },
  ]
}

/** Las solicitudes del elenco. "Hoy" es el 23/09/2026 (`lib/utils/fechas.ts`). */
export const verificaciones: VerificacionMock[] = [
  {
    id: 'ver-nicolas',
    tipo: 'identidad',
    estado: 'aprobada',
    userId: 'usr-nicolas',
    propertyId: null,
    cantidadEnvios: 1,
    fechaCreacion: '2026-08-02T10:12:00',
    fechaEnvio: '2026-08-02T10:12:00',
    fechaResolucion: '2026-08-03T09:40:00',
    motivoRechazo: null,
    revisorId: 'usr-admin',
    documentos: fotosDni('ver-nicolas', 'Nicolás Arrieta', '2026-08-02T10:12:00'),
  },
  {
    id: 'ver-sofia',
    tipo: 'identidad',
    estado: 'aprobada',
    userId: 'usr-sofia',
    propertyId: null,
    cantidadEnvios: 1,
    fechaCreacion: '2026-08-05T18:30:00',
    fechaEnvio: '2026-08-05T18:30:00',
    fechaResolucion: '2026-08-06T11:05:00',
    motivoRechazo: null,
    revisorId: 'usr-admin',
    documentos: fotosDni('ver-sofia', 'Sofía Ledesma', '2026-08-05T18:30:00'),
  },
  {
    id: 'ver-julieta',
    tipo: 'identidad',
    estado: 'aprobada',
    userId: 'usr-julieta',
    propertyId: null,
    cantidadEnvios: 1,
    fechaCreacion: '2026-09-01T15:20:00',
    fechaEnvio: '2026-09-01T15:20:00',
    fechaResolucion: '2026-09-02T10:00:00',
    motivoRechazo: null,
    revisorId: 'usr-admin',
    documentos: fotosDni('ver-julieta', 'Julieta Peralta', '2026-09-01T15:20:00'),
  },
  {
    // Reenviada: el rechazo anterior se conserva (motivo y fecha), como en la base.
    id: 'ver-matias',
    tipo: 'identidad',
    estado: 'pendiente',
    userId: 'usr-matias',
    propertyId: null,
    cantidadEnvios: 2,
    fechaCreacion: '2026-09-15T09:10:00',
    fechaEnvio: '2026-09-21T19:45:00',
    fechaResolucion: '2026-09-16T12:30:00',
    motivoRechazo: 'La foto del dorso está cortada: no se ve el código de barras. Volvé a sacarla con el DNI completo.',
    revisorId: 'usr-admin',
    documentos: fotosDni('ver-matias', 'Matías Quiroga', '2026-09-21T19:45:00'),
  },
  {
    id: 'ver-diego',
    tipo: 'identidad',
    estado: 'pendiente',
    userId: 'usr-diego',
    propertyId: null,
    cantidadEnvios: 1,
    fechaCreacion: '2026-09-20T08:05:00',
    fechaEnvio: '2026-09-20T08:05:00',
    fechaResolucion: null,
    motivoRechazo: null,
    revisorId: null,
    documentos: fotosDni('ver-diego', 'Diego Ferreyra', '2026-09-20T08:05:00'),
  },
  {
    id: 'ver-camila',
    tipo: 'identidad',
    estado: 'rechazada',
    userId: 'usr-camila',
    propertyId: null,
    cantidadEnvios: 1,
    fechaCreacion: '2026-09-10T17:00:00',
    fechaEnvio: '2026-09-10T17:00:00',
    fechaResolucion: '2026-09-11T10:20:00',
    motivoRechazo: 'La foto del frente está borrosa y no se puede leer el número de documento.',
    revisorId: 'usr-admin',
    documentos: fotosDni('ver-camila', 'Camila Ríos', '2026-09-10T17:00:00'),
  },
  {
    // US-01 y US-48: el alta de Jacinto Ríos 1120 (Nicolás), en revisión. Al aprobarla se publica sola.
    id: 'ver-prop-jacinto-rios-1120',
    tipo: 'propiedad',
    estado: 'pendiente',
    userId: 'usr-nicolas',
    propertyId: 'prop-jacinto-rios-1120',
    cantidadEnvios: 1,
    fechaCreacion: '2026-09-21T10:30:00',
    fechaEnvio: '2026-09-21T10:30:00',
    fechaResolucion: null,
    motivoRechazo: null,
    revisorId: null,
    documentos: [
      { id: 'ver-prop-jacinto-rios-1120-titularidad', tipo: 'titularidad', nombreOriginal: 'escritura.png', formato: 'png', tamanoBytes: 1_240_000, subidoEn: '2026-09-21T10:30:00', url: dniDePrueba('titularidad', 'Jacinto Ríos 1120') },
    ],
  },
]
