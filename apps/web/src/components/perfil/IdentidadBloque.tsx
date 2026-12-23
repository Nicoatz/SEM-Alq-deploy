'use client'

/**
 * IdentidadBloque.tsx — el bloque "Identidad" de "Mi perfil".
 *
 * Qué es: el estado de la acreditación de identidad y, si corresponde, la carga de las fotos del
 * frente y el dorso del DNI para enviarlas a revisión.
 * Cubre: US-45 Acreditar identidad (y lo que de ella se ve en US-20 Consultar usuario):
 * - Dos fotos, JPG o PNG, de hasta 5 MB cada una; se valida también el contenido (un archivo que no es
 *   una imagen con la extensión cambiada se rechaza).
 * - Hace falta tener cargados nombre, apellido, DNI y fecha de nacimiento: si falta alguno, se avisa
 *   y no se puede enviar.
 * - Al enviar, la identidad pasa a "En revisión". No se puede enviar otra mientras esté en revisión ni
 *   si ya está acreditada.
 * - Si fue rechazada, se muestra el motivo (US-47) y se pueden cargar de nuevo las dos fotos, que
 *   reemplazan a las anteriores. Sin límite de reintentos.
 * - Las fotos son privadas: solo las ve un administrador.
 * De dónde saca los datos: `PerfilUsuario.identidad` (lo pasa `PerfilScreen`); las fotos se cargan y
 * envían con `identidad/FormularioDni.tsx`. Si la identidad cambió desde otra pestaña (409), vuelve a
 * pedir el perfil con `perfil.service#getMiPerfil`.
 * Quién lo usa: `PerfilScreen.tsx`. Los avisos de "Solicitar alquiler" (US-35) traen hasta acá
 * (`/panel/perfil#identidad`).
 */
import { useMemo, useState } from 'react'
import { Alert } from 'antd'
import type { IdentidadUsuario, PerfilUsuario } from '@rentar/shared-types'
import { StatusTag } from '@rentar/ui'
import { fechaParaMostrar } from '@/lib/perfil/formato'
import { getMiPerfil } from '@/services/perfil.service'
import { FormularioDni } from '@/components/identidad/FormularioDni'
import { BloquePerfil } from './BloquePerfil'
import styles from './BloquesPerfil.module.css'
import propias from './IdentidadBloque.module.css'

/** Ancla del bloque: la usan los avisos que mandan a acreditar la identidad. */
export const ANCLA_IDENTIDAD = 'identidad'

/** Props de {@link IdentidadBloque}. */
interface IdentidadBloqueProps {
  perfil: PerfilUsuario
  identidad: IdentidadUsuario
  /** Se envió el DNI: el perfil con la identidad nueva ("En revisión"). */
  onActualizado: (perfil: PerfilUsuario) => void
  /** Hay fotos elegidas sin enviar (aviso al salir, como los otros bloques). */
  onCambiosSinGuardar: (hayCambios: boolean) => void
}

/** Los datos del perfil que pide US-45 antes de enviar, con el nombre que ve el usuario. */
function datosFaltantes(perfil: PerfilUsuario): string[] {
  const faltan: string[] = []
  if (!perfil.nombre.trim()) faltan.push('nombre')
  if (!perfil.apellido.trim()) faltan.push('apellido')
  if (!perfil.dni) faltan.push('DNI')
  if (!perfil.fechaNacimiento) faltan.push('fecha de nacimiento')
  return faltan
}

/** "nombre, DNI y fecha de nacimiento". */
function enumerar(items: string[]): string {
  return items.length <= 1 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`
}

/** Fecha y hora ISO → "dd/mm/aaaa". */
function dia(fechaIso: string | null): string | null {
  return fechaIso ? fechaParaMostrar(fechaIso.slice(0, 10)) : null
}

// ─── Bloque ─────────────────────────────────────────────────────────────

/** Estado de la identidad y carga del DNI. */
export function IdentidadBloque({ perfil, identidad, onActualizado, onCambiosSinGuardar }: IdentidadBloqueProps) {
  // ─── Estado local ───────────────────────────────────────────────────
  const [exito, setExito] = useState(false)
  // Mensaje del 409 cuando la identidad cambió desde otra pestaña (se muestra con el estado nuevo).
  const [avisoCambio, setAvisoCambio] = useState<string | null>(null)

  const faltan = useMemo(() => datosFaltantes(perfil), [perfil])
  const puedeCargar = identidad.estado === 'sin_acreditar' || identidad.estado === 'rechazada'

  // ─── Handlers ───────────────────────────────────────────────────────

  function enviado(nueva: IdentidadUsuario): void {
    setAvisoCambio(null)
    setExito(true)
    onActualizado({ ...perfil, identidad: nueva })
  }

  /**
   * 409 `IDENTIDAD_EN_REVISION` / `IDENTIDAD_YA_ACREDITADA`: la identidad cambió desde otra pestaña.
   * Se muestra el mensaje y se vuelve a pedir el perfil para mostrar el estado actual. Si falla, queda
   * el mensaje: alcanza con recargar la página.
   */
  async function refrescarEstado(mensaje: string): Promise<void> {
    setAvisoCambio(mensaje)
    try {
      onActualizado(await getMiPerfil())
    } catch {
      // Sin red o sesión vencida: se mantiene lo que se ve.
    }
  }

  // ─── Render ─────────────────────────────────────────────────────────
  const fechaEnvio = dia(identidad.fechaEnvio)
  const fechaResolucion = dia(identidad.fechaResolucion)

  return (
    <div id={ANCLA_IDENTIDAD} className={propias.ancla}>
      <BloquePerfil
        testId="perfil-identidad"
        title="Identidad"
        description="Para publicar propiedades y solicitar alquileres tenés que acreditar tu identidad con las fotos de tu DNI."
        defaultOpen={identidad.estado !== 'aprobada'}
      >
        <div className={styles.stack}>
          <div className={propias.estado}>
            <StatusTag domain="identidad" status={identidad.estado} data-testid="perfil-identidad-estado" />
          </div>

          {exito && (
            <Alert
              type="success"
              showIcon
              closable={{ 'aria-label': 'Cerrar el aviso' }}
              onClose={() => setExito(false)}
              title="Enviamos tus fotos. Tu identidad quedó en revisión."
              data-testid="perfil-identidad-exito"
            />
          )}

          {avisoCambio && (
            <Alert
              type="info"
              showIcon
              closable={{ 'aria-label': 'Cerrar el aviso' }}
              onClose={() => setAvisoCambio(null)}
              title={avisoCambio}
              data-testid="perfil-identidad-estado-cambiado"
            />
          )}

          {identidad.estado === 'aprobada' && (
            <p className={styles.hint} data-testid="perfil-identidad-acreditada">
              {fechaResolucion ? `Tu identidad está acreditada desde el ${fechaResolucion}.` : 'Tu identidad está acreditada.'} Ya podés publicar
              propiedades y solicitar alquileres. Si cambiás tu nombre, apellido, DNI o fecha de nacimiento, vas a tener que acreditarla de nuevo.
            </p>
          )}

          {identidad.estado === 'pendiente' && (
            <p className={styles.hint} data-testid="perfil-identidad-en-revision">
              {fechaEnvio ? `Enviaste las fotos de tu DNI el ${fechaEnvio}.` : 'Enviaste las fotos de tu DNI.'} Un administrador las va a
              revisar. Hasta que la apruebe no podés publicar propiedades ni solicitar alquileres; el resto de la plataforma lo podés usar
              normalmente.
            </p>
          )}

          {identidad.estado === 'rechazada' && (
            <div className={`${styles.notice} ${styles.noticeWarning}`} data-testid="perfil-identidad-rechazo">
              <span className={styles.noticeTitle}>{fechaResolucion ? `Rechazada el ${fechaResolucion}` : 'Tu identidad fue rechazada'}</span>
              <span>
                <strong>Motivo:</strong> <span data-testid="perfil-identidad-motivo">{identidad.motivoRechazo ?? 'Sin motivo informado.'}</span>
              </span>
              <span>Corregí lo que haga falta y volvé a cargar las dos fotos: reemplazan a las anteriores.</span>
            </div>
          )}

          {identidad.estado === 'sin_acreditar' && (
            <p className={styles.hint} data-testid="perfil-identidad-sin-acreditar">
              Cargá una foto del frente y otra del dorso de tu DNI. Un administrador las compara con tus datos personales.
            </p>
          )}

          {puedeCargar && (
            <>
              {faltan.length > 0 && (
                <div className={`${styles.notice} ${styles.noticeWarning}`} data-testid="perfil-identidad-perfil-incompleto">
                  <span className={styles.noticeTitle}>Completá tus datos personales</span>
                  <span>Antes de enviar las fotos, cargá tu {enumerar(faltan)} en Datos personales.</span>
                </div>
              )}

              <FormularioDni
                testIdPrefix="perfil-identidad"
                textoEnviar={identidad.estado === 'rechazada' ? 'Volver a enviar' : 'Enviar a revisión'}
                bloqueado={faltan.length > 0}
                onEnviado={enviado}
                onEstadoCambiado={(mensaje) => void refrescarEstado(mensaje)}
                onCambiosSinGuardar={onCambiosSinGuardar}
              />
            </>
          )}
        </div>
      </BloquePerfil>
    </div>
  )
}
