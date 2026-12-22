import {
  InmuebleDTO,
  FotoInmuebleDTO,
  CreateFotoDTO,
  InmuebleXTagDTO,
  TagInmuebleDTO,
  FiltrosMisAlquileresDTO,
  CreateInmuebleCompletoDTO,
  FiltrosInmueblesDisponiblesDTO,
  InmueblesDisponiblesResultadoDTO,
  UpdateInmuebleDTO,
  MisAlquileresDTO,
  PeriodoPagoDTO,
  ResumenMisAlquileresLocadorDTO,
  TipoGarantiaItemDTO,
  InmuebleConValidacionDTO,
} from '../dtos';
import { getSupabaseAdmin } from '../config/supabase';
import type { DocumentoVerificacion } from './verificacion.repository';
import { fetchAllPages } from './cobro-consulta.repository';
import { getGarantiasExigidasByInmuebleId } from './garantia.helper';

export interface InmuebleDisponibleRepositoryDTO extends InmuebleDTO {
  tipo_inmueble?: { id: number; descripcion: string } | null;
  contrato?: {
    monto_alquiler: number;
    expensas: number;
    indice_aumento: number | null;
    tipo_indice?: { id: number; descripcion: string } | null;
  }[];
  foto_inmueble?: { url: string; es_principal: boolean; orden: number }[];
  inmueble_x_tag?: { tags_inmueble: { id: number; descripcion: string } | null }[];
  inmueble_x_garantia?: { tipo_garantia: TipoGarantiaItemDTO | null }[];
}

/** Respuesta de la función SQL `registrar_propiedad_en_revision` (US-01). */
export interface ResultadoRegistroPropiedad {
  success: boolean;
  statusCode: number;
  message: string;
  codigo?: string;
  /** Solo si `success`: la propiedad creada, pendiente y pausada. */
  inmueble?: InmuebleConValidacionDTO;
}

/** Respuesta de la función SQL `actualizar_propiedad_con_revision` (US-03). */
export interface ResultadoActualizacionPropiedad {
  success: boolean;
  statusCode: number;
  message: string;
  /** `PROPIEDAD_EN_REVISION`, `IDENTIDAD_NO_VERIFICADA` o `TITULARIDAD_REQUERIDA`. */
  codigo?: string;
  /** Solo si `success`: la propiedad modificada (pendiente si volvió a revisión). */
  inmueble?: InmuebleConValidacionDTO;
  /** Documentos de titularidad reemplazados: hay que borrar sus archivos de Storage. */
  rutas_reemplazadas?: string[];
}

/** Respuesta de la función SQL `cambiar_estado_publicacion` (US-03, con los códigos de US-01). */
export interface ResultadoCambioPublicacion {
  success: boolean;
  statusCode: number;
  message: string;
  /** `PROPIEDAD_EN_REVISION` o `PROPIEDAD_RECHAZADA` (US-01). */
  codigo?: string;
}

/** Respuesta de la función SQL `eliminar_inmueble_logico` (US-04). */
export interface ResultadoEliminacion {
  success: boolean;
  statusCode: number;
  message: string;
  /** `PROPIEDAD_EN_REVISION`: no se elimina mientras el administrador no la resuelve (US-04 y US-48). */
  codigo?: string;
}

export interface IInmuebleRepository {
  findById(id: number): Promise<InmuebleDTO | null>;
  findByLocadorId(locadorId: number, filtros?: FiltrosMisAlquileresDTO): Promise<InmuebleDTO[]>;
  getResumenMisAlquileres(locadorId: number): Promise<ResumenMisAlquileresLocadorDTO>;
  findBarriosByLocadorId(locadorId: number): Promise<string[]>;
  create(data: Omit<InmuebleDTO, 'id' | 'created_at'>): Promise<InmuebleDTO>;
  eliminarLogicamente(idInmueble: number, idLocador: number): Promise<ResultadoEliminacion>;
  addFotos(idInmueble: number, fotos: CreateFotoDTO[]): Promise<FotoInmuebleDTO[]>;
  getFotosByInmuebleId(idInmueble: number): Promise<FotoInmuebleDTO[]>;
  addTags(idInmueble: number, tagIds: number[]): Promise<void>;
  getTagsByInmuebleId(idInmueble: number): Promise<TagInmuebleDTO[]>;
  getGarantiasExigidasByInmuebleId(idInmueble: number): Promise<TipoGarantiaItemDTO[]>;
  poseeReclamosNoResueltos(idInmueble: number): Promise<boolean>;
  findDisponibleById(id: number): Promise<InmuebleDTO | null>;
  buscarDisponibles(filtros?: FiltrosInmueblesDisponiblesDTO): Promise<{
    items: InmuebleDisponibleRepositoryDTO[];
    total: number;
    page: number;
    limit: number;
  }>;
  registrarPropiedadCompleta(
    idLocador: number,
    data: CreateInmuebleCompletoDTO,
    documentos: DocumentoVerificacion<'titularidad'>[]
  ): Promise<ResultadoRegistroPropiedad>;
  /**
   * US-03: modifica la propiedad y, si corresponde, la vuelve a revisión (cambio de dirección o reenvío
   * después de un rechazo) con los documentos de titularidad nuevos. Sin documentos, `documentos` va vacío.
   */
  actualizarPropiedadCompleta(
    id: number,
    idLocador: number,
    data: UpdateInmuebleDTO,
    documentos: DocumentoVerificacion<'titularidad'>[]
  ): Promise<ResultadoActualizacionPropiedad>;
  cambiarEstadoPublicacion(
    id: number,
    idLocador: number,
    activa: boolean
  ): Promise<ResultadoCambioPublicacion>;
  findMisAlquileresEnriched(locadorId: number, filtros?: FiltrosMisAlquileresDTO): Promise<MisAlquileresDTO[]>;
  findPeriodosEmpezados(idsContrato: number[], hoy: string): Promise<PeriodoPagoDTO[]>;
}

export class InmuebleRepository implements IInmuebleRepository {
  /**
   * US-01: alta completa en revisión, con la función SQL `registrar_propiedad_en_revision`. En una sola
   * transacción exige la identidad acreditada, crea la propiedad pausada y pendiente, y genera la
   * solicitud de verificación con la titularidad. Los rechazos de negocio vuelven en `success: false`.
   */
  async registrarPropiedadCompleta(
    idLocador: number,
    data: CreateInmuebleCompletoDTO,
    documentos: DocumentoVerificacion<'titularidad'>[]
  ): Promise<ResultadoRegistroPropiedad> {
    const { data: resultado, error } = await getSupabaseAdmin().rpc('registrar_propiedad_en_revision', {
      p_id_locador: idLocador,
      p_data: data,
      p_documentos: documentos,
    });

    if (error) throw error;
    return resultado as ResultadoRegistroPropiedad;
  }

  async findById(id: number): Promise<InmuebleDTO | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('inmueble')
      .select('*')
      .eq('id', id)
      .eq('activo', true)
      .maybeSingle();

    if (error) throw error;

    return data as InmuebleDTO | null;
  }

  async findByLocadorId(locadorId: number, filtros?: FiltrosMisAlquileresDTO): Promise<InmuebleDTO[]> {
    
    let query = getSupabaseAdmin()
      .from('inmueble')
      .select('*')
      .eq('id_locador', locadorId)
      .eq('activo', true);

    if (filtros?.barrio) query = query.eq('barrio', filtros.barrio);
    if (filtros?.tipo !== undefined) query = query.eq('tipo', filtros.tipo);
    if (filtros?.estado) query = query.eq('estado_alquiler', filtros.estado);

    const { data, error } = await query;

    if (error) throw error;

    return data as InmuebleDTO[];
  }

  async findBarriosByLocadorId(locadorId: number): Promise<string[]> {
        
    const { data, error } = await getSupabaseAdmin()
      .from('inmueble')
      .select('barrio')
      .eq('id_locador', locadorId)
      .eq('activo', true);

    if (error) throw error;

    return [
      ...new Set(
        (data ?? [])
          .map(r => r.barrio)
          .filter(Boolean)
      )
    ].sort((a, b) => a.localeCompare(b));
  }

  async create(data: Omit<InmuebleDTO, 'id' | 'created_at'>): Promise<InmuebleDTO> {
    const { data: created, error } = await getSupabaseAdmin()
      .from('inmueble')
      .insert(data)
      .select()
      .single();

    if (error) throw error;

    return created as InmuebleDTO;
  }

  
async eliminarLogicamente(
  idInmueble: number,
  idLocador: number
): Promise<ResultadoEliminacion> {
  const { data, error } = await getSupabaseAdmin().rpc(
    'eliminar_inmueble_logico',
    {
      p_id_inmueble: idInmueble,
      p_id_locador: idLocador,
    }
  );

  if (error) {
    throw error;
  }

  return data as ResultadoEliminacion;
}

  
  /**
   * Agrega fotos al inmueble aplicando la regla de foto principal y orden
   */
  async addFotos(idInmueble: number, fotos: CreateFotoDTO[]): Promise<FotoInmuebleDTO[]> {
    if (fotos.length < 3) {
      throw new Error('Debe cargar al menos 3 fotos');
    }
    if (fotos.length > 50) {
      throw new Error('No se permiten más de 50 fotos');
    }
    const principales = fotos.filter(foto => foto.es_principal === true);

    if (principales.length > 1) {
      throw new Error('Solo puede existir una foto principal');
    }

    const tienePrincipal = principales.length === 1;
    
    const registros = fotos.map((foto, index) => ({
      id_inmueble: idInmueble,
      url: foto.url,
      es_principal: tienePrincipal ? Boolean(foto.es_principal) : index === 0,
      peso_kb: foto.peso_kb,
      formato: foto.formato.toLowerCase(),
      orden: index + 1
    }));

    const { data, error } = await getSupabaseAdmin()
      .from('foto_inmueble')
      .insert(registros)
      .select();

    if (error) throw error;

    return (data ?? []) as FotoInmuebleDTO[];
  }

  async getFotosByInmuebleId(idInmueble: number): Promise<FotoInmuebleDTO[]> {
    const { data, error } = await getSupabaseAdmin()
      .from('foto_inmueble')
      .select('*')
      .eq('id_inmueble', idInmueble)
      .order('orden');

    if (error) throw error;

    return (data ?? []) as FotoInmuebleDTO[];
  }

  async addTags(idInmueble: number, tagIds: number[]): Promise<void> {
    const registros = tagIds.map(idTag => ({
      id_inmueble: idInmueble,
      id_tag: idTag
    }));

    const { error } = await getSupabaseAdmin()
      .from('inmueble_x_tag')
      .insert(registros);

    if (error) throw error;
  }

  async getTagsByInmuebleId(idInmueble: number): Promise<TagInmuebleDTO[]> {
    const { data, error } = await getSupabaseAdmin()
      .from('inmueble_x_tag')
      .select(`
        tags_inmueble (
          id,
          descripcion
        )
      `)
      .eq('id_inmueble', idInmueble);

    if (error) throw error;

    return (data ?? [])
      .map((row: any) => row.tags_inmueble)
      .filter(Boolean) as TagInmuebleDTO[];
  }

  async getGarantiasExigidasByInmuebleId(idInmueble: number): Promise<TipoGarantiaItemDTO[]> {
    return getGarantiasExigidasByInmuebleId(idInmueble);
  }

  async poseeReclamosNoResueltos(idInmueble: number): Promise<boolean> {
    const { count, error } = await getSupabaseAdmin()
      .from('reclamo')
      .select('*', { count: 'exact', head: true })
      .eq('id_inmueble', idInmueble)
      .not('id_estado_reclamo', 'in', '(3,4)');

    if (error) throw error;

    return (count ?? 0) > 0;
  }

  async findDisponibleById(id: number): Promise<InmuebleDTO | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('inmueble')
      .select('*')
      .eq('id', id)
      .eq('activo', true)
      .in('estado_alquiler', [
        'publicado',
        'publicado/alquilado'
      ])
      .maybeSingle();
  
    if (error) {
      throw error;
    }
  
    return data as InmuebleDTO | null;
  }

  async buscarDisponibles(filtros?: FiltrosInmueblesDisponiblesDTO): Promise<{
    items: InmuebleDisponibleRepositoryDTO[];
    total: number;
    page: number;
    limit: number;
  }> {
    const page = filtros?.page && Number.isSafeInteger(filtros.page) && filtros.page > 0
      ? filtros.page
      : 1;
    const requestedLimit = filtros?.limit && Number.isSafeInteger(filtros.limit) && filtros.limit > 0
      ? filtros.limit
      : 9;
    const limit = Math.min(requestedLimit, 9);
    const supabase = getSupabaseAdmin();

    let propertyIdsForTags: number[] | undefined;
    if (filtros?.tags?.length) {
      const { data: taggedProperties, error: tagsError } = await supabase
        .from('inmueble_x_tag')
        .select('id_inmueble, id_tag')
        .in('id_tag', [...new Set(filtros.tags)]);

      if (tagsError) throw tagsError;

      const counts = new Map<number, Set<number>>();
      for (const row of taggedProperties ?? []) {
        const ids = counts.get(row.id_inmueble) ?? new Set<number>();
        ids.add(row.id_tag);
        counts.set(row.id_inmueble, ids);
      }

      const requiredTags = new Set(filtros.tags);
      propertyIdsForTags = [...counts.entries()]
        .filter(([, ids]) => [...requiredTags].every(id => ids.has(id)))
        .map(([id]) => id);

      if (propertyIdsForTags.length === 0) {
        return { items: [], total: 0, page, limit };
      }
    }

    let query = supabase
      .from('inmueble')
      .select(`*,
        tipo_inmueble(id, descripcion),
        contrato!inner(monto_alquiler, expensas, indice_aumento, tipo_indice(id, descripcion)),
        foto_inmueble(url, es_principal, orden),
        inmueble_x_tag(tags_inmueble(id, descripcion)),
        inmueble_x_garantia(tipo_garantia(id, codigo, nombre))`, { count: 'exact' })
      .eq('activo', true)
      .eq('contrato.activo', true)
      // NOTA: solo la oferta (estado 1) alimenta el listado y sus filtros;
      // los contratos vigentes o negociados no deben influir en la publicación.
      .eq('contrato.estado', 1)
      .in('estado_alquiler', ['publicado', 'publicado/alquilado']);

    const barrios = filtros?.barrios?.filter(Boolean) ?? (filtros?.barrio ? [filtros.barrio] : []);
    if (barrios.length > 0) query = query.in('barrio', barrios);
    if (filtros?.provincia) query = query.eq('provincia', filtros.provincia);
    if (filtros?.ciudad) query = query.eq('ciudad', filtros.ciudad);

    const tipos = filtros?.tipos?.filter(Number.isInteger) ?? (filtros?.tipo !== undefined ? [filtros.tipo] : []);
    if (tipos.length > 0) query = query.in('tipo', tipos);

    if (filtros?.precioMin !== undefined) query = query.gte('contrato.monto_alquiler', filtros.precioMin);
    if (filtros?.precioMax !== undefined) query = query.lte('contrato.monto_alquiler', filtros.precioMax);

    const dormitorios = filtros?.dormitoriosValores?.filter(Number.isInteger)
      ?? (filtros?.dormitorios !== undefined ? [filtros.dormitorios] : []);
    if (dormitorios.length > 0) {
      const exactos = dormitorios.filter(valor => valor < 4);
      const tieneCuatroOMas = dormitorios.includes(4);
      if (exactos.length > 0 && tieneCuatroOMas) {
        query = query.or(`dormitorios.in.(${exactos.join(',')}),dormitorios.gte.4`);
      } else if (tieneCuatroOMas) {
        query = query.gte('dormitorios', 4);
      } else {
        query = query.in('dormitorios', exactos);
      }
    } else if (filtros?.dormitoriosMin !== undefined) {
      query = query.gte('dormitorios', filtros.dormitoriosMin);
    }

    const ambientes = filtros?.ambientesValores?.filter(Number.isInteger)
      ?? (filtros?.ambientes !== undefined ? [filtros.ambientes] : []);
    if (ambientes.length > 0) {
      const exactos = ambientes.filter(valor => valor < 4);
      const tieneCuatroOMas = ambientes.includes(4);
      if (exactos.length > 0 && tieneCuatroOMas) {
        query = query.or(`ambientes.in.(${exactos.join(',')}),ambientes.gte.4`);
      } else if (tieneCuatroOMas) {
        query = query.gte('ambientes', 4);
      } else {
        query = query.in('ambientes', exactos);
      }
    } else if (filtros?.ambientesMin !== undefined) {
      query = query.gte('ambientes', filtros.ambientesMin);
    }

    if (filtros?.superficieMin !== undefined) query = query.gte('m2_totales', filtros.superficieMin);
    if (filtros?.superficieMax !== undefined) query = query.lte('m2_totales', filtros.superficieMax);
    if (filtros?.indiceAjuste !== undefined) query = query.eq('contrato.indice_aumento', filtros.indiceAjuste);
    if (propertyIdsForTags) query = query.in('id', propertyIdsForTags);

    const countQuery = query.limit(1);
    const { count, error: countError } = await countQuery;

    if (countError) throw countError;

    const total = count ?? 0;
    const totalPages = Math.ceil(total / limit);
    if (page > Math.max(totalPages, 1)) {
      throw Object.assign(
        new Error('La página solicitada no existe.'),
        { statusCode: 400 }
      );
    }

    const ascending = filtros?.direccion !== 'desc';
    if (filtros?.orden === 'precio') {
      // precio_publicado se mantiene sincronizado con monto_alquiler de la oferta;
      // se ordena en el padre para que el resultado complete la página correctamente.
      query = query.order('precio_publicado', { ascending });
    } else if (filtros?.orden === 'dormitorios') {
      query = query.order('dormitorios', { ascending });
    } else if (filtros?.orden === 'm2') {
      query = query.order('m2_totales', { ascending });
    } else if (filtros?.orden === 'recientes') {
      // Los registros históricos pueden tener publicado_en NULL. Los ubicamos al final,
      // con id descendente como desempate dentro de este bloque.
      query = query.order('publicado_en', { ascending: false, nullsFirst: false });
    }

    const from = (page - 1) * limit;
    const { data, error } = await query
      .order('id', { ascending: false })
      .range(from, from + limit - 1);

    if (error) {
      const detalle = error as { code?: string; message?: string };
      if (
        detalle.code === 'PGRST103'
        || detalle.message?.toLowerCase().includes('range')
      ) {
        throw Object.assign(
          new Error('La página solicitada no existe.'),
          { statusCode: 400 }
        );
      }
      throw error;
    }

    return {
      items: (data ?? []) as InmuebleDisponibleRepositoryDTO[],
      total,
      page,
      limit
    };
  }

  /**
   * Llama a `actualizar_propiedad_con_revision` (US-03). Los rechazos de negocio (en revisión, identidad,
   * titularidad) vuelven en `success: false`; los errores de los datos llegan como excepción de Postgres
   * (P0001), que `error.middleware.ts` traduce a 400/403/404/409.
   */
  async actualizarPropiedadCompleta(
    id: number,
    idLocador: number,
    data: UpdateInmuebleDTO,
    documentos: DocumentoVerificacion<'titularidad'>[]
  ): Promise<ResultadoActualizacionPropiedad> {
    const { fotos, tags, garantias_exigidas, ...datosInmueble } = data;
  
    const { data: resultado, error } = await getSupabaseAdmin()
      .rpc('actualizar_propiedad_con_revision', {
        p_id_inmueble: id,
        p_id_locador: idLocador,
        p_data: {
          ...datosInmueble,
          ...(fotos !== undefined ? { fotos } : {}),
          ...(tags !== undefined ? { tags } : {}),
          ...(garantias_exigidas !== undefined ? { garantias_exigidas } : {})
        },
        p_documentos: documentos.length > 0 ? documentos : null
      });
  
    if (error) {
      throw error;
    }
  
    return resultado as ResultadoActualizacionPropiedad;
  }

  async cambiarEstadoPublicacion(
    id: number,
    idLocador: number,
    activa: boolean
  ): Promise<ResultadoCambioPublicacion> {
    const { data, error } = await getSupabaseAdmin().rpc('cambiar_estado_publicacion', {
      p_id_inmueble: id,
      p_id_locador: idLocador,
      p_activa: activa
    });

    if (error) throw error;
    return data as ResultadoCambioPublicacion;
  }

  async findMisAlquileresEnriched(locadorId: number, filtros?: FiltrosMisAlquileresDTO): Promise<MisAlquileresDTO[]> {
    const { data, error } = await getSupabaseAdmin().rpc(
      'listar_mis_alquileres_locador',
      {
        p_id_locador: locadorId,
        p_barrio: filtros?.barrio ?? null,
        p_tipo: filtros?.tipo ?? null,
        p_estado: filtros?.estado ?? null,
        p_reclamos: filtros?.reclamos ?? null
      }
    );

    if (error) throw error;
    const rows = (data ?? []) as unknown as Array<{ payload: MisAlquileresDTO }>;
    return rows.map(row => row.payload).filter(Boolean);
  }

  /** US-02: períodos de cobro de esos contratos que ya empezaron (los futuros no cuentan). */
  async findPeriodosEmpezados(idsContrato: number[], hoy: string): Promise<PeriodoPagoDTO[]> {
    if (idsContrato.length === 0) return [];

    return fetchAllPages(async (from, to) => {
      const { data, error } = await getSupabaseAdmin()
        .from('periodo_cobro')
        .select('id_contrato, fecha_inicio, fecha_vencimiento, estado')
        .in('id_contrato', idsContrato)
        .lte('fecha_inicio', hoy)
        .order('id', { ascending: true })
        .range(from, to);

      if (error) throw error;
      return (data ?? []) as PeriodoPagoDTO[];
    });
  }

  async getResumenMisAlquileres(locadorId: number): Promise<ResumenMisAlquileresLocadorDTO> {
    const { data, error } = await getSupabaseAdmin().rpc(
      'resumir_mis_alquileres_locador',
      { p_id_locador: locadorId }
    );

    if (error) throw error;
    const row = (data ?? [])[0] as Omit<ResumenMisAlquileresLocadorDTO, 'nuevas_este_mes'> | undefined;
    return {
      total: Number(row?.total ?? 0),
      alquiladas: Number(row?.alquiladas ?? 0),
      publicadas: Number(row?.publicadas ?? 0),
      nuevas_este_mes: null
    };
  }
}

export const inmuebleRepository = new InmuebleRepository();