'use client'

/**
 * VerificacionesScreen.tsx — `/panel/admin/verificaciones`, las solicitudes de verificación.
 *
 * Cubre: US-46 Consultar solicitudes de verificación:
 * - Las de identidad y las de propiedades en un mismo lugar, con tipo, solicitante, dirección (si es
 *   de una propiedad), fecha de envío y estado. El DNI no aparece en la lista.
 * - Filtros por tipo y por estado; por defecto, las pendientes. El orden lo da el back (pendientes de
 *   la más antigua a la más reciente; resueltas, al revés).
 * - De a 20, con paginación, y la cantidad de pendientes arriba.
 * - Una reenviada aparece una sola vez, con la fecha del último envío (se aclara cuántos envíos tiene).
 * - Si no hay solicitudes para el filtro elegido, se informa.
 * - En las aprobadas y rechazadas, columna "Resolución": fecha, quién la resolvió (o "Rechazada
 *   automáticamente" si la propiedad se dio de baja en revisión, US-48) y el motivo de las rechazadas
 *   (datos del back desde el 24/12).
 * Sin diseño propio en Claude Design: sigue el del panel del administrador ("Uso de la plataforma").
 * Los filtros viven en la URL (`?estado=&tipo=&pagina=`): al volver del detalle, la lista queda igual.
 * De dónde saca los datos: `verificaciones.service#listarVerificaciones`.
 * Quién lo usa: `app/(app)/panel/admin/verificaciones/page.tsx`.
 */
import { useCallback, useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Alert, Button, Pagination, Segmented, Select } from 'antd'
import type { FiltrosVerificaciones, TipoVerificacion, VerificacionResumen } from '@rentar/shared-types'
import { DataTable, EmptyState, PageHeader, StatCard, StatusTag, type DataTableColumn } from '@rentar/ui'
import { AVISO_NO_EXISTE, ESTADOS_FILTRO, ETIQUETA_TIPO, fechaHora, filtrosAUrl, filtrosDeUrl, nombrePersona } from '@/lib/admin/verificaciones'
import { useServiceCall } from '@/lib/hooks/useServiceCall'
import { listarVerificaciones } from '@/services/verificaciones.service'
import styles from './Verificaciones.module.css'

const MIGAS = [{ label: 'Administración', href: '/panel/admin/reportes' }, { label: 'Verificaciones' }]

/** Ruta de la lista y del detalle. */
const RUTA = '/panel/admin/verificaciones'

/** Valor del filtro de tipo: las dos juntas o una. */
type FiltroTipo = 'todas' | TipoVerificacion

const OPCIONES_TIPO: { value: FiltroTipo; label: string }[] = [
  { value: 'todas', label: 'Todos los tipos' },
  { value: 'identidad', label: 'Identidad' },
  { value: 'propiedad', label: 'Propiedad' },
]

/** Lista de solicitudes de verificación del administrador. */
export function VerificacionesScreen() {
  const router = useRouter()
  const parametros = useSearchParams()
  // `parametros.toString()` como dependencia: el objeto cambia en cada render, el texto no.
  const query = parametros.toString()
  const filtros = useMemo(() => filtrosDeUrl(new URLSearchParams(query)), [query])
  const pedir = useCallback(() => listarVerificaciones(filtros), [filtros])
  const carga = useServiceCall(pedir)

  // ─── Handlers ───────────────────────────────────────────────────────

  /** Cambia los filtros en la URL. Cambiar el tipo o el estado vuelve a la primera página. */
  function filtrar(cambios: Partial<FiltrosVerificaciones>): void {
    const nuevos: FiltrosVerificaciones = { ...filtros, pagina: 1, ...cambios }
    const texto = filtrosAUrl(nuevos)
    router.replace(texto ? `${RUTA}?${texto}` : RUTA, { scroll: false })
  }

  // ─── Columnas ───────────────────────────────────────────────────────
  const columnas: DataTableColumn<VerificacionResumen>[] = [
    {
      key: 'tipo',
      title: 'Tipo',
      render: (item) => <span data-testid="verificaciones-fila-tipo">{ETIQUETA_TIPO[item.tipo]}</span>,
    },
    {
      key: 'solicitante',
      title: 'Solicitante',
      render: (item) => <span className={styles.fuerte}>{nombrePersona(item.solicitante)}</span>,
    },
    {
      key: 'direccion',
      title: 'Dirección',
      render: (item) => item.direccion ?? <span className={styles.apagado}>—</span>,
    },
    {
      key: 'envio',
      title: 'Fecha de envío',
      render: (item) => (
        <span className={styles.celdaFecha}>
          <span>{fechaHora(item.fechaEnvio)}</span>
          {item.cantidadEnvios > 1 && (
            <span className={styles.apagado} data-testid="verificaciones-fila-reenviada">
              Reenviada · {item.cantidadEnvios} envíos
            </span>
          )}
        </span>
      ),
    },
    {
      key: 'estado',
      title: 'Estado',
      render: (item) => <StatusTag domain="verificacion" status={item.estado} />,
    },
  ]

  // Las pendientes no tienen resolución: la columna solo aparece al filtrar aprobadas o rechazadas.
  if (filtros.estado !== 'pendiente') {
    columnas.push({
      key: 'resolucion',
      title: 'Resolución',
      render: (item) => <Resolucion item={item} />,
    })
  }

  // ─── Render ─────────────────────────────────────────────────────────
  const pagina = carga.status === 'listo' ? carga.data : null
  const pendientes = pagina?.pendientes ?? null
  const solicitudNoExiste = parametros.get('aviso') === AVISO_NO_EXISTE
  const etiquetaEstado = ESTADOS_FILTRO.find((opcion) => opcion.value === filtros.estado)?.label.toLowerCase() ?? ''

  return (
    <div className={styles.page} data-testid="verificaciones">
      <PageHeader
        title="Verificaciones"
        subtitle="Solicitudes de verificación de identidad y de propiedades."
        breadcrumb={MIGAS}
      />

      {solicitudNoExiste && (
        <Alert type="warning" showIcon title="La solicitud que estabas revisando ya no existe." data-testid="verificaciones-aviso-no-existe" />
      )}

      {/* US-46: "se debe mostrar la cantidad de solicitudes pendientes" (de toda la plataforma). */}
      <div className={styles.tarjetas}>
        <StatCard title="Pendientes" value={pendientes ? String(pendientes.total) : '—'} data-testid="verificaciones-pendientes-total" />
        <StatCard title="De identidad" value={pendientes ? String(pendientes.identidad) : '—'} data-testid="verificaciones-pendientes-identidad" />
        <StatCard title="De propiedades" value={pendientes ? String(pendientes.propiedad) : '—'} data-testid="verificaciones-pendientes-propiedad" />
      </div>

      <div className={styles.filtros}>
        <Segmented
          value={filtros.estado}
          onChange={(estado) => filtrar({ estado })}
          options={ESTADOS_FILTRO.map((opcion) => ({
            value: opcion.value,
            label: <span data-testid={`verificaciones-estado-${opcion.value}`}>{opcion.label}</span>,
          }))}
          data-testid="verificaciones-filtro-estado"
        />
        <Select<FiltroTipo>
          value={filtros.tipo ?? 'todas'}
          onChange={(tipo) => filtrar({ tipo: tipo === 'todas' ? undefined : tipo })}
          options={OPCIONES_TIPO}
          className={styles.selectTipo}
          aria-label="Tipo de solicitud"
          data-testid="verificaciones-filtro-tipo"
        />
      </div>

      {carga.status === 'error' ? (
        <div className={styles.errorBlock} role="alert" data-testid="verificaciones-error">
          <span className={styles.errorTitle}>No pudimos traer las solicitudes</span>
          <span className={styles.errorText}>{carga.message}</span>
          <Button type="primary" onClick={carga.reintentar} data-testid="verificaciones-reintentar">
            Reintentar
          </Button>
        </div>
      ) : pagina && pagina.items.length === 0 ? (
        <EmptyState
          title={`No hay solicitudes ${etiquetaEstado}`}
          description={filtros.tipo ? `No hay solicitudes de ${ETIQUETA_TIPO[filtros.tipo].toLowerCase()} con este estado.` : 'No hay solicitudes con este estado.'}
          data-testid="verificaciones-vacio"
        />
      ) : (
        <>
          <DataTable<VerificacionResumen>
            columns={columnas}
            data={pagina?.items ?? []}
            rowKey={(item) => item.id}
            loading={carga.status === 'cargando'}
            onRowClick={(item) => router.push(`${RUTA}/${encodeURIComponent(item.id)}`)}
            rowLabel={(item) => `Ver la solicitud de ${ETIQUETA_TIPO[item.tipo].toLowerCase()} de ${nombrePersona(item.solicitante)}`}
            data-testid="verificaciones-tabla"
          />
          {pagina && pagina.total > pagina.porPagina && (
            <Pagination
              className={styles.paginacion}
              current={pagina.pagina}
              pageSize={pagina.porPagina}
              total={pagina.total}
              showSizeChanger={false}
              onChange={(numero) => filtrar({ pagina: numero })}
              data-testid="verificaciones-paginacion"
            />
          )}
        </>
      )}
    </div>
  )
}

// ─── Celdas ─────────────────────────────────────────────────────────────

/**
 * Celda "Resolución" de una solicitud aprobada o rechazada: la fecha, quién la resolvió y, en las
 * rechazadas, el motivo (recortado a dos líneas: el texto completo está en el detalle).
 */
function Resolucion({ item }: { item: VerificacionResumen }) {
  return (
    <span className={styles.celdaFecha}>
      {item.fechaResolucion && <span>{fechaHora(item.fechaResolucion)}</span>}
      {item.rechazoAutomatico ? (
        <span className={styles.apagado} data-testid="verificaciones-fila-automatica">
          Rechazada automáticamente
        </span>
      ) : (
        item.revisor && (
          <span className={styles.apagado} data-testid="verificaciones-fila-revisor">
            Por {nombrePersona(item.revisor)}
          </span>
        )
      )}
      {item.motivoRechazo && (
        <span className={styles.motivo} title={item.motivoRechazo} data-testid="verificaciones-fila-motivo">
          {item.motivoRechazo}
        </span>
      )}
    </span>
  )
}
