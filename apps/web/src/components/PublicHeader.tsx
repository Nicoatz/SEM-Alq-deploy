'use client'

/**
 * PublicHeader.tsx — el Header de la zona pública con la sesión del usuario.
 *
 * Qué es: arma la sesión para el `Header` de `@rentar/ui` a partir de
 * `useAuth()`. Diseño: Claude Design, "Header público · con sesión iniciada".
 * - Sin sesión: el Header de siempre ("Iniciar sesión" y "Publicar propiedad").
 * - Con sesión: "Ir a mi panel" y el `UserMenu` (Mi panel, Publicar propiedad,
 *   Mi perfil y, al final, Cerrar sesión). El rol que muestra es el
 *   ACTIVO del `AuthProvider`, el mismo que el panel.
 * - Mientras el `AuthProvider` carga, si la cookie de sesión existe
 *   (`sesionProbable`), un placeholder con la forma de la variante con sesión:
 *   nunca se ve "Iniciar sesión" para después cambiarlo (ver
 *   `app/(public)/layout.tsx`).
 * - "Iniciar sesión" lleva `?next=` con la página actual (ruta + query), para
 *   volver ahí después del login (US-39). Ver `loginHrefDesde`.
 * Cubre: US-39 Iniciar y cerrar sesión (la sesión se ve y se cierra desde
 * cualquier página pública, y el login vuelve a la página en la que estaba).
 *
 * NOTA: "Cerrar sesión" acá se queda en la página pública (`logout({ quedarse:
 * true })`): el Header pasa a la variante sin sesión, sin recargar.
 *
 * NOTA: no muestra "Viendo como": el diseño del Header no lo tiene (el cambio
 * de rol vive en el panel).
 *
 * - Con sesión, también la campanita de notificaciones, la misma del panel
 *   (SCRUM-257: "visible a lo largo de todo el sistema"). Por eso el Header va
 *   dentro de su propio `NotificacionesProvider`: sin sesión no pide nada.
 *
 * De dónde saca los datos: `useAuth()` (`lib/auth/AuthProvider.tsx`) y
 * `useCampanita()` (las notificaciones).
 * Quién lo usa: `app/(public)/layout.tsx`.
 */
import { usePathname, useSearchParams } from 'next/navigation'
import { HomeOutlined, PlusOutlined, UserOutlined } from '@ant-design/icons'
import { Header, type HeaderSession, type UserMenuItem } from '@rentar/ui'
import { useCampanita } from '@/components/notificaciones/useCampanita'
import { useAuth } from '@/lib/auth/AuthProvider'
import { loginHrefDesde } from '@/lib/auth/redirect'
import { NotificacionesProvider } from '@/lib/notificaciones/NotificacionesProvider'

/** Rutas del panel a las que lleva el Header con sesión. */
const PANEL_PATH = '/panel'
const ALTA_PATH = '/panel/propiedades/nueva'

/** Ítems del UserMenu del Header (diseño, 02): "Cerrar sesión" lo agrega el componente al final. */
const MENU_ITEMS: UserMenuItem[] = [
  { key: 'panel', label: 'Mi panel', href: PANEL_PATH, icon: <HomeOutlined /> },
  { key: 'publicar', label: 'Publicar propiedad', href: ALTA_PATH, icon: <PlusOutlined /> },
  { key: 'perfil', label: 'Mi perfil', href: '/panel/perfil', icon: <UserOutlined /> },
]

interface PublicHeaderProps {
  /**
   * `true` si el navegador mandó una cookie de sesión (la lee el layout, del
   * lado del servidor). No la valida: solo dice qué mostrar mientras el
   * `AuthProvider` confirma la sesión.
   */
  sesionProbable: boolean
}

/** Header público con la variante de sesión según `useAuth()`. */
export function PublicHeader(props: PublicHeaderProps) {
  return (
    <NotificacionesProvider>
      <HeaderConSesion {...props} />
    </NotificacionesProvider>
  )
}

/** El Header con la sesión y la campanita (dentro del `NotificacionesProvider`). */
function HeaderConSesion({ sesionProbable }: PublicHeaderProps) {
  const { user, activeRole, isLoading, logout } = useAuth()
  const campanita = useCampanita('header-notificaciones')
  // NOTA: `useSearchParams` sin `Suspense` es válido acá: el layout público lee
  // cookies, así que estas páginas se renderizan en cada pedido (no se prerenderizan).
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const loginHref = loginHrefDesde(pathname, searchParams.toString())

  const session: HeaderSession | null =
    user && activeRole
      ? {
          name: `${user.nombre} ${user.apellido}`.trim(),
          role: activeRole,
          avatarUrl: user.avatarUrl,
          panelHref: PANEL_PATH,
          publishHref: ALTA_PATH,
          menuItems: MENU_ITEMS,
          onLogout: () => logout({ quedarse: true }),
          notifications: campanita.datos,
        }
      : null

  // Sin cookie de sesión no se espera nada: la variante sin sesión sale de entrada.
  return (
    <>
      <Header session={session} sessionPending={isLoading && sesionProbable} loginHref={loginHref} />
      {session && campanita.modal}
    </>
  )
}
