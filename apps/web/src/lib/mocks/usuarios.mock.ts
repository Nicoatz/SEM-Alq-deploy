/**
 * usuarios.mock.ts — las personas del elenco único de RentAR.
 *
 * Qué es: las cuentas que usan las pantallas del Sprint 1 en modo mock.
 * Fuente de verdad: `docs/MapaDePantallas.pdf`, sección "El elenco y las
 * propiedades". Desde el 08/12 está también la cuenta admin del mapa (Equipo
 * RentAR), para el panel de administración (US-29, USR-03).
 *
 * Quién lo usa: la rama mock de `services/auth.service.ts` y
 * `services/usuarios.service.ts`. Ninguna pantalla lo importa directo.
 *
 * TODO(db): son filas de `usuario` + `usuario_x_rol` en Supabase (US-19, US-39).
 */
import type { UsuarioSesion } from '@rentar/shared-types'

/**
 * Contraseña de todas las cuentas del elenco en modo mock. Cumple la regla
 * de US-19 (8+ caracteres, mayúscula, minúscula, alfanumérica), así las
 * pruebas de US-39 ("contraseña incorrecta → falla") se pueden hacer con
 * cualquier otra.
 *
 * NOTA: solo existe en modo mock. El back real guarda un hash, nunca la
 * contraseña (ver `docs/HANDOFF-BACKEND.md`).
 */
export const MOCK_PASSWORD = 'Rentar2026'

/**
 * Una cuenta mock: el tipo de vista más la contraseña para poder simular el
 * login. `password` nunca sale de la rama mock de los services.
 */
export type UsuarioMock = UsuarioSesion & { password: string }

/** Las seis cuentas del elenco, más la del administrador (ver `README.md`). */
export const usuarios: UsuarioMock[] = [
  {
    id: 'usr-nicolas',
    nombre: 'Nicolás',
    apellido: 'Arrieta',
    email: 'nicolas.arrieta@rentar.test',
    password: MOCK_PASSWORD,
    // Locador (y, como toda cuenta, locatario: regla del equipo del 27/09,
    // "locador abarca a locatario"; corregido en el Sprint 3 con el OK del
    // PO). Dueño de 7 propiedades, 4 alquiladas (ver propiedades.mock.ts).
    roles: ['locador', 'locatario'],
    status: 'activo',
    telefono: '+54 351 555-0101',
    dni: '30123456',
    fechaNacimiento: '1985-06-14',
  },
  {
    id: 'usr-sofia',
    nombre: 'Sofía',
    apellido: 'Ledesma',
    email: 'sofia.ledesma@rentar.test',
    password: MOCK_PASSWORD,
    // Única cuenta con dos roles: locataria de Obispo Trejo 1250 7° B
    // (contrato CT-2026-0148, de Nicolás) y locadora de Mariano Moreno 285.
    // Es la que ejercita el cambio de contexto del UserMenu.
    roles: ['locador', 'locatario'],
    status: 'activo',
    telefono: '+54 351 555-0102',
    dni: '35123456',
    fechaNacimiento: '1991-02-03',
  },
  {
    id: 'usr-julieta',
    nombre: 'Julieta',
    apellido: 'Peralta',
    email: 'julieta.peralta@rentar.test',
    password: MOCK_PASSWORD,
    // La que busca (flujo público): encuentra Rondeau 480 y la solicita.
    roles: ['locatario'],
    status: 'activo',
    telefono: '+54 351 555-0103',
    dni: '40123456',
    fechaNacimiento: '1998-11-21',
  },
  // NOTA: Matías y Diego no están en el mapa. Se sumaron en la tanda 2 del
  // Sprint 2, con el OK del PO, como postulantes de Rondeau 480 y Fructuoso
  // Rivera 785 (nombres del diseño "Flujo de solicitudes · 02"). No son
  // inquilinos de ninguna propiedad. Ver `README.md`, "Las solicitudes".
  {
    id: 'usr-matias',
    nombre: 'Matías',
    apellido: 'Quiroga',
    email: 'matias.quiroga@rentar.test',
    password: MOCK_PASSWORD,
    roles: ['locatario'],
    status: 'activo',
    telefono: '+54 351 555-0104',
    dni: '39123456',
    fechaNacimiento: '1996-04-08',
  },
  {
    id: 'usr-diego',
    nombre: 'Diego',
    apellido: 'Ferreyra',
    email: 'diego.ferreyra@rentar.test',
    password: MOCK_PASSWORD,
    roles: ['locatario'],
    status: 'activo',
    // NOTA: sin teléfono a propósito (Sprint 3): es el caso "Sin cargar" de
    // US-20. Su solicitud ya enviada conserva el teléfono que mandó.
    dni: '37123456',
    fechaNacimiento: '1993-09-30',
  },
  // NOTA (Sprint 3, tanda 4, OK del PO): Camila ya estaba en el mapa como
  // inquilina de Mariano Moreno 285 (de Sofía), pero sin cuenta. Se le da una
  // para probar Mis alquileres (US-27): tiene un vigente (CT-2026-0133) y un
  // finalizado (CT-2023-0041). Solo existe en modo mock.
  {
    id: 'usr-camila',
    nombre: 'Camila',
    apellido: 'Ríos',
    email: 'camila.rios@rentar.test',
    password: MOCK_PASSWORD,
    roles: ['locatario'],
    status: 'activo',
    telefono: '+54 351 555-0106',
    dni: '36123456',
    fechaNacimiento: '1995-05-14',
  },
  // US-29 (USR-03, 08/12): el administrador del mapa ("Equipo RentAR"). Solo tiene ese rol,
  // como la cuenta admin de la base real: no es locatario (USR-07) y entra directo a
  // "Uso de la plataforma". Solo existe en modo mock.
  {
    id: 'usr-admin',
    nombre: 'Equipo',
    apellido: 'RentAR',
    email: 'admin@rentar.test',
    password: MOCK_PASSWORD,
    roles: ['admin'],
    status: 'activo',
    telefono: '+54 351 555-0100',
    dni: '20123456',
    fechaNacimiento: '1980-01-01',
  },
]
