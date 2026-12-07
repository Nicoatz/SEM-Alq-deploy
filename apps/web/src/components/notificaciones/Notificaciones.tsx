'use client'

/**
 * Notificaciones.tsx — `/panel/notificaciones`, los avisos del usuario en sesión.
 *
 * Cubre US-23 Consultar notificación (y muestra lo que genera US-22 Recibir
 * notificación). Claude Design, "US-22-23-Notificaciones" · 02 y 03, con los
 * ajustes que pide el backend (`Ajustes-notificaciones-front.md`):
 * - Subtítulo "4 sin leer · 28 en total" (`no_leidas` y `total`).
 * - Dos filas de filtros que se combinan (ajustes del filtro por tipo, 02/12):
 *   arriba "Todas" y "No leídas", con contador; abajo "Todos los tipos" y las
 *   cinco categorías del diseño, sin contador (la API no da cantidades por
 *   categoría). La categoría no se guarda: al volver, "Todos los tipos".
 * - El subtítulo y el contador de "Todas" son del usuario: no cambian con la categoría.
 * - Vacío por categoría: "No tenés notificaciones de cobros" con "Ver todas"
 *   ("Estás al día" sería falso: puede haber avisos de otros tipos).
 * - Un solo "Marcar todo como leído", arriba a la derecha; deshabilitado sin no
 *   leídas y con confirmación si hay más de 20 (regla del diseño, solo front).
 *   Marca TODAS, aunque haya una categoría elegida: la API no marca por
 *   categoría, y la confirmación lo aclara.
 * - Agrupado por día ("Hoy", "Ayer", "Esta semana", "Anteriores") y "Ver N
 *   anteriores" mientras haya menos que `total`.
 * - Sin "Cómo te avisamos", "Retención" ni columna derecha: la lista ocupa todo el ancho.
 * - Carga con skeleton, error con "Reintentar" y vacío.
 *
 * Reglas:
 * - Abrir la lista no marca nada; tocar un aviso lo marca (Ajustes §7).
 * - La lista trae los avisos de los dos roles: en cuentas con dos roles cada
 *   fila dice a cuál le llegó, y abrirla cambia de rol si hace falta.
 * - "Ver más" descarta ids repetidos: si entran avisos nuevos, las páginas se corren.
 *   Pide con el mismo estado y la misma categoría, para no mezclar tipos.
 * - La campanita no filtra: siempre muestra los últimos avisos de todos los tipos.
 * Sin `RequireRole`: es para cualquier usuario con sesión.
 *
 * De dónde saca los datos: `listarNotificaciones` (`services/notificaciones.service.ts`);
 * abrir y "Marcar todo" pasan por `NotificacionesProvider`, que también refresca la campanita.
 * Quién lo usa: `app/(app)/panel/notificaciones/page.tsx`.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Alert, Button, Skeleton } from 'antd'
import { CheckOutlined } from '@ant-design/icons'
import { EmptyState, PageHeader } from '@rentar/ui'
import { useAuth } from '@/lib/auth/AuthProvider'
import { agruparPorDia } from '@/lib/notificaciones/agrupar'
import { useNotificaciones } from '@/lib/notificaciones/NotificacionesProvider'
import { CATEGORIAS_NOTIFICACION } from '@/lib/notificaciones/enlace'
import type { CategoriaNotificacion, FiltroNotificaciones, Notificacion } from '@/lib/notificaciones/tipos'
import { listarNotificaciones } from '@/services/notificaciones.service'
import { ServiceError } from '@/services/shared/errors'
import { PestaniasSolicitudes } from '@/components/solicitudes/PestaniasSolicitudes'
import { FilaNotificacion } from './FilaNotificacion'
import { useMarcarTodas } from './useMarcarTodas'
import styles from './Notificaciones.module.css'

/** Avisos por página (el `limit` por defecto de la API). */
const POR_PAGINA = 20

const FILTROS: readonly { value: FiltroNotificaciones; label: string }[] = [
  { value: 'todas', label: 'Todas' },
  { value: 'no_leidas', label: 'No leídas' },
]

/** Valor de la pastilla "Todos los tipos" (sin categoría). */
const TODOS_LOS_TIPOS = 'todos'

const CATEGORIAS: readonly { value: CategoriaNotificacion | typeof TODOS_LOS_TIPOS; label: string }[] = [
  { value: TODOS_LOS_TIPOS, label: 'Todos los tipos' },
  ...CATEGORIAS_NOTIFICACION,
]

/** "cobros", para las frases ("No tenés notificaciones de cobros"). */
function nombreDeCategoria(categoria: CategoriaNotificacion): string {
  return (CATEGORIAS_NOTIFICACION.find((opcion) => opcion.value === categoria)?.label ?? categoria).toLowerCase()
}

/** Lo cargado para un filtro. `clave` dice de qué pedido es (filtro + categoría + intento). */
type Lista =
  | { clave: string; ok: true; items: Notificacion[]; total: number; paginas: number }
  | { clave: string; ok: false; message: string }

/** Texto de un error cualquiera. */
function textoDeError(error: unknown): string {
  return error instanceof ServiceError ? error.message : 'Ocurrió un error inesperado.'
}

/** Suma una página sin repetir ids y deja el orden por fecha, la más reciente primero. */
function sumarPagina(actuales: readonly Notificacion[], nuevos: readonly Notificacion[]): Notificacion[] {
  const vistos = new Set(actuales.map((aviso) => aviso.id))
  return [...actuales, ...nuevos.filter((aviso) => !vistos.has(aviso.id))].sort((a, b) => Date.parse(b.fecha) - Date.parse(a.fecha))
}

/** Skeleton con la forma de la lista: un título de grupo y tres filas. */
function Cargando() {
  return (
    <div className={styles.grupo} data-testid="notificaciones-cargando" aria-busy="true">
      {[0, 1, 2].map((fila) => (
        <div key={fila} className={styles.skeletonFila}>
          <Skeleton.Avatar active shape="circle" />
          <Skeleton active title={{ width: '45%' }} paragraph={{ rows: 1, width: '80%' }} />
        </div>
      ))}
    </div>
  )
}

/** La página de notificaciones. */
export function Notificaciones() {
  const { roles, activeRole } = useAuth()
  const { noLeidas: noLeidasCampanita, abrir, marcadasTodas } = useNotificaciones()
  const dosRoles = roles.includes('locador') && roles.includes('locatario')

  // ─── Estado local ───────────────────────────────────────────────────
  const [filtro, setFiltro] = useState<FiltroNotificaciones>('todas')
  /** `null` = "Todos los tipos". */
  const [categoria, setCategoria] = useState<CategoriaNotificacion | null>(null)
  const [intento, setIntento] = useState(0)
  const [lista, setLista] = useState<Lista | null>(null)
  /** Total sin leer según la última respuesta de la página. */
  const [noLeidas, setNoLeidas] = useState<number | null>(null)
  /** Total de "Todas" (para el subtítulo y su pestaña), aunque el filtro sea "No leídas" o haya categoría. */
  const [totalTodas, setTotalTodas] = useState<number | null>(null)
  const [cargandoMas, setCargandoMas] = useState(false)
  const [errorMas, setErrorMas] = useState<string | null>(null)
  const [errorMarcar, setErrorMarcar] = useState<string | null>(null)

  // `marcadasTodas` cambia al marcar todo (acá o desde la campanita): la lista se recarga.
  // La categoría va en la clave: así una respuesta de otro tipo nunca se mezcla con la actual.
  const clave = `${filtro}-${categoria ?? TODOS_LOS_TIPOS}-${intento}-${marcadasTodas}`

  // ─── Carga ──────────────────────────────────────────────────────────
  useEffect(() => {
    let cancelado = false
    listarNotificaciones({ filtro, categoria, pagina: 1, limite: POR_PAGINA })
      .then((pagina) => {
        if (cancelado) return
        setLista({ clave, ok: true, items: pagina.items, total: pagina.total, paginas: 1 })
        setNoLeidas(pagina.noLeidas)
        // Con categoría, `total` es solo de ese tipo: el subtítulo diría "2 en total".
        if (filtro === 'todas' && !categoria) setTotalTodas(pagina.total)
      })
      .catch((error: unknown) => {
        if (!cancelado) setLista({ clave, ok: false, message: textoDeError(error) })
      })
    return () => {
      cancelado = true
    }
  }, [clave, filtro, categoria])

  // Lo cargado vale solo si es del pedido actual; si no, se está cargando.
  const actual = lista && lista.clave === clave ? lista : null
  const cargando = actual === null
  const listo = actual?.ok ? actual : null
  const fallo = actual && !actual.ok ? actual : null
  // La campanita se refresca en segundo plano; si sabe de más no leídas, se toma ese número.
  const sinLeer = noLeidas === null ? noLeidasCampanita : noLeidas
  const grupos = useMemo(() => (listo ? agruparPorDia(listo.items) : []), [listo])

  // ─── Handlers ───────────────────────────────────────────────────────
  const recargar = useCallback(() => setIntento((actual) => actual + 1), [])

  function cambiarFiltro(nuevo: FiltroNotificaciones): void {
    setFiltro(nuevo)
    setErrorMas(null)
  }

  function cambiarCategoria(nueva: CategoriaNotificacion | null): void {
    setCategoria(nueva)
    setErrorMas(null)
  }

  /** "Ver todas" del vacío: sin estado ni categoría. */
  function verTodas(): void {
    cambiarFiltro('todas')
    cambiarCategoria(null)
  }

  /** Marca leído en la lista al momento (sin sacarlo de "No leídas", para que no salte) y abre. */
  function abrirAviso(aviso: Notificacion): void {
    if (!aviso.leida) {
      setLista((actual) => (actual?.ok ? { ...actual, items: actual.items.map((item) => (item.id === aviso.id ? { ...item, leida: true } : item)) } : actual))
      setNoLeidas((actual) => (actual === null ? actual : Math.max(0, actual - 1)))
    }
    abrir(aviso)
  }

  async function verMas(): Promise<void> {
    if (!listo) return
    setCargandoMas(true)
    setErrorMas(null)
    try {
      const pagina = await listarNotificaciones({ filtro, categoria, pagina: listo.paginas + 1, limite: POR_PAGINA })
      setLista((actual) =>
        actual?.ok && actual.clave === listo.clave
          ? { ...actual, items: sumarPagina(actual.items, pagina.items), total: pagina.total, paginas: actual.paginas + 1 }
          : actual,
      )
      setNoLeidas(pagina.noLeidas)
    } catch (error) {
      setErrorMas(textoDeError(error))
    } finally {
      setCargandoMas(false)
    }
  }

  const marcarTodas = useMarcarTodas({
    noLeidas: sinLeer,
    onError: setErrorMarcar,
    testIdPrefix: 'notificaciones',
    categoria: categoria ? nombreDeCategoria(categoria) : null,
  })

  function pedirMarcarTodas(): void {
    setErrorMarcar(null)
    marcarTodas.pedir()
  }

  // ─── Render ─────────────────────────────────────────────────────────
  const subtitulo = totalTodas !== null ? `${sinLeer} sin leer · ${totalTodas} en total` : undefined
  const restantes = listo ? listo.total - listo.items.length : 0
  // Para un locador, el vacío no menciona pagos: los avisos de pago son solo del locatario (Ajustes §5).
  const textoVacio =
    activeRole === 'locador'
      ? 'Te avisamos cuando alguien te escriba o haya que firmar algo.'
      : 'Te avisamos cuando se registre un pago, alguien te escriba o haya que firmar algo.'

  return (
    <div className={styles.page} data-testid="notificaciones-page">
      <PageHeader
        title="Notificaciones"
        subtitle={subtitulo}
        breadcrumb={[{ label: 'Mi panel', href: '/panel' }, { label: 'Notificaciones' }]}
        actions={
          <Button icon={<CheckOutlined />} onClick={pedirMarcarTodas} disabled={sinLeer === 0} loading={marcarTodas.marcando} data-testid="notificaciones-marcar-todas">
            Marcar todo como leído
          </Button>
        }
      />

      {errorMarcar ? <Alert type="error" showIcon title={errorMarcar} closable onClose={() => setErrorMarcar(null)} data-testid="notificaciones-marcar-error" /> : null}

      <div className={styles.toolbar} data-testid="notificaciones-filtro">
        <PestaniasSolicitudes
          opciones={FILTROS}
          value={filtro}
          onChange={cambiarFiltro}
          contadores={totalTodas !== null ? { todas: totalTodas, no_leidas: sinLeer } : null}
          testIdPrefix="notificaciones"
          ariaLabel="Filtrar notificaciones por estado"
        />
        <PestaniasSolicitudes
          opciones={CATEGORIAS}
          value={categoria ?? TODOS_LOS_TIPOS}
          onChange={(valor) => cambiarCategoria(valor === TODOS_LOS_TIPOS ? null : valor)}
          contadores={null}
          sinContador
          testIdPrefix="notificaciones-categoria"
          ariaLabel="Filtrar notificaciones por tipo"
        />
      </div>

      {cargando && <Cargando />}

      {fallo && (
        <Alert
          type="error"
          showIcon
          title="No pudimos cargar tus notificaciones"
          description={fallo.message}
          action={
            <Button onClick={recargar} data-testid="notificaciones-reintentar">
              Reintentar
            </Button>
          }
          data-testid="notificaciones-error"
        />
      )}

      {listo && listo.items.length === 0 && (
        <div className={styles.vacio} data-testid="notificaciones-vacio" data-filtro={filtro} data-categoria={categoria ?? TODOS_LOS_TIPOS}>
          {categoria ? (
            <EmptyState
              title={`No tenés notificaciones de ${nombreDeCategoria(categoria)}${filtro === 'no_leidas' ? ' sin leer' : ''}`}
              description="Probá con otro tipo o mirá todas tus notificaciones."
              action={
                <Button onClick={verTodas} data-testid="notificaciones-vacio-ver-todas">
                  Ver todas
                </Button>
              }
            />
          ) : filtro === 'todas' ? (
            <EmptyState title="No tenés notificaciones nuevas" description={textoVacio} />
          ) : (
            <EmptyState
              title="Estás al día"
              description="No tenés notificaciones sin leer."
              action={
                <Button onClick={() => cambiarFiltro('todas')} data-testid="notificaciones-vacio-ver-todas">
                  Ver todas
                </Button>
              }
            />
          )}
        </div>
      )}

      {listo && listo.items.length > 0 && (
        <div className={styles.lista}>
          {grupos.map((grupo) => (
            <section key={grupo.clave} className={styles.seccion} aria-labelledby={`notificaciones-grupo-${grupo.clave}`} data-testid={`notificaciones-grupo-${grupo.clave}`}>
              <h2 id={`notificaciones-grupo-${grupo.clave}`} className={styles.seccionTitulo}>
                {grupo.titulo}
              </h2>
              <ul className={styles.grupo}>
                {grupo.avisos.map((aviso) => (
                  <FilaNotificacion key={aviso.id} aviso={aviso} mostrarRol={dosRoles} onAbrir={abrirAviso} />
                ))}
              </ul>
            </section>
          ))}

          {errorMas ? <Alert type="error" showIcon title={errorMas} data-testid="notificaciones-ver-mas-error" /> : null}

          {restantes > 0 && (
            <Button className={styles.verMas} onClick={() => void verMas()} loading={cargandoMas} data-testid="notificaciones-ver-mas">
              {restantes === 1 ? 'Ver 1 anterior' : `Ver ${restantes} anteriores`}
            </Button>
          )}
        </div>
      )}

      {marcarTodas.modal}
    </div>
  )
}
