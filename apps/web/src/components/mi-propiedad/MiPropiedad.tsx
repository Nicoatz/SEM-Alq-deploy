'use client'

/**
 * MiPropiedad.tsx — `/panel/propiedades/[id]`, el detalle de una propiedad
 * del locador en sesión.
 *
 * Cubre (numeración de Jira): US-03 Modificar mis propiedades (entrada a la
 * edición), US-04 Eliminar mis propiedades y US-43 Consultar contratos
 * locador (la pestaña Contratos). US-03 y US-04 no tienen criterios escritos
 * todavía: se usó el diseño como criterio (decisión del PO, como con US-41).
 *
 * Qué muestra (Claude Design, "Detalle de propiedad del locador" · 01, 05,
 * 07 y 08):
 * - Encabezado: dirección EXACTA, barrio, tipo y fecha de publicación; la
 *   foto con "Ver las N fotos"; estado; si está alquilada, locatario, fin del
 *   contrato y próximo ajuste; el alquiler y las expensas. Acción primaria
 *   "Editar publicación" y, en el "⋯", "Ver la publicación pública" y
 *   "Eliminar propiedad".
 * - Con contrato vigente no hay "Editar publicación" (ni "Editar fotos"): el
 *   back no deja editar una alquilada (409, `puedeEditar`).
 * - Dos pestañas (decisión del PO, Sprint 4): Resumen (`ResumenPropiedad`) y
 *   Contratos. La elegida queda en la URL (`?tab=contratos`), para poder
 *   linkearla desde cobros (US-09) y desde el detalle del contrato. El diseño
 *   dibuja también Cobros, Reclamos e Historial: no entran.
 * - Eliminar (`ModalEliminar`): con contrato vigente, el botón NO se
 *   deshabilita: abre el aviso de bloqueo (decisión del PO, ver NOTES.md).
 * - Pausar o reanudar la publicación (`ModalPublicacion`, PROP-01, sin US en
 *   Sprint 0, mapa US-40): en el "⋯", en la hoja de móvil y en la tarjeta
 *   "Publicación" del Resumen. Solo con la propiedad publicada o pausada: una
 *   alquilada no se pausa (409 del back). Al terminar se vuelve a pedir el
 *   detalle y se avisa arriba.
 * - US-02 con US-48 (22/12): una propiedad **en revisión** muestra un aviso (y si se publica sola al
 *   aprobarla) y no ofrece editar, publicar, pausar ni eliminar (el back responde 409
 *   `PROPIEDAD_EN_REVISION`). Una **rechazada** muestra el motivo del administrador y "Modificar y
 *   reenviar" (US-03); se puede eliminar, pero no publicar.
 * - Móvil: las acciones van en una barra fija abajo y una hoja inferior; en
 *   la hoja, "Eliminar" bloqueado muestra el motivo al costado (· 07).
 * - Carga con la forma real, error con "Reintentar" y "No encontramos esta
 *   propiedad" (eliminada o ajena: el mismo mensaje, · 08).
 *
 * De dónde saca los datos: `getMiPropiedad`.
 * Quién lo usa: `app/(app)/panel/propiedades/[id]/page.tsx`.
 */
import { useCallback, useState } from 'react'
import Image from 'next/image'
import { useRouter, useSearchParams } from 'next/navigation'
import { Alert, Button, Drawer, Dropdown, Modal, Skeleton, Tabs } from 'antd'
import { DeleteOutlined, EditOutlined, EllipsisOutlined, EyeOutlined, PauseCircleOutlined, PictureOutlined, PlayCircleOutlined } from '@ant-design/icons'
import type { PropiedadLocadorDetalle, PropertyStatus } from '@rentar/shared-types'
import { EmptyState, MoneyAmount, PageHeader, PhotoGallery, StatusTag, formatARS } from '@rentar/ui'
import { tipoCorto } from '@/lib/catalogs/propiedad'
import { useServiceCall } from '@/lib/hooks/useServiceCall'
import { useFotoConRespaldo } from '@/lib/imagenes/fotoConRespaldo'
import { hrefTrasEliminar } from '@/lib/mis-propiedades/eliminada'
import { estaEnRevision, puedeEditar, puedeEliminar } from '@/lib/validation/propiedad.rules'
import { getMiPropiedad } from '@/services/propiedades.service'
import { ModalEliminar } from './ModalEliminar'
import { ModalPublicacion, type AccionPublicacion } from './ModalPublicacion'
import { PestanaContratos } from './PestanaContratos'
import { ResumenPropiedad } from './ResumenPropiedad'
import { fecha } from './textosPropiedad'
import styles from './MiPropiedad.module.css'

/** Props de {@link MiPropiedad}. */
interface MiPropiedadProps {
  id: string
}

/** Las pestañas del detalle (decisión del PO, Sprint 4). */
type PestaniaPropiedad = 'resumen' | 'contratos'

/** Las que aparecen en `/buscar` (y tienen detalle público). */
function seVePublicada(status: PropertyStatus): boolean {
  return status === 'publicada' || status === 'alquilada_publicada'
}

/** Miga: Mi panel / Propiedades / <dirección>. */
function miga(direccion: string) {
  return [
    { label: 'Mi panel', href: '/panel' },
    { label: 'Propiedades', href: '/panel/propiedades' },
    { label: direccion },
  ]
}

/** "Nueva Córdoba · Depto 2 amb · publicada el 12/03/2026". */
function subtitulo(detalle: PropiedadLocadorDetalle): string {
  const partes = [detalle.neighborhoodName, tipoCorto(detalle.values.type, detalle.values.rooms)]
  // Una sin aprobar (US-01, US-48) todavía no se publicó: la fecha es la del alta.
  const sinAprobar = detalle.status === 'en_revision' || detalle.status === 'rechazada'
  if (detalle.publishedAt) partes.push(`${sinAprobar ? 'cargada' : 'publicada'} el ${fecha(detalle.publishedAt)}`)
  return partes.filter(Boolean).join(' · ')
}

/** Skeleton con la forma real: foto, título, estado y ficha (· 08). */
function Cargando() {
  return (
    <div className={styles.page} data-testid="mi-propiedad-cargando">
      <Skeleton active title={{ width: '40%' }} paragraph={{ rows: 1, width: '60%' }} />
      <div className={styles.hero}>
        <Skeleton.Image active className={styles.heroSkeleton} />
        <Skeleton active paragraph={{ rows: 3 }} />
      </div>
      <Skeleton active paragraph={{ rows: 6 }} />
    </div>
  )
}

/** La foto principal del encabezado, con "Ver las N fotos". */
function FotoPrincipal({ detalle, onVer }: { detalle: PropiedadLocadorDetalle; onVer: () => void }) {
  const { photos, mainPhotoIndex } = detalle.values
  const foto = useFotoConRespaldo(photos[mainPhotoIndex]?.src ?? photos[0]?.src ?? '')
  return (
    <div className={styles.heroPhoto}>
      {/* Las fotos del alta son data URLs guardadas en el navegador: no pasan por el optimizador. */}
      <Image src={foto.src} onError={foto.onError} alt="" fill sizes="(max-width: 767px) 100vw, 260px" unoptimized className={styles.heroImg} />
      {photos.length > 0 && (
        <button type="button" className={styles.heroFotos} onClick={onVer} data-testid="mi-propiedad-ver-fotos">
          <PictureOutlined aria-hidden="true" /> {photos.length === 1 ? 'Ver la foto' : `Ver las ${photos.length} fotos`}
        </button>
      )}
    </div>
  )
}

/** Detalle de una propiedad del locador en sesión. */
export function MiPropiedad({ id }: MiPropiedadProps) {
  const router = useRouter()
  const pedir = useCallback(() => getMiPropiedad(id), [id])
  const carga = useServiceCall(pedir)
  const pestania: PestaniaPropiedad = useSearchParams().get('tab') === 'contratos' ? 'contratos' : 'resumen'

  // ─── Estado local ───────────────────────────────────────────────────
  const [fotosAbiertas, setFotosAbiertas] = useState(false)
  const [eliminarAbierto, setEliminarAbierto] = useState(false)
  const [accionesAbiertas, setAccionesAbiertas] = useState(false)
  const [publicacion, setPublicacion] = useState<AccionPublicacion | null>(null)
  const [publicacionHecha, setPublicacionHecha] = useState<AccionPublicacion | null>(null)

  // ─── Error y no encontrada (· 08) ───────────────────────────────────
  if (carga.status === 'cargando') return <Cargando />
  if (carga.status === 'error') {
    if (carga.code === 'not_found') {
      return (
        <div className={styles.page}>
          <div className={styles.emptyBlock} data-testid="mi-propiedad-no-encontrada">
            <EmptyState
              title="No encontramos esta propiedad"
              description="Puede que la hayas eliminado o que el link sea de otra cuenta."
              action={
                <Button type="primary" onClick={() => router.push('/panel/propiedades')}>
                  Ir a mis propiedades
                </Button>
              }
            />
          </div>
        </div>
      )
    }
    return (
      <div className={styles.page}>
        <PageHeader title="Detalle de propiedad" breadcrumb={miga('Detalle')} />
        <div className={styles.errorBlock} role="alert" data-testid="mi-propiedad-error">
          <span className={styles.errorTitle}>No pudimos traer esta propiedad</span>
          <span className={styles.errorText}>{carga.code === 'network' ? 'Revisá tu conexión y probá de nuevo.' : carga.message}</span>
          <Button type="primary" onClick={carga.reintentar} data-testid="mi-propiedad-reintentar">
            Reintentar
          </Button>
        </div>
      </div>
    )
  }

  const detalle = carga.data
  const { values, activeContract } = detalle
  const hrefEditar = `/panel/propiedades/${encodeURIComponent(detalle.id)}/editar`
  const editable = puedeEditar(detalle)
  const enRevision = estaEnRevision(detalle)
  const rechazada = detalle.status === 'rechazada'
  /** US-03: en una rechazada, guardar la reenvía a revisión; el botón lo dice. */
  const textoEditar = rechazada ? 'Modificar y reenviar' : 'Editar publicación'
  const rechazo = detalle.revision?.rechazo ?? null
  const hrefPublica = seVePublicada(detalle.status) ? `/propiedad/${encodeURIComponent(detalle.id)}` : null
  const alquiler = activeContract?.currentAmount ?? values.priceMonthly
  // PROP-01: pausar una publicada o reanudar una pausada; con otro estado, nada.
  const accionPublicacion: AccionPublicacion | null = detalle.status === 'publicada' ? 'pausar' : detalle.status === 'pausada' ? 'reanudar' : null

  // ─── Handlers ───────────────────────────────────────────────────────
  /** La pestaña vive en la URL: `replace`, para que "atrás" salga de la propiedad. */
  function cambiarPestania(nueva: string): void {
    const base = `/panel/propiedades/${encodeURIComponent(id)}`
    router.replace(nueva === 'contratos' ? `${base}?tab=contratos` : base, { scroll: false })
  }

  function irAEditar(): void {
    router.push(hrefEditar)
  }

  /** Pausó o reanudó: se vuelve a pedir el detalle (estado y fecha) y se avisa arriba. */
  function publicacionCambiada(accion: AccionPublicacion): void {
    setPublicacion(null)
    setPublicacionHecha(accion)
    carga.reintentar()
  }

  function eliminada(): void {
    // El aviso "Eliminaste <dirección>." de Mis propiedades (decisión del PO: por query param).
    router.push(hrefTrasEliminar(detalle.id, detalle.address))
  }

  const menuItems = [
    ...(hrefPublica
      ? [{ key: 'publica', icon: <EyeOutlined />, label: <span data-testid="mi-propiedad-ver-publica">Ver la publicación pública</span>, onClick: () => router.push(hrefPublica) }]
      : []),
    ...(accionPublicacion
      ? [
          {
            key: 'publicacion',
            icon: accionPublicacion === 'pausar' ? <PauseCircleOutlined /> : <PlayCircleOutlined />,
            label: (
              <span data-testid={`mi-propiedad-menu-${accionPublicacion}`}>{accionPublicacion === 'pausar' ? 'Pausar publicación' : 'Reanudar publicación'}</span>
            ),
            onClick: () => setPublicacion(accionPublicacion),
          },
        ]
      : []),
    // US-04: una propiedad en revisión no se elimina (409 `PROPIEDAD_EN_REVISION`).
    ...(enRevision
      ? []
      : [{ key: 'eliminar', icon: <DeleteOutlined />, danger: true, label: <span data-testid="mi-propiedad-menu-eliminar">Eliminar propiedad</span>, onClick: () => setEliminarAbierto(true) }]),
  ]

  // ─── Render ─────────────────────────────────────────────────────────
  return (
    <div className={styles.page} data-testid="mi-propiedad">
      <PageHeader
        title={detalle.address}
        subtitle={subtitulo(detalle)}
        breadcrumb={miga(detalle.address)}
        actions={
          <span className={styles.desktopActions}>
            {editable && (
              <Button type="primary" size="large" icon={<EditOutlined />} onClick={irAEditar} data-testid="mi-propiedad-editar-button">
                {textoEditar}
              </Button>
            )}
            {menuItems.length > 0 && (
              <Dropdown trigger={['click']} menu={{ items: menuItems }}>
                <Button size="large" icon={<EllipsisOutlined />} aria-label="Más acciones" data-testid="mi-propiedad-mas" />
              </Dropdown>
            )}
          </span>
        }
      />

      {/* US-02 con US-48: todavía no la aprobó un administrador. */}
      {enRevision && (
        <Alert
          type="info"
          showIcon
          title="Tu propiedad está en revisión"
          description={
            detalle.revision?.alAprobar === 'publicada'
              ? 'Un administrador está revisando la documentación de titularidad. Se publica sola cuando la aprueben. Mientras tanto no la podés modificar, publicar ni eliminar.'
              : 'Un administrador está revisando la documentación de titularidad. Cuando la aprueben, queda pausada para que la publiques cuando quieras. Mientras tanto no la podés modificar ni eliminar.'
          }
          data-testid="mi-propiedad-en-revision"
        />
      )}

      {/* US-02 con US-48: el administrador la rechazó. Se corrige y se reenvía (US-03) o se elimina (US-04). */}
      {rechazada && (
        <Alert
          type="error"
          showIcon
          title={rechazo?.fecha ? `Rechazamos tu propiedad el ${fecha(rechazo.fecha)}` : 'Rechazamos tu propiedad'}
          description={
            <>
              {rechazo?.motivo && (
                <span className={styles.motivoRechazo} data-testid="mi-propiedad-motivo-rechazo">
                  Motivo: {rechazo.motivo}
                </span>
              )}
              <span>Corregí lo que haga falta (o adjuntá otra documentación) y reenviala a revisión. No se publica hasta que la aprueben.</span>
            </>
          }
          data-testid="mi-propiedad-rechazada"
        />
      )}

      {publicacionHecha && (
        <Alert
          type="success"
          showIcon
          closable={{ 'aria-label': 'Cerrar el aviso' }}
          onClose={() => setPublicacionHecha(null)}
          title={publicacionHecha === 'pausar' ? 'Pausamos la publicación' : 'La publicación volvió a estar activa'}
          description={
            publicacionHecha === 'pausar'
              ? 'Ya no se ve en la búsqueda ni recibe solicitudes nuevas.'
              : 'Ya se ve en la búsqueda y puede recibir solicitudes.'
          }
          data-testid="mi-propiedad-publicacion-exito"
        />
      )}

      {/* Encabezado: foto, estado, contrato y alquiler (· 01). */}
      <section className={styles.hero}>
        <FotoPrincipal detalle={detalle} onVer={() => setFotosAbiertas(true)} />
        <div className={styles.heroBody}>
          <div className={styles.heroTags}>
            <StatusTag domain="propiedad" status={detalle.status} />
            {activeContract && (
              <span className={styles.chipContrato} data-testid="mi-propiedad-contrato">
                {/* Sin fecha de fin (el back real no la manda todavía), solo "Contrato vigente". */}
                {activeContract.endDate ? `Contrato vigente hasta ${fecha(activeContract.endDate)}` : 'Contrato vigente'}
              </span>
            )}
            {activeContract?.nextAdjustmentDate && (
              <span className={styles.chipAjuste}>
                Ajuste{values.adjustmentIndex ? ` ${values.adjustmentIndex}` : ''} el {fecha(activeContract.nextAdjustmentDate)}
              </span>
            )}
          </div>
          <div className={styles.heroDatos}>
            <div className={styles.dato} data-testid="mi-propiedad-precio">
              <span className={styles.datoLabel}>{activeContract ? 'Alquiler actual' : 'Precio publicado'}</span>
              <span className={styles.precio}>
                <MoneyAmount amount={alquiler} size="lg" emphasis />
                <span className={styles.expensas}>{values.expenses > 0 ? `+ ${formatARS(values.expenses)} expensas` : 'Sin expensas'}</span>
              </span>
            </div>
            {activeContract && (
              <div className={styles.dato}>
                <span className={styles.datoLabel}>Locatario</span>
                <span className={styles.datoValor}>{activeContract.tenantName ?? '—'}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      <Tabs
        activeKey={pestania}
        onChange={cambiarPestania}
        data-testid="mi-propiedad-pestanias"
        items={[
          {
            key: 'resumen',
            label: <span data-testid="mi-propiedad-tab-resumen">Resumen</span>,
            children: (
              <ResumenPropiedad
                detalle={detalle}
                hrefPublica={hrefPublica}
                hrefEditar={editable ? hrefEditar : null}
                onEliminar={enRevision ? null : () => setEliminarAbierto(true)}
                accionPublicacion={accionPublicacion}
                onPublicacion={setPublicacion}
              />
            ),
          },
          { key: 'contratos', label: <span data-testid="mi-propiedad-tab-contratos">Contratos</span>, children: <PestanaContratos propiedadId={detalle.id} /> },
        ]}
      />

      {/* Móvil (· 07): barra fija con la primaria y "Acciones". En revisión no hay ninguna acción: sin barra. */}
      {(editable || menuItems.length > 0) && (
      <div className={styles.mobileBar}>
        {editable && (
          <Button type="primary" size="large" icon={<EditOutlined />} onClick={irAEditar} className={styles.mobileBarMain} data-testid="mi-propiedad-editar-movil">
            {textoEditar}
          </Button>
        )}
        {/* Sin "Editar publicación" (alquilada), "Acciones" ocupa toda la barra. */}
        <Button size="large" onClick={() => setAccionesAbiertas(true)} className={editable ? undefined : styles.mobileBarMain} data-testid="mi-propiedad-acciones-button">
          Acciones
        </Button>
      </div>
      )}

      <Drawer placement="bottom" size="auto" open={accionesAbiertas} onClose={() => setAccionesAbiertas(false)} title={detalle.address} data-testid="mi-propiedad-acciones-movil">
        <div className={styles.sheet}>
          {editable && (
            <button type="button" className={styles.sheetItem} onClick={irAEditar}>
              {textoEditar}
            </button>
          )}
          {hrefPublica && (
            <button type="button" className={styles.sheetItem} onClick={() => router.push(hrefPublica)}>
              Ver la publicación pública
            </button>
          )}
          {accionPublicacion && (
            <button
              type="button"
              className={styles.sheetItem}
              onClick={() => {
                setAccionesAbiertas(false)
                setPublicacion(accionPublicacion)
              }}
              data-testid={`mi-propiedad-acciones-${accionPublicacion}`}
            >
              {accionPublicacion === 'pausar' ? 'Pausar publicación' : 'Reanudar publicación'}
            </button>
          )}
          {!enRevision && (
            <button
              type="button"
              className={`${styles.sheetItem} ${styles.sheetDanger}`}
              onClick={() => {
                setAccionesAbiertas(false)
                setEliminarAbierto(true)
              }}
              data-testid="mi-propiedad-acciones-eliminar"
            >
              Eliminar propiedad
              {/* · 07: en la hoja, la bloqueada muestra el motivo al costado en vez de un tooltip. */}
              {!puedeEliminar(detalle) && <span className={styles.sheetMotivo}>contrato vigente</span>}
            </button>
          )}
          <Button size="large" block onClick={() => setAccionesAbiertas(false)}>
            Cancelar
          </Button>
        </div>
      </Drawer>

      <Modal open={fotosAbiertas} onCancel={() => setFotosAbiertas(false)} footer={null} width={880} title={`Fotos · ${values.photos.length}`} data-testid="mi-propiedad-fotos-modal">
        <PhotoGallery images={values.photos.map((foto, index) => ({ src: foto.src, alt: `Foto ${index + 1} de ${detalle.address}` }))} />
      </Modal>

      {eliminarAbierto && <ModalEliminar detalle={detalle} onCerrar={() => setEliminarAbierto(false)} onEliminada={eliminada} />}
      {publicacion && <ModalPublicacion detalle={detalle} accion={publicacion} onCerrar={() => setPublicacion(null)} onHecho={publicacionCambiada} />}
    </div>
  )
}
