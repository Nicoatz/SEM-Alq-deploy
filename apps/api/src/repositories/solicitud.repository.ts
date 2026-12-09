import type {
  EstadoSolicitudDTO,
  SituacionOcupacionalDTO,
  SolicitudDTO,
  SolicitudResponse,
  TipoGarantiaDTO,
  TipoGarantiaItemDTO,
  GarantiaCodigo,
  GarantiaPdfResponse,
  FiltrosMisSolicitudesDTO
} from '../dtos';

import { getSupabaseAdmin } from '../config/supabase';
import {
  BUCKET_GARANTIAS_SOLICITUD,
  MAX_GARANTIA_PDF_BYTES,
} from '../services/garantia-pdf.validacion';
import {
  FilaGarantiaPdf,
  firmarUrlsGarantiasPdf,
  getGarantiasExigidasByInmuebleId,
} from './garantia.helper';

export interface GarantiaPdfCreateMetadata {
  storage_path: string;
  nombre_original: string;
  tamano_bytes: number;
  formato: string;
  sha256: string;
}

export type ArchivoGarantiaDescargado =
  | { estado: 'ok'; archivo: Buffer }
  | { estado: 'no_encontrado' }
  | { estado: 'demasiado_grande' };

export type CreateSolicitudEntity = Omit<
  SolicitudDTO,
  'id' | 'fecha_creacion' | 'fecha_actualizacion'
>;

/** Respuesta de las funciones SQL de solicitudes: la regla que no se cumple viene con su status. */
export type ResultadoSolicitud =
  | { success: true; statusCode: number }
  | { success: false; statusCode: number; message: string; codigo?: string };

export type ResultadoAlta =
  | { success: true; statusCode: number; id: number }
  | Extract<ResultadoSolicitud, { success: false }>;

export interface ISolicitudRepository {
  findById(id: number): Promise<SolicitudDTO | null>;
  findByInmuebleId(idInmueble: number): Promise<SolicitudDTO[]>;
  findActiveByInmuebleAndLocatario(
    idInmueble: number,
    idLocatario: number
  ): Promise<SolicitudDTO | null>;
  findSolicitudesPendientesByLocatario(idLocatario: number): Promise<SolicitudDTO[]>;
  findByLocatarioId(
    idLocatario: number,
    filtros?: FiltrosMisSolicitudesDTO
  ): Promise<SolicitudResponse[]>;
  findByLocadorId(
    idLocador: number,
    filtros?: FiltrosMisSolicitudesDTO
  ): Promise<SolicitudResponse[]>;
  aceptar(idSolicitud: number, idLocador: number): Promise<ResultadoSolicitud>;
  updateEstado(
    idSolicitud: number,
    idLocador: number,
    idEstadoSolicitud: number,
    mensajeRechazo?: string | null
  ): Promise<SolicitudResponse | null>;
  cancelarPorLocatario(
    idSolicitud: number,
    idLocatario: number
  ): Promise<SolicitudResponse | null>;
  create(
    data: CreateSolicitudEntity,
    garantiaIds: number[],
    garantiasPdf?: GarantiaPdfCreateMetadata[]
  ): Promise<ResultadoAlta>;
  getGarantiasExigidasByInmuebleId(idInmueble: number): Promise<TipoGarantiaItemDTO[]>;
  getGarantiasPdfBySolicitudId(idSolicitud: number): Promise<GarantiaPdfResponse[]>;
  crearUrlSubidaGarantiaPdf(path: string): Promise<{ path: string; token: string; url_firmada: string }>;
  descargarGarantiaPdf(path: string): Promise<ArchivoGarantiaDescargado>;
  eliminarGarantiasPdf(paths: string[]): Promise<void>;
  findGarantiasByIds(garantiaIds: number[]): Promise<TipoGarantiaDTO[]>;
  findGarantiasByNames(names: string[]): Promise<TipoGarantiaDTO[]>;
  getGarantiasBySolicitudId(idSolicitud: number): Promise<TipoGarantiaDTO[]>;
  getEstadoById(idEstadoSolicitud: number): Promise<EstadoSolicitudDTO | null>;
  getSituacionById(idSituacionOcupacional: number): Promise<SituacionOcupacionalDTO | null>;
  getSituacionByNombre(nombre: string): Promise<SituacionOcupacionalDTO | null>;
  getSituaciones(): Promise<SituacionOcupacionalDTO[]>;
  getGarantias(soloActivas?: boolean): Promise<TipoGarantiaDTO[]>;
  findByIdWithRelations(id: number): Promise<SolicitudResponse | null>;
}

export class SolicitudRepository implements ISolicitudRepository {
  async findById(id: number): Promise<SolicitudDTO | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('solicitud')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (error) throw error;

    return (data as SolicitudDTO | null) ?? null;
  }

  async findByInmuebleId(idInmueble: number): Promise<SolicitudDTO[]> {
    const { data, error } = await getSupabaseAdmin()
      .from('solicitud')
      .select('*')
      .eq('id_inmueble', idInmueble)
      .order('fecha_creacion', { ascending: false });

    if (error) throw error;

    return (data ?? []) as SolicitudDTO[];
  }

  async findActiveByInmuebleAndLocatario(
    idInmueble: number,
    idLocatario: number
  ): Promise<SolicitudDTO | null> {
    const supabase = getSupabaseAdmin();

    const { data, error } = await supabase
      .from('solicitud')
      .select('*')
      .eq('id_inmueble', idInmueble)
      .eq('id_locatario', idLocatario)
      .neq('id_estado_solicitud', 3)
      .neq('id_estado_solicitud', 4)
      .order('fecha_creacion', { ascending: false });

    if (error) throw error;

    const candidatas = (data as SolicitudDTO[] | null) ?? [];
    if (candidatas.length === 0) return null;

    // Una aceptada cuyo contrato ya finalizó (estado 3) es un alquiler anterior: no impide volver
    // a postularse a la misma propiedad (igual que hace `aceptar_solicitud`).
    const { data: finalizados, error: errorContratos } = await supabase
      .from('contrato')
      .select('id_solicitud')
      .in('id_solicitud', candidatas.map(solicitud => solicitud.id))
      .eq('estado', 3);

    if (errorContratos) throw errorContratos;

    const finalizadas = new Set((finalizados ?? []).map(contrato => contrato.id_solicitud));

    // NOTA: si quedaron duplicadas viejas, alcanza con una.
    return candidatas.find(solicitud => !finalizadas.has(solicitud.id)) ?? null;
  }

  async findSolicitudesPendientesByLocatario(idLocatario: number): Promise<SolicitudDTO[]> {
    const { data, error } = await getSupabaseAdmin()
      .from('solicitud')
      .select('*')
      .eq('id_locatario', idLocatario)
      .in('id_estado_solicitud', [1, 2])
      .order('fecha_creacion', { ascending: false });

    if (error) throw error;

    return (data ?? []) as SolicitudDTO[];
  }

  async findByLocatarioId(
    idLocatario: number,
    filtros: FiltrosMisSolicitudesDTO = {}
  ): Promise<SolicitudResponse[]> {
    let query = getSupabaseAdmin()
      .from('solicitud')
      .select('id, id_estado_solicitud')
      .eq('id_locatario', idLocatario)
      .neq('id_estado_solicitud', 4)
      .order('fecha_creacion', { ascending: false });

    if (filtros.inmueble !== undefined) {
      query = query.eq('id_inmueble', filtros.inmueble);
    }

    if (filtros.estado) {
      const estados: Record<NonNullable<FiltrosMisSolicitudesDTO['estado']>, number> = {
        pendiente: 1,
        aceptada: 2,
        rechazada: 3,
        cancelada: 4
      };
      query = query.eq('id_estado_solicitud', estados[filtros.estado]);
    }

    const { data, error } = await query;

    if (error) throw error;

    const respuestas = await Promise.all(
      (data ?? []).map(row => this.findByIdWithRelations(row.id))
    );

    return respuestas.filter(
      (respuesta): respuesta is SolicitudResponse => respuesta !== null
    );
  }

  async findByLocadorId(
    idLocador: number,
    filtros: FiltrosMisSolicitudesDTO = {}
  ): Promise<SolicitudResponse[]> {
    let query = getSupabaseAdmin()
      .from('solicitud')
      .select('id, id_estado_solicitud')
      .eq('id_locador', idLocador)
      .neq('id_estado_solicitud', 4)
      .order('fecha_creacion', { ascending: false });

    if (filtros.inmueble !== undefined) {
      query = query.eq('id_inmueble', filtros.inmueble);
    }

    if (filtros.estado) {
      const estados: Record<NonNullable<FiltrosMisSolicitudesDTO['estado']>, number> = {
        pendiente: 1,
        aceptada: 2,
        rechazada: 3,
        cancelada: 4
      };
      query = query.eq('id_estado_solicitud', estados[filtros.estado]);
    }

    const { data, error } = await query;

    if (error) throw error;

    const respuestas = await Promise.all(
      (data ?? []).map(row => this.findByIdWithRelations(row.id))
    );

    return respuestas.filter(
      (respuesta): respuesta is SolicitudResponse => respuesta !== null
    );
  }

  /**
   * Acepta una pendiente. La regla de una sola aceptada en curso por propiedad se controla en la
   * función SQL, con la propiedad bloqueada, para que dos aceptaciones simultáneas no pasen.
   */
  async aceptar(idSolicitud: number, idLocador: number): Promise<ResultadoSolicitud> {
    const { data, error } = await getSupabaseAdmin().rpc('aceptar_solicitud', {
      p_id_solicitud: idSolicitud,
      p_id_locador: idLocador
    });

    if (error) throw error;

    return data as ResultadoSolicitud;
  }

  async updateEstado(
    idSolicitud: number,
    idLocador: number,
    idEstadoSolicitud: number,
    mensajeRechazo: string | null = null
  ): Promise<SolicitudResponse | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('solicitud')
      .update({
        id_estado_solicitud: idEstadoSolicitud,
        mensaje_rechazo: mensajeRechazo,
        fecha_respuesta: new Date().toISOString()
      })
      .eq('id', idSolicitud)
      .eq('id_locador', idLocador)
      .eq('id_estado_solicitud', 1)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    return this.findByIdWithRelations(data.id);
  }

  async cancelarPorLocatario(
    idSolicitud: number,
    idLocatario: number
  ): Promise<SolicitudResponse | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('solicitud')
      .update({
        id_estado_solicitud: 4,
        fecha_respuesta: new Date().toISOString()
      })
      .eq('id', idSolicitud)
      .eq('id_locatario', idLocatario)
      .eq('id_estado_solicitud', 1)
      .select('id')
      .maybeSingle();

    if (error) throw error;
    if (!data) return null;

    return this.findByIdWithRelations(data.id);
  }

  /** Guarda la solicitud y sus PDFs de garantía juntos: o se guarda todo o nada. */
  async create(
    data: CreateSolicitudEntity,
    garantiaIds: number[],
    garantiasPdf: GarantiaPdfCreateMetadata[] = []
  ): Promise<ResultadoAlta> {
    const { data: resultado, error } = await getSupabaseAdmin().rpc('crear_solicitud_con_garantias_pdf', {
      p_data: data,
      p_garantias: garantiaIds,
      p_garantias_pdf: garantiasPdf
    });

    if (error) throw error;

    return resultado as ResultadoAlta;
  }

  async getGarantiasExigidasByInmuebleId(idInmueble: number): Promise<TipoGarantiaItemDTO[]> {
    return getGarantiasExigidasByInmuebleId(idInmueble);
  }

  async getGarantiasPdfBySolicitudId(idSolicitud: number): Promise<GarantiaPdfResponse[]> {
    const { data, error } = await getSupabaseAdmin()
      .from('solicitud_garantia_pdf')
      .select('id, storage_path, nombre_original, tamano_bytes, subido_en')
      .eq('id_solicitud', idSolicitud)
      .order('id', { ascending: true });

    if (error) throw error;
    return firmarUrlsGarantiasPdf((data ?? []) as FilaGarantiaPdf[]);
  }

  async crearUrlSubidaGarantiaPdf(
    path: string
  ): Promise<{ path: string; token: string; url_firmada: string }> {
    const { data, error } = await getSupabaseAdmin()
      .storage.from(BUCKET_GARANTIAS_SOLICITUD)
      .createSignedUploadUrl(path);
    if (error || !data) throw error ?? new Error('No se pudo crear la URL de subida.');
    return { path: data.path, token: data.token, url_firmada: data.signedUrl };
  }

  async descargarGarantiaPdf(path: string): Promise<ArchivoGarantiaDescargado> {
    const { data, error } = await getSupabaseAdmin()
      .storage.from(BUCKET_GARANTIAS_SOLICITUD)
      .download(path);
    if (error || !data) return { estado: 'no_encontrado' };
    if (data.size > MAX_GARANTIA_PDF_BYTES) return { estado: 'demasiado_grande' };
    return { estado: 'ok', archivo: Buffer.from(await data.arrayBuffer()) };
  }

  async eliminarGarantiasPdf(paths: string[]): Promise<void> {
    if (paths.length === 0) return;
    try {
      await getSupabaseAdmin().storage.from(BUCKET_GARANTIAS_SOLICITUD).remove(paths);
    } catch (error) {
      console.error('[solicitudes] No se pudieron borrar los PDFs de garantía de Storage:', error);
    }
  }

  async findGarantiasByIds(garantiaIds: number[]): Promise<TipoGarantiaDTO[]> {
    if (!garantiaIds.length) {
      return [];
    }

    const { data, error } = await getSupabaseAdmin()
      .from('tipo_garantia')
      .select('*')
      .in('id', garantiaIds);

    if (error) throw error;

    return (data ?? []) as TipoGarantiaDTO[];
  }

  async findGarantiasByNames(names: string[]): Promise<TipoGarantiaDTO[]> {
    if (!names.length) {
      return [];
    }

    const { data, error } = await getSupabaseAdmin()
      .from('tipo_garantia')
      .select('*')
      .in('nombre', names);

    if (error) throw error;

    return (data ?? []) as TipoGarantiaDTO[];
  }

  async getGarantiasBySolicitudId(idSolicitud: number): Promise<TipoGarantiaDTO[]> {
    const { data, error } = await getSupabaseAdmin()
      .from('solicitud_x_garantia')
      .select('tipo_garantia (id, codigo, nombre)')
      .eq('id_solicitud', idSolicitud);

    if (error) throw error;

    return (data ?? [])
      .map((row: any) => row.tipo_garantia)
      .filter(Boolean) as TipoGarantiaDTO[];
  }

  async getEstadoById(idEstadoSolicitud: number): Promise<EstadoSolicitudDTO | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('estado_solicitud')
      .select('*')
      .eq('id', idEstadoSolicitud)
      .maybeSingle();

    if (error) throw error;

    return (data as EstadoSolicitudDTO | null) ?? null;
  }

  async getSituacionById(idSituacionOcupacional: number): Promise<SituacionOcupacionalDTO | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('situacion_ocupacional')
      .select('*')
      .eq('id', idSituacionOcupacional)
      .maybeSingle();

    if (error) throw error;

    return (data as SituacionOcupacionalDTO | null) ?? null;
  }

  async getSituacionByNombre(nombre: string): Promise<SituacionOcupacionalDTO | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('situacion_ocupacional')
      .select('*')
      .eq('nombre', nombre)
      .maybeSingle();

    if (error) throw error;

    return (data as SituacionOcupacionalDTO | null) ?? null;
  }

  async getSituaciones(): Promise<SituacionOcupacionalDTO[]> {
    const { data, error } = await getSupabaseAdmin()
      .from('situacion_ocupacional')
      .select('id, nombre')
      .order('id');

    if (error) throw error;

    return (data ?? []) as SituacionOcupacionalDTO[];
  }

  async getGarantias(soloActivas = true): Promise<TipoGarantiaDTO[]> {
    let query = getSupabaseAdmin()
      .from('tipo_garantia')
      .select('id, codigo, nombre, activo')
      .order('id');

    if (soloActivas) {
      query = query.eq('activo', true);
    }

    const { data, error } = await query;

    if (error) throw error;

    return (data ?? []) as TipoGarantiaDTO[];
  }

  async findByIdWithRelations(id: number): Promise<SolicitudResponse | null> {
    const solicitud = await this.findById(id);

    if (!solicitud) {
      return null;
    }

    const [estado, situacion, garantias, garantiasPdf, inmueble, fotos, postulante] = await Promise.all([
      this.getEstadoById(solicitud.id_estado_solicitud),
      this.getSituacionById(solicitud.id_situacion_ocupacional),
      this.getGarantiasBySolicitudId(id),
      this.getGarantiasPdfBySolicitudId(id),
      getSupabaseAdmin()
        .from('inmueble')
        .select('id, direccion, numero, piso, barrio')
        .eq('id', solicitud.id_inmueble)
        .maybeSingle(),
      getSupabaseAdmin()
        .from('foto_inmueble')
        .select('url, es_principal, orden')
        .eq('id_inmueble', solicitud.id_inmueble)
        .order('orden'),
      getSupabaseAdmin()
        .from('usuario')
        .select('id, nombre, apellido, numero_documento')
        .eq('id', solicitud.id_locatario)
        .maybeSingle()
    ]);

    if (!estado || !situacion || inmueble.error || fotos.error || postulante.error || !inmueble.data || !postulante.data) {
      return null;
    }

    const ocupaciones: Record<string, NonNullable<SolicitudResponse['legajo']>['ocupacion']> = {
      '-': 'sin_informar',
      'relación de dependencia': 'relacion_dependencia',
      monotributista: 'monotributista',
      autónoma: 'autonoma',
      estudiante: 'estudiante',
      jubilada: 'jubilada'
    };
    const garantiasPorNombre: Record<string, GarantiaCodigo> = {
      'garantía propietaria': 'propietaria',
      'seguro de caución': 'caucion',
      'garante con recibo de sueldo': 'recibo_sueldo',
      otra: 'otra'
    };
    const fotoPrincipal = (fotos.data ?? []).find(foto => foto.es_principal)?.url
      ?? fotos.data?.[0]?.url
      ?? null;

    return {
      id: solicitud.id,
      estado: estado.nombre,
      mensaje: solicitud.mensaje ?? null,
      mensaje_rechazo: solicitud.mensaje_rechazo ?? null,
      fecha_creacion: solicitud.fecha_creacion,
      fecha_respuesta: solicitud.fecha_respuesta ?? null,
      inmueble: {
        id: inmueble.data.id,
        direccion: inmueble.data.direccion,
        numero: inmueble.data.numero,
        piso: inmueble.data.piso,
        barrio: inmueble.data.barrio,
        foto_principal: fotoPrincipal
      },
      postulante: {
        id: postulante.data.id,
        nombre: postulante.data.nombre,
        apellido: postulante.data.apellido,
        dni: postulante.data.numero_documento,
        telefono: solicitud.telefono,
        email: solicitud.email
      },
      legajo: {
        ocupacion: ocupaciones[situacion.nombre] ?? 'sin_informar',
        ingresos: solicitud.ingresos_aprox,
        convivientes: solicitud.cantidad_personas,
        mascotas: solicitud.posee_mascotas,
        detalle_mascotas: solicitud.detalles_mascotas ?? null,
        garantias: garantias
          .map(garantia => garantia.codigo ?? garantiasPorNombre[garantia.nombre.toLowerCase()])
          .filter((garantia): garantia is GarantiaCodigo => Boolean(garantia))
      },
      garantias_pdf: garantiasPdf
    };
  }
}

export const solicitudRepository = new SolicitudRepository();
