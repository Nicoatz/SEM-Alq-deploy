'use client'

/**
 * FormularioSolicitud.tsx — el formulario del modal "Solicitar alquiler"
 * (US-35 actualizada).
 *
 * Qué muestra (Claude Design, "Flujo de solicitudes" · 01): la propiedad, "Tus
 * datos", "Tu situación", "Garantías", el mensaje al dueño y
 * "Antes de enviar" con el check obligatorio. Los datos y las validaciones
 * salen de los criterios de la US (`lib/validation/solicitud.rules.ts`).
 * - Nombre, apellido y DNI: de solo lectura (🔒). Teléfono y email:
 *   editables, solo para esta solicitud.
 * - Garantías (SCRUM-256, 09/12): ya no se marcan. Se adjuntan PDF (hasta 10, de
 *   hasta 5 MB): al menos uno si el dueño exige alguna; si no, es opcional.
 * NOTA: el diseño dice que el teléfono y el email editados "se actualizan
 * también en el perfil"; no va (decisión del PO): quedan solo en la solicitud.
 *
 * Quién lo usa: `SolicitarAlquilerModal` (el `Form` y el envío son suyos).
 */
import Image from 'next/image'
import { Checkbox, Form, Input, InputNumber, Radio, Select, Upload, type UploadFile } from 'antd'
import { FilePdfOutlined, LockOutlined } from '@ant-design/icons'
import type { GarantiaOfrecida, PreparacionSolicitud, PropiedadDetalle } from '@rentar/shared-types'
import { MoneyAmount } from '@rentar/ui'
import { Stepper } from '@/components/alta/CamposAlta'
import { garantiasEnFrase } from '@/lib/catalogs/garantias'
import type { ValoresSolicitud } from '@/lib/solicitudes/formulario'
import {
  formatoTelefonoEnCampo,
  GARANTIA_PDF_MAX_MB,
  GARANTIAS_PDF_MAX,
  MASCOTAS_DETALLE_MAX,
  OCUPACION_OPTIONS,
  reglasAceptacion,
  reglasConvivientes,
  reglasDetalleMascotas,
  reglasEmailSolicitud,
  reglasGarantiasPdf,
  reglasIngresos,
  reglasTelefonoSolicitud,
  SOLICITUD_MENSAJE_MAX,
} from '@/lib/validation/solicitud.rules'
import { avisaPorMail } from '@/services/solicitudes.service'
import styles from './SolicitarAlquilerModal.module.css'

/** Props de {@link FormularioSolicitud}. */
interface FormularioSolicitudProps {
  propiedad: PropiedadDetalle
  /** Perfil de quien solicita (`prepararSolicitud`): nombre, apellido y DNI de solo lectura. */
  perfil: PreparacionSolicitud['perfil']
  /** Garantías que exige la propiedad (`prepararSolicitud`); vacío si no exige ninguna. */
  exigidas: readonly GarantiaOfrecida[]
  /** Nombre del dueño, si se conoce ("Nicolás Arrieta"). */
  nombreDueno: string | null
  /** Solicitudes pendientes del usuario en OTRAS propiedades (US-35); `null` mientras carga. */
  pendientesEnOtras: number | null
  deshabilitado: boolean
}

/** "1 solicitud pendiente en otra propiedad" / "3 solicitudes pendientes en otras propiedades". */
function textoPendientes(cantidad: number): string {
  return cantidad === 1 ? 'Tenés 1 solicitud pendiente en otra propiedad.' : `Tenés ${cantidad} solicitudes pendientes en otras propiedades.`
}

/** Un dato del perfil que no se edita (US-35: "no el nombre, apellido ni DNI"). */
function DatoFijo({ label, valor, testId }: { label: string; valor: string; testId: string }) {
  return (
    <div className={styles.datoFijo}>
      <span className={styles.datoFijoLabel}>{label}</span>
      <span className={styles.datoFijoValor} data-testid={testId}>
        {valor}
        <LockOutlined className={styles.lock} aria-label="No se puede editar" />
      </span>
    </div>
  )
}

/** Los campos de la solicitud. */
export function FormularioSolicitud({ propiedad, perfil, exigidas, nombreDueno, pendientesEnOtras, deshabilitado }: FormularioSolicitudProps) {
  const form = Form.useFormInstance<ValoresSolicitud>()
  const mascotas = Form.useWatch('mascotas', form)
  const aptaMascotas = propiedad.characteristics.includes('mascotas')
  // US-35: "metros cuadrados (reales)" = la superficie cubierta; si no la tiene, la total (supuesto, HANDOFF §7).
  const superficie = propiedad.coveredAreaM2 > 0 ? `${propiedad.coveredAreaM2} m² cubiertos` : `${propiedad.areaM2} m² totales`
  const nombreCompleto = `${perfil.nombre} ${perfil.apellido}`.trim()

  // ─── Render ─────────────────────────────────────────────────────────
  return (
    <>
      {/* ─── La propiedad (US-35: dirección, piso, barrio, ambientes, m², mascotas, monto y foto) ─── */}
      <div className={styles.property} data-testid="solicitar-propiedad">
        {/* `unoptimized`, como en el alta: en modo mock la foto puede ser una data URL. */}
        <Image src={propiedad.imageSrc} alt="" width={96} height={72} unoptimized className={styles.propertyPhoto} />
        <div className={styles.propertyText}>
          {/* La exacta con el piso: el modal se abre solo con sesión (decisión del PO). */}
          <span className={styles.propertyAddress}>
            {propiedad.address}
            {propiedad.neighborhoodName && ` · ${propiedad.neighborhoodName}`}
          </span>
          <span className={styles.propertyMeta}>
            {propiedad.rooms} {propiedad.rooms === 1 ? 'ambiente' : 'ambientes'} · {superficie} · {aptaMascotas ? 'apto mascotas' : 'no acepta mascotas'}
          </span>
          <span className={styles.propertyPrice}>
            {propiedad.priceMonthly === null ? 'Precio a consultar' : <><MoneyAmount amount={propiedad.priceMonthly} emphasis /> / mes</>}
          </span>
        </div>
      </div>

      {/* ─── Tus datos ─── */}
      <section className={styles.bloque}>
        <h3 className={styles.bloqueTitulo}>Tus datos</h3>
        <p className={styles.help}>Vienen de tu perfil. Nombre y DNI no se editan; el teléfono y el email que pongas acá van solo en esta solicitud.</p>
        <div className={styles.grid}>
          <DatoFijo label="Nombre y apellido" valor={nombreCompleto || '—'} testId="solicitar-nombre" />
          {/* El DNI sale de `usuario.numero_documento`; una cuenta sin DNI cargado muestra "—". */}
          <DatoFijo label="DNI" valor={perfil.dni ? Number(perfil.dni).toLocaleString('es-AR') : '—'} testId="solicitar-dni" />
          {/*
           * US-35: teléfono en E.164 (10 a 15 dígitos, solo números), con el "+" visible y
           * no editable, y formato E.123 automático mientras se escribe.
           */}
          <Form.Item
            name="telefono"
            label="Teléfono"
            rules={reglasTelefonoSolicitud}
            normalize={(valor: string) => formatoTelefonoEnCampo(valor ?? '')}
            extra="Con el código de país (54 para Argentina)."
          >
            <Input prefix="+" inputMode="numeric" autoComplete="tel" disabled={deshabilitado} data-testid="solicitar-telefono" />
          </Form.Item>
          <Form.Item name="email" label="Email" rules={reglasEmailSolicitud}>
            <Input inputMode="email" autoComplete="email" disabled={deshabilitado} data-testid="solicitar-email" />
          </Form.Item>
        </div>
      </section>

      {/* ─── Tu situación ─── */}
      <section className={styles.bloque}>
        <h3 className={styles.bloqueTitulo}>Tu situación</h3>
        <p className={styles.help}>Todo opcional. Contestarlo ayuda a que el dueño te responda más rápido.</p>
        <div className={styles.grid}>
          <Form.Item name="ocupacion" label="Situación ocupacional">
            <Select options={OCUPACION_OPTIONS} disabled={deshabilitado} data-testid="solicitar-ocupacion" />
          </Form.Item>
          {/* US-35: entero, opcional y vacío por defecto; vacío o 0 = no lo informa. Solo lo ve el dueño de esta propiedad. */}
          <Form.Item name="ingresos" label="Ingresos aproximados por mes" rules={reglasIngresos} extra="Solo lo ve el dueño de esta propiedad. Dejalo vacío o poné 0 si preferís no decirlo.">
            <InputNumber<number> prefix="$" controls={false} decimalSeparator="," className={styles.full} disabled={deshabilitado} data-testid="solicitar-ingresos" />
          </Form.Item>
        </div>
        <Form.Item name="convivientes" label="¿Cuántos van a vivir ahí? (te incluye)" rules={reglasConvivientes}>
          <Stepper min={1} max={12} label="una persona" disabled={deshabilitado} data-testid="solicitar-convivientes" />
        </Form.Item>
        <Form.Item name="mascotas" label="¿Tenés mascotas?">
          <Radio.Group
            optionType="button"
            disabled={deshabilitado}
            options={[
              { value: true, label: <span data-testid="solicitar-mascotas-si">Sí</span> },
              { value: false, label: <span data-testid="solicitar-mascotas-no">No</span> },
            ]}
          />
        </Form.Item>
        {/* US-35: el detalle aparece solo si marcó que tiene mascotas. */}
        {/* La ayuda va arriba: abajo está el contador ("N / 300"). */}
        {mascotas && (
          <Form.Item
            name="detalleMascotas"
            label={
              <span className={styles.labelConAyuda}>
                Contanos de tus mascotas
                <span className={styles.labelAyuda}>
                  {aptaMascotas ? 'Esta propiedad está publicada como apta mascotas.' : 'Ojo: esta propiedad no está publicada como apta mascotas.'}
                </span>
              </span>
            }
            rules={reglasDetalleMascotas}
          >
            <Input.TextArea maxLength={MASCOTAS_DETALLE_MAX} showCount autoSize={{ minRows: 2, maxRows: 4 }} disabled={deshabilitado} data-testid="solicitar-mascotas-detalle" />
          </Form.Item>
        )}
      </section>

      {/* ─── Garantías (SCRUM-256): PDF, ya no se marcan ─── */}
      <section className={styles.bloque}>
        <h3 className={styles.bloqueTitulo}>Garantías</h3>
        {exigidas.length > 0 ? (
          <p className={styles.exigidas} data-testid="solicitar-garantias-exigidas">
            El dueño pide {garantiasEnFrase(exigidas)}. Adjuntá al menos un PDF con la garantía.
          </p>
        ) : (
          <p className={styles.help} data-testid="solicitar-garantias-opcional">
            El dueño no pide garantías. Si querés, podés adjuntar un PDF igual.
          </p>
        )}
        <p className={styles.help}>Si adjuntás más de una, contale en el mensaje cuál es cada una.</p>
        <div data-testid="solicitar-garantias-pdf">
          <Form.Item
            name="garantiasPdf"
            valuePropName="fileList"
            getValueFromEvent={(evento: { fileList: UploadFile[] } | UploadFile[]) => (Array.isArray(evento) ? evento : evento.fileList)}
            rules={reglasGarantiasPdf(exigidas)}
            className={styles.sinLabel}
          >
            <Upload.Dragger
              accept=".pdf,application/pdf"
              multiple
              maxCount={GARANTIAS_PDF_MAX}
              // Se suben recién al enviar (`enviarSolicitud`): acá solo se eligen.
              beforeUpload={() => false}
              disabled={deshabilitado}
            >
              <p className={styles.subidaTitulo}>
                <FilePdfOutlined aria-hidden="true" /> Arrastrá los PDF o tocá para elegirlos
              </p>
              <p className={styles.help}>
                Hasta {GARANTIAS_PDF_MAX} archivos PDF, de hasta {GARANTIA_PDF_MAX_MB} MB cada uno.
              </p>
            </Upload.Dragger>
          </Form.Item>
        </div>
      </section>

      {/* ─── Mensaje al dueño (US-35: hasta 600, con contador en tiempo real) ─── */}
      <section className={styles.bloque}>
        {/* La ayuda va arriba: abajo está el contador en tiempo real ("N / 600", US-35). */}
        <Form.Item
          name="mensaje"
          label={
            <span className={styles.labelConAyuda}>
              <span>
                Mensaje al dueño <span className={styles.optional}>· opcional</span>
              </span>
              <span className={styles.labelAyuda}>Lo primero que lee. Contale cuándo te querés mudar y por cuánto tiempo.</span>
            </span>
          }
        >
          <Input.TextArea
            maxLength={SOLICITUD_MENSAJE_MAX}
            showCount
            autoSize={{ minRows: 4, maxRows: 8 }}
            disabled={deshabilitado}
            placeholder={nombreDueno ? `Hola ${nombreDueno.split(' ')[0]}, …` : 'Hola, …'}
            data-testid="solicitar-mensaje"
          />
        </Form.Item>
      </section>

      {/* ─── Antes de enviar ─── */}
      <section className={styles.before}>
        <h3 className={styles.beforeTitle}>Antes de enviar</h3>
        <p className={styles.beforeText}>
          {/* Como el éxito del modal: el mail solo si existe (`avisaPorMail`, hoy solo en mock); en real el
              aviso llega a las notificaciones del dueño (`solicitud_recibida`, US-22). */}
          Enviás una solicitud {nombreDueno ? `a ${nombreDueno}` : 'al dueño'} por {propiedad.address}. Va a ver tus datos y lo que completaste acá, y le llega un
          aviso {avisaPorMail ? 'por mail' : 'en sus notificaciones'}. Podés cancelarla mientras esté pendiente.
        </p>
        {/* US-35: "se debe aceptar lo que implica el envío de la solicitud". */}
        <Form.Item name="acepto" valuePropName="checked" rules={reglasAceptacion} className={styles.sinLabel}>
          <Checkbox disabled={deshabilitado} data-testid="solicitar-acepto">
            Los datos que puse son correctos y entiendo que enviar la solicitud no reserva la propiedad.
          </Checkbox>
        </Form.Item>
        {/* US-35: cuántas pendientes tiene en otras propiedades, solo si son más de 0. */}
        {pendientesEnOtras !== null && pendientesEnOtras > 0 && (
          <p className={styles.pendientes} data-testid="solicitar-pendientes-otras">
            {textoPendientes(pendientesEnOtras)}
          </p>
        )}
      </section>
    </>
  )
}
