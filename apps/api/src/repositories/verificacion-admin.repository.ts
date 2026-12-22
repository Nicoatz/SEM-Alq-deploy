/**
 * Acceso a datos para la revisión de verificaciones por el administrador (US-46, US-47 y US-48): tablas `verificacion`,
 * `verificacion_documento`, `usuario`, `inmueble` y `foto_inmueble`, y enlaces temporales del bucket
 * privado `documentos-verificacion`.
 */
import { getSupabaseAdmin } from '../config/supabase';
import type {
  DecisionVerificacionDTO,
  EstadoIdentidadDTO,
  EstadoValidacionInmuebleDTO,
  EstadoVerificacionDTO,
  FotoPropiedadDTO,
  PersonaResumenDTO,
  SolicitanteDetalleDTO,
  TipoDocumentoVerificacionDTO,
  TipoVerificacionDTO,
} from '../dtos';
import { BUCKET_VERIFICACION } from '../services/verificacion-documento.validacion';

const COLUMNAS_VERIFICACION =
  'id, tipo, estado, id_usuario, id_inmueble, cantidad_envios, fecha_creacion, fecha_envio, motivo_rechazo, id_revisor, fecha_resolucion';

export interface VerificacionFila {
  id: number;
  tipo: TipoVerificacionDTO;
  estado: EstadoVerificacionDTO;
  id_usuario: number;
  id_inmueble: number | null;
  cantidad_envios: number;
  fecha_creacion: string;
  fecha_envio: string;
  /** Del último rechazo. Se conserva al reabrir la solicitud. */
  motivo_rechazo: string | null;
  id_revisor: number | null;
  fecha_resolucion: string | null;
}

export interface DocumentoFila {
  id: number;
  tipo: TipoDocumentoVerificacionDTO;
  storage_path: string;
  nombre_original: string;
  formato: 'jpg' | 'png' | 'pdf';
  tamano_bytes: number;
  subido_en: string;
}

export interface InmuebleResumenFila {
  id: number;
  direccion: string;
  numero: number;
  piso: string | null;
  barrio: string;
  ciudad: string;
}

export interface InmuebleDetalleFila extends InmuebleResumenFila {
  tipo: number;
  provincia: string;
  descripcion: string | null;
  m2_totales: number;
  m2_cubiertos: number;
  ambientes: number;
  dormitorios: number;
  banos: number;
  antiguedad: number | null;
  precio_publicado: number;
  estado_alquiler: string;
  fecha_disponible: string | null;
  estado_validacion: EstadoValidacionInmuebleDTO;
  estado_al_aprobar: 'publicado' | 'pausado' | null;
}

/** Respuesta de la función SQL `resolver_verificacion` (US-47 y US-48). */
export interface ResultadoResolucion {
  success: boolean;
  statusCode: number;
  message: string;
  codigo?: string;
}

export interface FiltrosListadoVerificaciones {
  tipo?: TipoVerificacionDTO;
  estado: EstadoVerificacionDTO;
}

export interface IVerificacionAdminRepository {
  contar(filtros: FiltrosListadoVerificaciones): Promise<number>;
  listar(filtros: FiltrosListadoVerificaciones, desde: number, limite: number): Promise<VerificacionFila[]>;
  findById(id: number): Promise<VerificacionFila | null>;
  findPersonas(ids: number[]): Promise<PersonaResumenDTO[]>;
  findSolicitante(idUsuario: number): Promise<SolicitanteDetalleDTO | null>;
  findInmueblesResumen(ids: number[]): Promise<InmuebleResumenFila[]>;
  findInmueble(id: number): Promise<InmuebleDetalleFila | null>;
  findTipoInmueble(id: number): Promise<string | null>;
  findFotosInmueble(idInmueble: number): Promise<FotoPropiedadDTO[]>;
  findDocumentos(idVerificacion: number): Promise<DocumentoFila[]>;
  /** Enlace temporal por ruta. */
  crearUrlsDescarga(paths: string[], segundos: number): Promise<Map<string, string>>;
  /** Aprueba o rechaza una pendiente, de identidad (US-47) o de propiedad (US-48), de forma atómica. */
  resolver(
    id: number,
    idRevisor: number,
    decision: DecisionVerificacionDTO,
    motivo: string | null
  ): Promise<ResultadoResolucion>;
}

export class VerificacionAdminRepository implements IVerificacionAdminRepository {
  async contar(filtros: FiltrosListadoVerificaciones): Promise<number> {
    let consulta = getSupabaseAdmin()
      .from('verificacion')
      .select('id', { count: 'exact', head: true })
      .eq('estado', filtros.estado);
    if (filtros.tipo) consulta = consulta.eq('tipo', filtros.tipo);

    const { count, error } = await consulta;
    if (error) throw error;
    return count ?? 0;
  }

  /**
   * Pendientes: de la más antigua a la más reciente (por último envío). Resueltas: de la más reciente a la
   * más antigua (por resolución). El `id` desempata para que ninguna se repita entre páginas.
   */
  async listar(
    filtros: FiltrosListadoVerificaciones,
    desde: number,
    limite: number
  ): Promise<VerificacionFila[]> {
    let consulta = getSupabaseAdmin()
      .from('verificacion')
      .select(COLUMNAS_VERIFICACION)
      .eq('estado', filtros.estado);
    if (filtros.tipo) consulta = consulta.eq('tipo', filtros.tipo);

    const ascendente = filtros.estado === 'pendiente';
    const { data, error } = await consulta
      .order(ascendente ? 'fecha_envio' : 'fecha_resolucion', { ascending: ascendente })
      .order('id', { ascending: ascendente })
      .range(desde, desde + limite - 1);

    if (error) throw error;
    return (data ?? []) as VerificacionFila[];
  }

  async findById(id: number): Promise<VerificacionFila | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('verificacion')
      .select(COLUMNAS_VERIFICACION)
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data as VerificacionFila | null;
  }

  async findPersonas(ids: number[]): Promise<PersonaResumenDTO[]> {
    if (ids.length === 0) return [];
    const { data, error } = await getSupabaseAdmin()
      .from('usuario')
      .select('id, nombre, apellido')
      .in('id', ids);

    if (error) throw error;
    return (data ?? []) as PersonaResumenDTO[];
  }

  async findSolicitante(idUsuario: number): Promise<SolicitanteDetalleDTO | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('usuario')
      .select('id, nombre, apellido, numero_documento, fecha_nacimiento, email, estado_verificacion')
      .eq('id', idUsuario)
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;
    const { estado_verificacion, ...persona } = data as Omit<SolicitanteDetalleDTO, 'estado_identidad'> & {
      estado_verificacion: EstadoIdentidadDTO;
    };
    return { ...persona, estado_identidad: estado_verificacion };
  }

  async findInmueblesResumen(ids: number[]): Promise<InmuebleResumenFila[]> {
    if (ids.length === 0) return [];
    const { data, error } = await getSupabaseAdmin()
      .from('inmueble')
      .select('id, direccion, numero, piso, barrio, ciudad')
      .in('id', ids);

    if (error) throw error;
    return (data ?? []) as InmuebleResumenFila[];
  }

  async findInmueble(id: number): Promise<InmuebleDetalleFila | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('inmueble')
      .select(
        'id, tipo, provincia, ciudad, barrio, direccion, numero, piso, descripcion, m2_totales, m2_cubiertos, ambientes, dormitorios, banos, antiguedad, precio_publicado, estado_alquiler, fecha_disponible, estado_validacion, estado_al_aprobar'
      )
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data as InmuebleDetalleFila | null;
  }

  async findTipoInmueble(id: number): Promise<string | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('tipo_inmueble')
      .select('descripcion')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;
    return data?.descripcion ?? null;
  }

  async findFotosInmueble(idInmueble: number): Promise<FotoPropiedadDTO[]> {
    const { data, error } = await getSupabaseAdmin()
      .from('foto_inmueble')
      .select('url, es_principal, orden')
      .eq('id_inmueble', idInmueble)
      .order('orden');

    if (error) throw error;
    return (data ?? []) as FotoPropiedadDTO[];
  }

  async findDocumentos(idVerificacion: number): Promise<DocumentoFila[]> {
    const { data, error } = await getSupabaseAdmin()
      .from('verificacion_documento')
      .select('id, tipo, storage_path, nombre_original, formato, tamano_bytes, subido_en')
      .eq('id_verificacion', idVerificacion)
      .order('id');

    if (error) throw error;
    return (data ?? []) as DocumentoFila[];
  }

  async crearUrlsDescarga(paths: string[], segundos: number): Promise<Map<string, string>> {
    if (paths.length === 0) return new Map();
    const { data, error } = await getSupabaseAdmin()
      .storage.from(BUCKET_VERIFICACION)
      .createSignedUrls(paths, segundos);

    if (error || !data) throw error ?? new Error('No se pudieron crear los enlaces de los documentos.');

    const urls = new Map<string, string>();
    for (const item of data) {
      if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
    }
    return urls;
  }

  async resolver(
    id: number,
    idRevisor: number,
    decision: DecisionVerificacionDTO,
    motivo: string | null
  ): Promise<ResultadoResolucion> {
    const { data, error } = await getSupabaseAdmin().rpc('resolver_verificacion', {
      p_id_verificacion: id,
      p_id_revisor: idRevisor,
      p_decision: decision,
      p_motivo: motivo,
    });

    if (error) throw error;
    return data as ResultadoResolucion;
  }
}

export const verificacionAdminRepository = new VerificacionAdminRepository();
