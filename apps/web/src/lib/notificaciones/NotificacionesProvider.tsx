'use client'

/**
 * NotificacionesProvider.tsx — estado compartido de las notificaciones del panel
 * (US-22 Recibir notificación y US-23 Consultar notificación).
 *
 * Qué es: un provider dentro del layout del panel para que la campanita, el
 * contador de "Mis notificaciones" del UserMenu y la página
 * `/panel/notificaciones` vean lo mismo. Tiene las últimas 5 y el total sin leer.
 *
 * Cuándo vuelve a pedir la lista (no hay tiempo real; guía §5):
 * - al haber usuario en sesión;
 * - al cambiar de ruta;
 * - al volver a la pestaña (`visibilitychange`);
 * - cada 60 segundos, solo con la pestaña visible;
 * - después de marcar leídas, y cuando se cargan los mensajes de una
 *   conversación (el back marca su aviso en ese pedido; el refresco por cambio
 *   de ruta puede llegar antes).
 * Si falla un refresco en segundo plano, se conserva lo último y no se muestra
 * nada: la campanita no tiene estado de error. La página sí muestra el suyo.
 *
 * `abrir(aviso)`: marca leído sin frenar la navegación, cambia al rol del aviso
 * si no es el activo (la lista trae los de los dos roles; si no, `RequireRole`
 * manda a `/panel` o la pantalla muestra la otra vista) y navega. Con cambios
 * sin guardar, pregunta antes (US-21), igual que "Viendo como".
 *
 * Quién lo usa: `app/(app)/panel/layout.tsx` (lo monta y lee contador y
 * recientes), `components/PublicHeader.tsx` (lo monta para la campanita del
 * Header público con sesión, SCRUM-257), `components/notificaciones/*`,
 * `ChatReclamo` y `PanelConversacion`.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth/AuthProvider'
import { useConfirmarSalida } from '@/lib/navigation/AvisoCambiosProvider'
import { listarNotificaciones, marcarNotificacionLeida, marcarTodasLasNotificacionesLeidas } from '@/services/notificaciones.service'
import { enlaceDeNotificacion } from './enlace'
import { esAvisoDeLaCuenta, type Notificacion } from './tipos'

/** Cuántas trae la campanita (Ajustes §3: las últimas 5, sin scroll). */
export const RECIENTES_CAMPANITA = 5

/** Cada cuánto se vuelve a pedir la lista con la pestaña visible. */
const INTERVALO_MS = 60_000

/** Lo que comparte el provider. */
interface NotificacionesContextValue {
  /** Las últimas {@link RECIENTES_CAMPANITA}, la más reciente primero. */
  recientes: Notificacion[]
  /** Total sin leer del usuario (de los dos roles), no solo de las recientes. */
  noLeidas: number
  /** Vuelve a pedir la lista en segundo plano. */
  refrescar: () => void
  /** Marca leído (si hace falta), cambia de rol si el aviso es del otro y navega a su destino. */
  abrir: (aviso: Notificacion) => void
  /**
   * Cuántas veces se marcó todo como leído en esta sesión del panel: la página
   * lo usa para recargar su lista también cuando se marcó desde la campanita.
   */
  marcadasTodas: number
  /**
   * Marca todas como leídas y refresca. Devuelve cuántas cambiaron.
   * @throws {ServiceError} si falla (la página lo muestra).
   */
  marcarTodas: () => Promise<number>
}

const NotificacionesContext = createContext<NotificacionesContextValue | null>(null)

/** Provider de las notificaciones (ver el encabezado). Va dentro de `AvisoCambiosProvider`. */
export function NotificacionesProvider({ children }: { children: ReactNode }) {
  const { user, roles, activeRole, switchRole } = useAuth()
  const confirmarSalida = useConfirmarSalida()
  const pathname = usePathname()
  const router = useRouter()
  const userId = user?.id ?? null

  // ─── Estado local ───────────────────────────────────────────────────
  const [datos, setDatos] = useState<{ userId: string; recientes: Notificacion[]; noLeidas: number } | null>(null)
  /** Se incrementa para pedir un refresco (intervalo, pestaña visible, después de marcar). */
  const [pedido, setPedido] = useState(0)
  /** Número del último pedido: una respuesta vieja que llega tarde no pisa a una nueva. */
  const ultimo = useRef(0)
  const [marcadasTodas, setMarcadasTodas] = useState(0)

  const refrescar = useCallback(() => setPedido((actual) => actual + 1), [])

  // ─── Carga ──────────────────────────────────────────────────────────
  useEffect(() => {
    if (!userId) return
    const numero = ++ultimo.current
    listarNotificaciones({ limite: RECIENTES_CAMPANITA })
      .then((pagina) => {
        if (numero === ultimo.current) setDatos({ userId, recientes: pagina.items, noLeidas: pagina.noLeidas })
      })
      .catch(() => {
        // Segundo plano: se conserva lo último, sin mostrar errores en la campanita.
      })
  }, [userId, pathname, pedido])

  // ─── Pestaña visible e intervalo ────────────────────────────────────
  useEffect(() => {
    if (!userId) return
    const siVisible = () => {
      if (document.visibilityState === 'visible') refrescar()
    }
    const intervalo = window.setInterval(siVisible, INTERVALO_MS)
    document.addEventListener('visibilitychange', siVisible)
    return () => {
      window.clearInterval(intervalo)
      document.removeEventListener('visibilitychange', siVisible)
    }
  }, [userId, refrescar])

  // ─── Handlers ───────────────────────────────────────────────────────
  /**
   * Tocar un aviso: lo marca como leído y lleva a su pantalla (con cambio de
   * rol si es de otro rol). NOT-03: si hay cambios sin guardar, se marca recién
   * cuando la persona confirma que sale. Si elige "Seguir editando", el aviso
   * queda sin leer, como antes de tocarlo. Un aviso sin destino se marca al
   * momento.
   */
  const abrir = useCallback(
    (aviso: Notificacion) => {
      const marcarLeida = () => {
        if (aviso.leida) return
        // Al momento en la campanita; el pedido no frena la navegación.
        setDatos((actual) =>
          actual
            ? {
                ...actual,
                recientes: actual.recientes.map((item) => (item.id === aviso.id ? { ...item, leida: true } : item)),
                noLeidas: Math.max(0, actual.noLeidas - 1),
              }
            : actual,
        )
        void marcarNotificacionLeida(aviso.id)
          .catch(() => {
            // Si falla, el próximo refresco vuelve a mostrarla sin leer.
          })
          .finally(refrescar)
      }
      const destino = enlaceDeNotificacion(aviso)
      if (!destino) {
        marcarLeida()
        return
      }
      // US-23: los avisos de identidad son de la cuenta (Mi perfil se abre con cualquier rol): no cambian el rol.
      const cambiaRol = !esAvisoDeLaCuenta(aviso.tipo) && aviso.rolDestino !== activeRole && roles.includes(aviso.rolDestino)
      confirmarSalida(
        () => {
          marcarLeida()
          if (cambiaRol) switchRole(aviso.rolDestino)
          router.push(destino)
        },
        cambiaRol ? 'cambiar-rol' : 'navegar',
      )
    },
    [activeRole, roles, switchRole, confirmarSalida, router, refrescar],
  )

  const marcarTodas = useCallback(async () => {
    try {
      const cantidad = await marcarTodasLasNotificacionesLeidas()
      setMarcadasTodas((actual) => actual + 1)
      return cantidad
    } finally {
      refrescar()
    }
  }, [refrescar])

  // NOTA: los datos de otro usuario (después de cambiar de cuenta) no se muestran.
  const propios = datos && datos.userId === userId ? datos : null
  const value = useMemo<NotificacionesContextValue>(
    () => ({ recientes: propios?.recientes ?? [], noLeidas: propios?.noLeidas ?? 0, marcadasTodas, refrescar, abrir, marcarTodas }),
    [propios, marcadasTodas, refrescar, abrir, marcarTodas],
  )

  return <NotificacionesContext.Provider value={value}>{children}</NotificacionesContext.Provider>
}

/** Las notificaciones del panel. Solo dentro de {@link NotificacionesProvider}. */
export function useNotificaciones(): NotificacionesContextValue {
  const contexto = useContext(NotificacionesContext)
  if (!contexto) throw new Error('useNotificaciones va dentro de NotificacionesProvider (layout del panel).')
  return contexto
}

/**
 * Para las pantallas que cargan mensajes (el back marca su aviso en ese pedido):
 * devuelve `refrescar`, o una función vacía fuera del provider.
 */
export function useRefrescarNotificaciones(): () => void {
  return useContext(NotificacionesContext)?.refrescar ?? sinAccion
}

/**
 * MSJ-04 — Para un chat abierto (mensajes o reclamo): una "firma" del aviso
 * `mensaje_nuevo` sin leer de esa conversación, o `null` si no hay. Cambia
 * cuando llega un mensaje nuevo, y el chat se relee con un efecto sobre ella.
 *
 * NOTA: no agrega polling: reusa la consulta que la campanita ya hace cada
 * {@link INTERVALO_MS} con la pestaña visible (y en cada cambio de ruta). Así
 * el mensaje aparece en el chat como mucho un minuto después, al mismo tiempo
 * que la campanita avisaría. Al releer, el back marca leído el aviso, la firma
 * vuelve a `null` y el próximo mensaje crea un aviso nuevo (otra firma).
 * Solo mira las {@link RECIENTES_CAMPANITA} más recientes. Fuera del provider, `null`.
 */
export function useAvisoMensajeNuevo(conversacionId: string | null): string | null {
  const contexto = useContext(NotificacionesContext)
  if (!contexto || !conversacionId) return null
  const aviso = contexto.recientes.find((item) => item.tipo === 'mensaje_nuevo' && !item.leida && item.conversacionId === conversacionId)
  return aviso ? `${aviso.id}|${aviso.fecha}|${aviso.cantidad}` : null
}

/** Función vacía estable para {@link useRefrescarNotificaciones}. */
function sinAccion(): void {}
