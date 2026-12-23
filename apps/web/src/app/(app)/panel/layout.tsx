'use client'

/**
 * (app)/panel/layout.tsx — AppShell de todas las rutas `/panel/*`.
 *
 * Qué es: una sola raíz autenticada para locador y locatario; el rol activo
 * de `useAuth()` decide el menú (`lib/navigation/navConfig.tsx`), no la ruta.
 * También arma los ítems del UserMenu (Claude Design, "Mi perfil y legajo" ·
 * 02): "Mi perfil" (sin "y legajo" desde el 06/11) y "Mis notificaciones". El último ítem, "Cerrar
 * sesión", lo agrega el propio UserMenu (US-39: desvincula la sesión y vuelve
 * a la landing).
 *
 * Administrador (US-29, USR-03): su menú (`navItemsAdmin`), el encabezado oscuro
 * del AppShell (`variant="admin"`, diseño "Panel de administración") y sin
 * "Publicar propiedad": el admin consulta, no publica. Si tipea la dirección de
 * una pantalla de locador o de locatario, va a "Uso de la plataforma"
 * (`esRutaDelAdmin`): no ve pantallas que el back le respondería con 403.
 *
 * Cuentas con dos roles (Sofía): la sección "Viendo como" del UserMenu y, en
 * móvil, el chip del rol activo en la barra (Claude Design, "Cambio de rol" ·
 * 04). Reemplazan al viejo ítem "Cambiar a mi panel de…" de la tanda 2. En
 * escritorio sigue además el selector del header (`RoleContextSwitcher`).
 *
 * "Publicar propiedad" (Claude Design, Paneles · 05b): acción del encabezado
 * para cualquier usuario con sesión, locatario o locador, porque cualquiera
 * puede publicar (regla del equipo, 27/09/2026: al publicar la primera se
 * vuelve locador). En móvil pasa al menú hamburguesa y a la hoja del UserMenu
 * (lo resuelve `AppShell#headerAction`). No se muestra en el alta misma.
 *
 * Barra móvil: el título sale del ítem activo del menú; el alta
 * (`/panel/propiedades/nueva`) tiene su propia barra, "‹ Publicar propiedad ·
 * Salir" (Alta de propiedad · 09).
 *
 * Notificaciones (US-22 y US-23): `NotificacionesProvider` envuelve el shell. La
 * campanita recibe las últimas 5 con el total sin leer, "Ver todas", "Marcar todo
 * como leído" y, en móvil, es un link a la página; tocar un aviso hace lo mismo
 * que en la página (`abrir`). "Mis notificaciones" del UserMenu lleva el total
 * sin leer.
 *
 * De dónde saca los datos: `useAuth()` (`lib/auth/AuthProvider.tsx`), para
 * "Viendo como", `services/panel.service.ts#getResumenRoles`, y para las
 * notificaciones, `useNotificaciones()`.
 *
 * `'use client'` porque necesita hooks (`useAuth`, `usePathname`). La
 * pregunta "¿hay sesión?" ya la respondió `proxy.ts` antes de llegar acá.
 *
 * Quién lo usa: Next.js, para todas las páginas de `(app)/panel/*`.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { BellOutlined, LeftOutlined, UserOutlined } from '@ant-design/icons'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import type { ResumenContextoRol, UserRole } from '@rentar/shared-types'
import { Button } from 'antd'
import { AppShell, EmptyState, RoleContextSwitcher, type AppShellHeaderAction, type UserMenuItem, type UserMenuRoleOption } from '@rentar/ui'
import { useAuth } from '@/lib/auth/AuthProvider'
import { readSessionFromDocument } from '@/lib/auth/session-cookie'
import { AvisoCambiosProvider, useConfirmarSalida } from '@/lib/navigation/AvisoCambiosProvider'
import { esRutaDelAdmin, INICIO_ADMIN, ITEM_MIS_ALQUILERES, navItemsAdmin, navItemsByRole, RUTAS_DEL_ITEM, type PanelRole } from '@/lib/navigation/navConfig'
import { useCantidadAlquileres } from '@/lib/navigation/useCantidadAlquileres'
import { usePendientesVerificacion } from '@/lib/admin/usePendientesVerificacion'
import { NotificacionesProvider, useNotificaciones } from '@/lib/notificaciones/NotificacionesProvider'
import { useCampanita } from '@/components/notificaciones/useCampanita'
import { getResumenRoles } from '@/services/panel.service'
import styles from './PanelLayout.module.css'

const ROLE_LABEL: Record<PanelRole, string> = {
  locador: 'Locador',
  locatario: 'Locatario',
}

/** Reduce un `UserRole` a los dos roles que tienen panel propio. */
function isPanelRole(role: UserRole): role is PanelRole {
  return role === 'locador' || role === 'locatario'
}

/** Ruta del alta: en móvil tiene su propia barra (Alta de propiedad · 09). */
const ALTA_PATH = '/panel/propiedades/nueva'

/** "Publicar propiedad" del encabezado (Paneles · 05b), para cualquier rol. */
const PUBLICAR_ACTION: AppShellHeaderAction = { label: 'Publicar propiedad', href: ALTA_PATH, 'data-testid': 'app-shell-publicar' }

/** Títulos de la barra móvil para las rutas que no están en el menú lateral. */
const MOBILE_TITLE_BY_PATH: Record<string, string> = {
  '/panel/perfil': 'Mi perfil',
  '/panel/notificaciones': 'Mis notificaciones',
  '/panel/reclamos/nuevo': 'Registrar reclamo',
}

/**
 * Barra móvil del alta: "‹ Publicar propiedad · Salir". "Salir" vuelve a Mis
 * propiedades (locador) o al panel (locatario, que todavía no la tiene).
 */
function AltaMobileBar({ onBack, exitHref }: { onBack: () => void; exitHref: string }) {
  return (
    <div className={styles.altaBar}>
      <button type="button" className={styles.altaBack} onClick={onBack} aria-label="Volver" data-testid="alta-mobile-volver">
        <LeftOutlined />
      </button>
      <span className={styles.altaTitle}>Publicar propiedad</span>
      <Link href={exitHref} className={styles.altaExit} data-testid="alta-mobile-salir">
        Salir
      </Link>
    </div>
  )
}

/**
 * Layout del panel: el aviso de cambios sin guardar (US-21) envuelve todo,
 * así el AppShell puede preguntar antes de cerrar sesión (y las notificaciones,
 * antes de navegar).
 */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return (
    <AvisoCambiosProvider>
      <NotificacionesProvider>
        <PanelShell>{children}</PanelShell>
      </NotificacionesProvider>
    </AvisoCambiosProvider>
  )
}

/** AppShell del panel: menú por rol, UserMenu y cambio de contexto. */
function PanelShell({ children }: { children: ReactNode }) {
  const { user, roles, activeRole, isLoading, logout, switchRole } = useAuth()
  // US-21: con cambios sin guardar, "Cerrar sesión" y "Viendo como" preguntan antes.
  const confirmarSalida = useConfirmarSalida()
  const pathname = usePathname()
  const router = useRouter()
  const [resumenRoles, setResumenRoles] = useState<ResumenContextoRol[]>([])
  const { noLeidas } = useNotificaciones()
  // La campanita (avisos, contador y "Marcar todo como leído"), la misma del Header público.
  const campanita = useCampanita('app-shell-notificaciones')

  // ─── Sesión inválida ────────────────────────────────────────────────
  // Hay cookie (el proxy dejó pasar) pero AuthProvider no pudo resolver el
  // usuario: la sesión no sirve, se vuelve al login.
  // NOTA: si NO hay cookie es porque la persona tocó "Cerrar sesión": ahí no
  // se redirige al login, porque el logout ya está llevando a la landing
  // (US-39) y las dos navegaciones competirían.
  useEffect(() => {
    if (!isLoading && !user && readSessionFromDocument()) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`)
    }
  }, [isLoading, user, router, pathname])

  // ─── Rutas del administrador ────────────────────────────────────────
  // El admin no entra a pantallas de locador ni de locatario (ver el encabezado).
  // Mientras se redirige no se muestra nada, para no pedirle datos que no son suyos.
  const adminFueraDeLugar = !isLoading && activeRole === 'admin' && !esRutaDelAdmin(pathname)
  useEffect(() => {
    if (adminFueraDeLugar) router.replace(INICIO_ADMIN)
  }, [adminFueraDeLugar, router])

  // ─── Menú y UserMenu ────────────────────────────────────────────────
  const panelRoles = useMemo(() => roles.filter(isPanelRole), [roles])
  // US-27: "Mi alquiler" o "Mis alquileres" según cuántos contratos tenga (ver el hook).
  const cantidadAlquileres = useCantidadAlquileres(user?.id ?? null, activeRole === 'locatario')
  // US-46: pendientes de verificación en el ítem "Verificaciones" del administrador.
  const pendientesVerificacion = usePendientesVerificacion(activeRole === 'admin', pathname)
  const navItems = useMemo(() => {
    if (activeRole === 'admin') {
      // NOTA: `AppShellNavItem` no tiene contador (cambiarlo es de `@rentar/ui`, con el PO): va en el texto.
      if (!pendientesVerificacion) return navItemsAdmin
      return navItemsAdmin.map((item) => (item.key === 'admin-verificaciones' ? { ...item, label: `${item.label} (${pendientesVerificacion})` } : item))
    }
    const items = activeRole && isPanelRole(activeRole) ? navItemsByRole[activeRole] : []
    if (cantidadAlquileres === null || cantidadAlquileres < 2) return items
    return items.map((item) => (item.key === 'alquiler' ? { ...item, ...ITEM_MIS_ALQUILERES } : item))
  }, [activeRole, cantidadAlquileres, pendientesVerificacion])

  const activeKey = useMemo(() => {
    const coincide = (ruta: string) => pathname === ruta || pathname.startsWith(`${ruta}/`)
    const matches = navItems.filter((item) => [item.href, ...(RUTAS_DEL_ITEM[item.key] ?? [])].some(coincide))
    // Gana el match más específico (href más largo): así "/panel" no le
    // gana a "/panel/propiedades" cuando la ruta activa es esta última.
    const mostSpecific = [...matches].sort((a, b) => b.href.length - a.href.length)[0]
    return mostSpecific?.key ?? navItems[0]?.key ?? ''
  }, [navItems, pathname])

  const userMenuItems = useMemo<UserMenuItem[]>(() => {
    if (!user || !activeRole) return []
    return [
      { key: 'perfil', label: 'Mi perfil', href: '/panel/perfil', icon: <UserOutlined /> },
      // US-23: el total sin leer de la API (`no_leidas`), no el de las 5 recientes. Sin contador en 0.
      { key: 'notificaciones', label: 'Mis notificaciones', href: '/panel/notificaciones', icon: <BellOutlined />, badgeCount: noLeidas || undefined },
    ]
  }, [user, activeRole, noLeidas])

  // ─── "Viendo como" (solo cuentas con dos roles) ─────────────────────
  const hasTwoRoles = panelRoles.length > 1
  useEffect(() => {
    if (!hasTwoRoles) return
    let cancelled = false
    getResumenRoles(panelRoles)
      .then((resumen) => {
        if (!cancelled) setResumenRoles(resumen)
      })
      .catch(() => {
        // Sin el resumen, las filas se muestran igual, sin segunda línea ni contador.
        if (!cancelled) setResumenRoles([])
      })
    return () => {
      cancelled = true
    }
  }, [hasTwoRoles, panelRoles, activeRole])

  const roleOptions = useMemo<UserMenuRoleOption[]>(
    () =>
      hasTwoRoles
        ? panelRoles.map((role) => {
            const resumen = resumenRoles.find((item) => item.role === role)
            // Genérico, sin género: no hay un dato para elegir "locadora"/"locador".
            return { role, label: ROLE_LABEL[role], description: resumen?.description, badgeCount: resumen?.pendingCount }
          })
        : [],
    [hasTwoRoles, panelRoles, resumenRoles],
  )

  /**
   * Cambia el rol activo y vuelve al inicio del panel de ese rol. Con cambios
   * sin guardar, pregunta antes (US-21); con "Seguir editando" no cambia nada.
   */
  function handleRoleChange(role: UserRole): void {
    if (!isPanelRole(role)) return
    confirmarSalida(() => {
      switchRole(role)
      router.push('/panel')
    }, 'cambiar-rol')
  }

  // ─── Barra móvil ────────────────────────────────────────────────────
  const mobileTitle = MOBILE_TITLE_BY_PATH[pathname] ?? navItems.find((item) => item.key === activeKey)?.label

  // ─── Render ─────────────────────────────────────────────────────────
  // Hueco breve mientras se lee la cookie y se resuelve el usuario (o
  // mientras corre el redirect a /login): no hay nada consistente que mostrar.
  if (isLoading || !user) {
    return null
  }
  if (adminFueraDeLugar) return null
  // USR-20: una cuenta sin ningún rol que el front conozca (sin filas en
  // `usuario_x_rol`, o un rol nuevo). Antes quedaba la pantalla en blanco.
  // NOTA: los roles nunca se deducen (CLAUDE.md): se avisa y se ofrece salir.
  if (!activeRole) {
    return (
      <main className={styles.sinRol}>
        <EmptyState
          title="Tu cuenta no tiene un rol habilitado"
          description="No pudimos saber con qué rol entrar a tu panel. Escribinos para que lo revisemos; mientras tanto, podés cerrar sesión."
          action={
            <Button type="primary" onClick={() => logout()} data-testid="panel-sin-rol-cerrar-sesion">
              Cerrar sesión
            </Button>
          }
          data-testid="panel-sin-rol"
        />
      </main>
    )
  }

  return (
    <AppShell
      navItems={navItems}
      activeKey={activeKey}
      user={{
        name: `${user.nombre} ${user.apellido}`,
        role: activeRole,
        avatarUrl: user.avatarUrl,
        subtitle: isPanelRole(activeRole) ? ROLE_LABEL[activeRole] : activeRole === 'admin' ? 'Administrador' : undefined,
      }}
      userMenuItems={userMenuItems}
      notifications={campanita.datos.items}
      onNotificationSelect={campanita.datos.onSelect}
      unreadCount={campanita.datos.unreadCount}
      notificationsHref={campanita.datos.href}
      onMarkAllRead={campanita.datos.onMarkAllRead}
      onLogout={() => confirmarSalida(logout, 'cerrar-sesion')}
      mobileTitle={mobileTitle}
      activeRoleLabel={hasTwoRoles && isPanelRole(activeRole) ? ROLE_LABEL[activeRole] : undefined}
      roleOptions={roleOptions}
      onRoleChange={handleRoleChange}
      mobileHeader={pathname === ALTA_PATH ? <AltaMobileBar onBack={() => router.back()} exitHref={activeRole === 'locador' ? '/panel/propiedades' : '/panel'} /> : undefined}
      headerAction={pathname === ALTA_PATH || activeRole === 'admin' ? undefined : PUBLICAR_ACTION}
      variant={activeRole === 'admin' ? 'admin' : 'default'}
      contextSwitcher={
        hasTwoRoles ? (
          <RoleContextSwitcher
            roles={panelRoles.map((role) => ({ role, label: ROLE_LABEL[role] }))}
            activeRole={activeRole}
            onChange={handleRoleChange}
            data-testid="role-context-switcher"
          />
        ) : undefined
      }
      data-testid="app-shell-panel"
    >
      {children}
      {campanita.modal}
    </AppShell>
  )
}
