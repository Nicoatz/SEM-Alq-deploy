/**
 * navConfig.tsx — menú lateral de `/panel/*` según el rol activo.
 *
 * Qué es: los ítems canónicos del locador que fija `docs/MapaDePantallas.pdf`
 * ("Menú canónico"), sin "Suscripción" mientras no exista (TRANS-12). Mi perfil y Notificaciones
 * NO van acá: viven en el UserMenu del header (ver `(app)/panel/layout.tsx`).
 *
 * NOTA: el panel completo del locatario no es del Sprint 1. Una cuenta
 * locataria (o Sofía, al cambiar de contexto) ve "Mi panel", con la versión
 * mínima (buscar o publicar, `PanelLocatario`), y desde la tanda 2 del
 * Sprint 2 "Mis solicitudes" (US-36, está en el menú canónico del mapa) y
 * desde la tanda 3 del Sprint 3 "Mi alquiler" (US-07: el locatario firma
 * ahí; US-27 completa la ficha en la tanda 4). El resto de su menú llega con
 * su sprint. No tiene "Propiedades": Mis
 * propiedades es solo para locadores (se gana al publicar la primera).
 * El locador no tiene "Mis solicitudes": una cuenta con los dos roles las ve
 * al cambiar al contexto locatario (decisión del PO).
 *
 * El administrador (US-29, desde el 08/12) tiene su propio menú: "Uso de la
 * plataforma" y, desde el 22/12, "Verificaciones" (US-46 y US-47: las
 * solicitudes de identidad y de propiedades). El diseño ("Panel de
 * administración") suma "Usuarios" (US-44), que no tiene back todavía: no va.
 *
 * Quién lo usa: `(app)/panel/layout.tsx`, para armar los ítems del `AppShell`.
 */
import {
  BarChartOutlined,
  DollarOutlined,
  ExclamationCircleOutlined,
  FileTextOutlined,
  HomeOutlined,
  KeyOutlined,
  MessageOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
} from '@ant-design/icons'
import type { AppShellNavItem } from '@rentar/ui'

const navItemsLocador: AppShellNavItem[] = [
  { key: 'panel', label: 'Mi panel', href: '/panel', icon: <HomeOutlined /> },
  { key: 'propiedades', label: 'Propiedades', href: '/panel/propiedades', icon: <ShopOutlined /> },
  { key: 'solicitudes', label: 'Solicitudes', href: '/panel/solicitudes', icon: <FileTextOutlined /> },
  { key: 'cobros', label: 'Cobros', href: '/panel/cobros', icon: <DollarOutlined /> },
  { key: 'reclamos', label: 'Reclamos', href: '/panel/reclamos', icon: <ExclamationCircleOutlined /> },
  { key: 'mensajes', label: 'Mensajes', href: '/panel/mensajes', icon: <MessageOutlined /> },
  { key: 'reportes', label: 'Reportes', href: '/panel/reportes', icon: <BarChartOutlined /> },
  // NOTA (TRANS-12): "Suscripción" (US-30 a US-33) sale del menú hasta que exista la pantalla;
  // `/panel/suscripcion` queda con "Próximamente".
]

const navItemsLocatario: AppShellNavItem[] = [
  { key: 'panel', label: 'Mi panel', href: '/panel', icon: <HomeOutlined /> },
  { key: 'alquiler', label: 'Mi alquiler', href: '/panel/alquiler', icon: <KeyOutlined /> },
  { key: 'pagos', label: 'Mis pagos', href: '/panel/pagos', icon: <DollarOutlined /> },
  { key: 'mis-solicitudes', label: 'Mis solicitudes', href: '/panel/mis-solicitudes', icon: <FileTextOutlined /> },
  // US-14 y US-15 (Sprint 5, decisión del PO del 24/11): la misma ruta que el locador; la vista sale del rol activo.
  { key: 'reclamos', label: 'Mis reclamos', href: '/panel/reclamos', icon: <ExclamationCircleOutlined /> },
  // US-24 (Tanda C).
  { key: 'mensajes', label: 'Mensajes', href: '/panel/mensajes', icon: <MessageOutlined /> },
]

/** Menú del administrador (US-29, US-46). Su inicio es el reporte: no tiene "Mi panel". */
export const navItemsAdmin: AppShellNavItem[] = [
  { key: 'admin-reportes', label: 'Uso de la plataforma', href: '/panel/admin/reportes', icon: <BarChartOutlined /> },
  // US-46: el layout le suma la cantidad de pendientes al texto (`usePendientesVerificacion`).
  { key: 'admin-verificaciones', label: 'Verificaciones', href: '/panel/admin/verificaciones', icon: <SafetyCertificateOutlined /> },
]

/** Ruta del inicio del administrador: `/panel` lo manda acá (`PanelInicio`). */
export const INICIO_ADMIN = '/panel/admin/reportes'

/**
 * Las únicas rutas del panel que puede abrir el administrador: las suyas
 * (`/panel/admin/*`), "Mi perfil" y "Mis notificaciones" (del UserMenu). Si tipea
 * otra (una pantalla de locador o de locatario), el layout lo manda a {@link INICIO_ADMIN}.
 */
const RUTAS_DEL_ADMIN = ['/panel/admin', '/panel/perfil', '/panel/notificaciones'] as const

/** `true` si el administrador puede estar en `pathname` (ver {@link RUTAS_DEL_ADMIN}). */
export function esRutaDelAdmin(pathname: string): boolean {
  return RUTAS_DEL_ADMIN.some((ruta) => pathname === ruta || pathname.startsWith(`${ruta}/`))
}

/**
 * US-27: con dos o más contratos, el ítem "Mi alquiler" pasa a "Mis
 * alquileres" y apunta al listado. Lo aplica el layout del panel cuando
 * sabe cuántos son (`useCantidadAlquileres`).
 */
export const ITEM_MIS_ALQUILERES = { label: 'Mis alquileres', href: '/panel/alquileres' } as const

/**
 * Rutas que marcan como activo un ítem además de su `href` (el ítem de
 * alquileres queda activo en la ficha y en el listado).
 */
export const RUTAS_DEL_ITEM: Record<string, readonly string[]> = {
  // Sin ítem propio desde el Sprint 4 (US-43): los contratos se abren desde la propiedad.
  propiedades: ['/panel/contratos'],
  alquiler: ['/panel/alquiler', '/panel/alquileres'],
}

/** Roles que tienen panel propio con menú lateral (el garante nunca tiene cuenta). */
export type PanelRole = 'locador' | 'locatario'

/** Ítems del menú lateral por rol. */
export const navItemsByRole: Record<PanelRole, AppShellNavItem[]> = {
  locador: navItemsLocador,
  locatario: navItemsLocatario,
}
