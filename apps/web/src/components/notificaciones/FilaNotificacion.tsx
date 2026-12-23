'use client'

/**
 * FilaNotificacion.tsx — un aviso de `/panel/notificaciones` (US-23 Consultar notificación).
 *
 * Qué muestra (Ajustes §4): ícono según el `tipo`, `titulo`, `mensaje`, cuándo y
 * las tres señales de no leída (punto, título en negrita y fondo celeste). En
 * cuentas con dos roles, además, a qué rol le llegó. Sin chips de estado, montos
 * ni datos aparte: la API no los manda.
 *
 * Tocarla abre el aviso (`NotificacionesProvider#abrir`): lo marca leído y lleva
 * a su pantalla.
 *
 * Quién lo usa: `Notificaciones.tsx`.
 */
import type { ReactNode } from 'react'
import { DollarOutlined, FileTextOutlined, HomeOutlined, IdcardOutlined, MessageOutlined, SolutionOutlined, ToolOutlined } from '@ant-design/icons'
import { cuandoDeAviso } from '@/lib/notificaciones/agrupar'
import { familiaDeNotificacion, type FamiliaNotificacion } from '@/lib/notificaciones/enlace'
import { esAvisoDeLaCuenta, type Notificacion } from '@/lib/notificaciones/tipos'
import styles from './Notificaciones.module.css'

/** Ícono de cada familia (Ajustes §4; `propiedad_*` no está en el diseño: va la casa). */
const ICONOS: Record<FamiliaNotificacion, ReactNode> = {
  pago: <DollarOutlined />,
  reclamo: <ToolOutlined />,
  contrato: <FileTextOutlined />,
  solicitud: <SolutionOutlined />,
  mensaje: <MessageOutlined />,
  propiedad: <HomeOutlined />,
  // US-22: la identidad (US-47) no está en el diseño: va el DNI.
  identidad: <IdcardOutlined />,
}

/** Rol del aviso, para cuentas con dos roles. */
const ROL: Record<Notificacion['rolDestino'], string> = {
  locador: 'Como locador',
  locatario: 'Como locatario',
}

/** Props de {@link FilaNotificacion}. */
interface FilaNotificacionProps {
  aviso: Notificacion
  /** `true` si la cuenta tiene los dos roles: se muestra a cuál le llegó. */
  mostrarRol: boolean
  onAbrir: (aviso: Notificacion) => void
}

/** Un aviso de la lista. */
export function FilaNotificacion({ aviso, mostrarRol, onAbrir }: FilaNotificacionProps) {
  const familia = familiaDeNotificacion(aviso.tipo)
  return (
    <li className={styles.item}>
      <button
        type="button"
        className={`${styles.fila} ${aviso.leida ? '' : styles.filaNoLeida}`}
        onClick={() => onAbrir(aviso)}
        data-testid="notificaciones-item"
        data-id={aviso.id}
        data-tipo={aviso.tipo}
        data-leida={aviso.leida}
      >
        <span className={`${styles.icono} ${styles[`icono_${familia}`]}`} aria-hidden="true">
          {ICONOS[familia]}
        </span>
        <span className={styles.texto}>
          <span className={styles.titulo}>{aviso.titulo}</span>
          <span className={styles.mensaje}>{aviso.mensaje}</span>
          {/* US-23: los de identidad son de la cuenta: no se muestra "Como locatario". */}
          {mostrarRol && !esAvisoDeLaCuenta(aviso.tipo) ? <span className={styles.rol}>{ROL[aviso.rolDestino]}</span> : null}
        </span>
        <span className={styles.meta}>
          <span className={styles.cuando}>{cuandoDeAviso(aviso.fecha)}</span>
          {aviso.leida ? null : (
            <span className={styles.punto} role="img" aria-label="Sin leer" data-testid="notificaciones-item-sin-leer" />
          )}
        </span>
      </button>
    </li>
  )
}
