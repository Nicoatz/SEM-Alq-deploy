/**
 * UbicacionMapa.tsx — el mapa de la sección "Ubicación" del detalle de
 * propiedad (`/propiedad/[id]`): un Google Maps embebido (iframe, sin API
 * key) y el link "Ver ubicación en Google Maps" que abre la misma búsqueda.
 *
 * Cubre: US-41 Consultar detalle de propiedad (numeración de Jira): la
 * dirección con altura, con o sin sesión (desde el 10/12 no hay aproximada).
 * Datos: los recibe por props de `PropiedadDetalle` (`address`,
 * `neighborhoodName`, `city`, `province`).
 * Quién lo usa: `DetallePropiedad.tsx`.
 *
 * NOTA: el mapa nunca muestra más que el texto de la pantalla. La búsqueda
 * se arma con `address` sin piso ni depto, más barrio, ciudad y provincia.
 * NOTA: el barrio entra siempre que exista, porque desambigua calles que se
 * repiten en la provincia: sin barrio, "Laprida 340, Córdoba" cae en otra
 * localidad a ~17 km del centro. La ciudad va como "Córdoba Capital" (no
 * "Córdoba"): sin eso, "General Paz" lleva a Google a la avenida de Buenos
 * Aires. Medido en las 72 búsquedas del elenco y de la rama real (con y sin
 * sesión), noviembre 2026.
 * NOTA: el mapa depende de que el barrio cargado coincida con la calle. Si
 * no coincide, Google se aleja de la cuadra: el inmueble 9 de la base
 * (Laprida 450, cargado en Güemes; Google lo ubica en Nueva Córdoba) queda
 * con zoom 13–14 en vez de 15.
 * TODO(backend): que el back mande lat/lng del inmueble y el mapa use
 * coordenadas (`?q=<lat>,<lng>`) en lugar de texto: así no depende de cómo
 * Google interprete la dirección ni de que el barrio esté bien cargado.
 * NOTA: es el embed público de Google (`?output=embed`), sin API key ni
 * dependencias. Si algún día se define una Content-Security-Policy, tiene que
 * permitir `frame-src https://www.google.com`.
 */
import { EnvironmentOutlined } from '@ant-design/icons'
import styles from './UbicacionMapa.module.css'

/** Props de {@link UbicacionMapa}. */
export interface UbicacionMapaProps {
  /** Dirección que muestra la pantalla ("Rondeau 480, PB"). */
  address: string
  neighborhoodName: string
  city: string
  province: string
}

// ─── Texto de búsqueda ───

/**
 * La calle y altura que se le pasa a Google, sin piso ni depto ("Obispo Trejo
 * 1250, 7° B" → "Obispo Trejo 1250"): Google no los entiende y no suman ubicación.
 */
function calleParaBusqueda(address: string): string {
  return address.trim().split(',')[0]?.trim() ?? ''
}

/**
 * Ciudad para el texto de búsqueda. La capital de Córdoba ("Córdoba" o
 * "Córdoba Capital", según de dónde venga el dato) se busca como "Córdoba
 * Capital" para acotar a la ciudad (ver la NOTA del encabezado). Cualquier
 * otra ciudad va tal cual. Lo que se muestra no cambia.
 */
function ciudadParaBusqueda(city: string, province: string): string {
  const ciudad = city.trim()
  const esCapitalCordobesa = /^córdoba(\s+capital)?$/i.test(ciudad) && /^córdoba$/i.test(province.trim())
  return esCapitalCordobesa ? 'Córdoba Capital' : ciudad
}

/**
 * "Rondeau 400, Nueva Córdoba, Córdoba Capital, Córdoba, Argentina". Sin
 * dirección, barrio + ciudad ("Güemes, Córdoba Capital, Córdoba,
 * Argentina"). El iframe y el link usan este mismo texto.
 */
export function textoBusquedaMapa({ address, neighborhoodName, city, province }: UbicacionMapaProps): string {
  return [calleParaBusqueda(address), neighborhoodName, ciudadParaBusqueda(city, province), province, 'Argentina']
    .map((parte) => parte?.trim())
    .filter(Boolean)
    .join(', ')
}

// ─── Render ───

/** Mapa embebido de Google con el link para abrirlo en una pestaña nueva (US-41). */
export function UbicacionMapa(props: UbicacionMapaProps) {
  const busqueda = textoBusquedaMapa(props)
  const q = encodeURIComponent(busqueda)
  const zona = [calleParaBusqueda(props.address), props.neighborhoodName, props.city]
    .filter(Boolean)
    .join(', ')
  const titulo = `Ubicación: ${zona}`

  return (
    <div className={styles.root}>
      <div className={styles.frame}>
        <iframe
          className={styles.iframe}
          src={`https://www.google.com/maps?q=${q}&output=embed`}
          title={titulo}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
          style={{ border: 0 }}
          width="100%"
          height="100%"
          data-testid="detalle-propiedad-mapa"
        />
      </div>
      <a
        className={styles.link}
        href={`https://www.google.com/maps/search/?api=1&query=${q}`}
        target="_blank"
        rel="noopener noreferrer"
        data-testid="detalle-propiedad-mapa-link"
      >
        <EnvironmentOutlined aria-hidden />
        Ver ubicación en Google Maps
      </a>
    </div>
  )
}
