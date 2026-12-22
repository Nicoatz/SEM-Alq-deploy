import { createHash } from 'crypto';

import {
  InmuebleDTO,
  InmuebleDetalleDTO,
  InmuebleConValidacionDTO,
  CrearInmuebleConTitularidadDTO,
  UpdateInmuebleConTitularidadDTO,
  InmuebleDisponibleDTO,
  CreateInmuebleDTO,
  UpdateInmuebleDTO,
  CreateInmuebleCompletoDTO,
  MisAlquileresDTO,
  FiltrosMisAlquileresDTO,
  FiltrosInmueblesDisponiblesDTO,
  InmueblesDisponiblesResultadoDTO,
  TipoGarantiaItemDTO,
} from '../dtos';
import {
  IInmuebleRepository,
  inmuebleRepository,
  InmuebleDisponibleRepositoryDTO,
} from '../repositories/inmueble.repository';
import {
  ESTADO_CONTRATO,
  IContratoRepository,
  contratoRepository,
} from '../repositories/contrato.repository';
import { lookupRepository } from '../repositories/lookup.repository';
import { calcularPagoAlquiler } from './estado-pago-alquiler';
import { mesesDeFrecuenciaAjuste } from './frecuencia-ajuste.validacion';
import { fechaActualCalendario } from '../utils/fecha-calendario';
import { validarNumeroEndpoint } from '../validation/numeros.validacion';
import {
  DocumentoVerificacion,
  IVerificacionRepository,
  verificacionRepository,
} from '../repositories/verificacion.repository';
import { exigirIdentidadAcreditada } from './identidad-acreditada';
import {
  validarArchivoTitularidad,
  validarDocumentosTitularidad,
} from './verificacion-documento.validacion';
import type { DocumentoTitularidadInput } from '../dtos';

/** Resultado del alta (US-01): el mensaje para el locador y la propiedad en revisión. */
export interface RegistroPropiedad {
  message: string;
  inmueble: InmuebleConValidacionDTO;
}

/** Resultado de una modificación (US-03): el mensaje cambia si la propiedad volvió a revisión. */
export type ActualizacionPropiedad = RegistroPropiedad;

/** Campos de la dirección: cambiar alguno en una propiedad aprobada pide una nueva aprobación (US-03). */
const CAMPOS_DIRECCION = ['provincia', 'ciudad', 'barrio', 'direccion', 'numero', 'piso'] as const;

/** Sin espacios alrededor ni mayúsculas, igual que la función SQL: reenviar el mismo texto no es un cambio. */
function normalizarCampoDireccion(valor: unknown): string | null {
  if (valor === null || valor === undefined) return null;
  const texto = String(valor).trim().toLowerCase();
  return texto === '' ? null : texto;
}

/** US-03: ¿alguno de los campos de la dirección que llegan es distinto del guardado? */
export function cambiaLaDireccion(actual: InmuebleDTO, cambios: UpdateInmuebleDTO): boolean {
  return CAMPOS_DIRECCION.some(
    campo =>
      cambios[campo] !== undefined &&
      normalizarCampoDireccion(cambios[campo]) !== normalizarCampoDireccion(actual[campo])
  );
}

export class InmuebleService {
  constructor(
    private inmRepo: IInmuebleRepository = inmuebleRepository,
    private contRepo: IContratoRepository = contratoRepository,
    private readonly now: () => Date = () => new Date(),
    /** US-01: identidad del locador y documentos de titularidad en Storage. */
    private readonly verificacionRepo: Pick<
      IVerificacionRepository,
      'findIdentidad' | 'descargar' | 'eliminarArchivos'
    > = verificacionRepository
  ) {}

  async getGarantiasCatalogo(): Promise<TipoGarantiaItemDTO[]> {
    return await lookupRepository.getAllGarantias(true);
  }

  async getById(id: number): Promise<InmuebleDetalleDTO | null> {
    const inmueble = await this.inmRepo.findDisponibleById(id);

    if (!inmueble) return null;

    const locador = await lookupRepository.getUsuarioPublicoById(inmueble.id_locador);
    const tipoObj = await lookupRepository.getTipoById(inmueble.tipo);

    const servicioObj = inmueble.servicios ? await lookupRepository.getServicioById(inmueble.servicios): null;

    // NOTA: la publicación lee la oferta (estado 1), nunca el contrato en curso.
    const contrato = await this.contRepo.findOfertaByInmuebleId(inmueble.id);
    const fotos = await this.inmRepo.getFotosByInmuebleId(inmueble.id);
    const tags = await this.inmRepo.getTagsByInmuebleId(inmueble.id);
    const garantiasExigidas = await this.inmRepo.getGarantiasExigidasByInmuebleId(inmueble.id);

    const indiceAjuste = contrato?.indice_aumento ? await lookupRepository.getTipoIndiceById(contrato.indice_aumento): null;


    return {
      id: inmueble.id,
      locador,

      tipo: {
            id: tipoObj?.id ?? 0,
            descripcion: tipoObj?.descripcion ?? ''
      },

      direccion: inmueble.direccion,
      numero: inmueble.numero,
      piso: inmueble.piso,

      ciudad: inmueble.ciudad,
      barrio: inmueble.barrio,
      provincia: inmueble.provincia,

      ambientes: inmueble.ambientes,
      dormitorios: inmueble.dormitorios,
      banos: inmueble.banos,

      m2_totales: inmueble.m2_totales,
      m2_cubiertos: inmueble.m2_cubiertos,

      descripcion: inmueble.descripcion,

      precio: contrato?.monto_alquiler ?? null,

      expensas: contrato?.expensas ?? null,

      indice_ajuste: indiceAjuste
        ? {
            id: indiceAjuste.id,
            descripcion: indiceAjuste.descripcion
          }
        : null,

      fecha_disponible: inmueble.fecha_disponible,

      tags,

      garantias_exigidas: garantiasExigidas,

      servicio: servicioObj
        ? {
            id: servicioObj.id,
            nombre: servicioObj.nombre,
            descripcion: servicioObj.descripcion
          }
        : null,

      fotos
    };
  }

  async getInmueblesDisponibles(filtros: FiltrosInmueblesDisponiblesDTO): Promise<InmueblesDisponiblesResultadoDTO> {
    validarFiltrosNumericos(filtros);

    const { items: inmuebles, total, page, limit } = await this.inmRepo.buscarDisponibles(filtros);
    const totalPages = Math.ceil(total / limit);

    if (page > Math.max(totalPages, 1)) {
      const error = new Error('La página solicitada no existe.');
      Object.assign(error, { statusCode: 400 });
      throw error;
    }

    const items: InmuebleDisponibleDTO[] = [];

    for (const inmueble of inmuebles as InmuebleDisponibleRepositoryDTO[]) {
      const contrato = inmueble.contrato?.[0] ?? null;
      const tipoObj = inmueble.tipo_inmueble ?? null;

      const fotos = [...(inmueble.foto_inmueble ?? [])]
        .sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
      const fotoPrincipal =
        fotos.find(foto => foto.es_principal)?.url ??
        fotos[0]?.url ??
        null;

      const tags = (inmueble.inmueble_x_tag ?? [])
        .map(relacion => relacion.tags_inmueble)
        .filter((tag): tag is { id: number; descripcion: string } => Boolean(tag));

      const garantiasExigidas = (inmueble.inmueble_x_garantia ?? [])
        .map(relacion => relacion.tipo_garantia)
        .filter((garantia): garantia is TipoGarantiaItemDTO => Boolean(garantia))
        .sort((a, b) => a.id - b.id);

      const indiceAjuste = contrato?.tipo_indice ?? null;

      items.push({
        id: inmueble.id,

        tipo: {
          id: tipoObj?.id ?? inmueble.tipo,
          descripcion: tipoObj?.descripcion ?? ''
        },

        direccion: inmueble.direccion,
        numero: inmueble.numero,
        piso: inmueble.piso,

        ciudad: inmueble.ciudad,
        barrio: inmueble.barrio,
        provincia: inmueble.provincia,

        ambientes: inmueble.ambientes,
        dormitorios: inmueble.dormitorios,
        banos: inmueble.banos,

        m2_totales: inmueble.m2_totales,
        m2_cubiertos: inmueble.m2_cubiertos,

        descripcion: inmueble.descripcion,

        precio:
          contrato?.monto_alquiler != null
            ? Number(contrato.monto_alquiler)
            : Number(inmueble.precio_publicado),

        expensas:
          contrato?.expensas != null
            ? Number(contrato.expensas)
            : 0,

        indice_ajuste: indiceAjuste
          ? {
              id: indiceAjuste.id,
              descripcion: indiceAjuste.descripcion
            }
          : null,

        fecha_disponible: inmueble.fecha_disponible,

        tags: tags.map(tag => ({
          id: tag.id,
          descripcion: tag.descripcion
        })),

        garantias_exigidas: garantiasExigidas,

        foto_principal: fotoPrincipal
      });
    }

    return {
      items,
      total,
      page,
      limit,
      totalPages
    };
  }

  /**
   * US-03: modifica una propiedad del locador.
   *
   * - En revisión no se modifica (409 `PROPIEDAD_EN_REVISION`).
   * - Rechazada: guardar la reenvía a revisión, con documentos de titularidad nuevos o con los anteriores.
   * - Aprobada con cambio de dirección: exige documentos nuevos (400 `TITULARIDAD_REQUERIDA`) y vuelve a
   *   revisión, sin publicarse hasta que la aprueben (recupera el estado que tenía, US-48).
   * En esos dos casos hace falta la identidad acreditada (403 `IDENTIDAD_NO_VERIFICADA`). Cualquier otro
   * cambio de una aprobada se guarda sin revisión.
   *
   * Estos controles se adelantan acá para responder antes de descargar los documentos; los que valen son
   * los de `actualizar_propiedad_con_revision`, con la propiedad bloqueada.
   */
  async update(
    id: number,
    idLocador: number,
    data: UpdateInmuebleConTitularidadDTO,
    authUserId?: string
  ): Promise<ActualizacionPropiedad> {
    const existing = await this.inmRepo.findById(id);

    if (!existing) {
      const error = new Error(`Inmueble con ID ${id} no encontrado.`);
      Object.assign(error, { statusCode: 404 });
      throw error;
    }

    if (existing.id_locador !== idLocador) {
      const error = new Error(
        'No tenés permiso para modificar este inmueble.'
      );
      Object.assign(error, { statusCode: 403 });
      throw error;
    }

    if (
      existing.estado_alquiler === 'alquilado' ||
      existing.estado_alquiler === 'publicado/alquilado'
    ) {
      const error = new Error(
        'No se puede modificar una propiedad que está alquilada.'
      );
      Object.assign(error, { statusCode: 409 });
      throw error;
    }

    // NOTA: `findById` trae todas las columnas, pero su tipo es el de antes de US-01 (lo implementan
    // repositorios falsos en los tests); por eso se lee el estado de validación así.
    const estadoValidacion = (existing as Partial<InmuebleConValidacionDTO>).estado_validacion;
    if (estadoValidacion === 'pendiente') {
      this.fallar(
        'La propiedad está en revisión. Vas a poder modificarla cuando un administrador la apruebe o la rechace.',
        409,
        'PROPIEDAD_EN_REVISION'
      );
    }

    const { documentos_titularidad: documentosCrudos, ...datosPropiedad } = data;
    const reenvio = estadoValidacion === 'rechazada';
    const vaARevision = reenvio || cambiaLaDireccion(existing, datosPropiedad);
    // Una lista vacía cuenta como "sin documentos": en un reenvío se mantienen los anteriores.
    const conDocumentos =
      documentosCrudos !== undefined &&
      documentosCrudos !== null &&
      !(Array.isArray(documentosCrudos) && documentosCrudos.length === 0);

    if (conDocumentos && !vaARevision) {
      this.fallar(
        'La documentación de titularidad solo se adjunta al cambiar la dirección o al reenviar una propiedad rechazada.',
        400
      );
    }

    if (vaARevision) {
      if (!authUserId) {
        this.fallar('Se debe haber iniciado sesión.', 401);
      }
      await exigirIdentidadAcreditada(this.verificacionRepo, idLocador, 'publicar una propiedad');

      if (!reenvio && !conDocumentos) {
        this.fallar(
          'Cambiaste la dirección: adjuntá de 1 a 5 documentos que acrediten la titularidad de la propiedad.',
          400,
          'TITULARIDAD_REQUERIDA'
        );
      }
    }

    const datosActualizables: UpdateInmuebleDTO = datosPropiedad.garantias_exigidas !== undefined
      ? {
          ...datosPropiedad,
          garantias_exigidas: await this.validarGarantiasExigidas(datosPropiedad.garantias_exigidas)
        }
      : datosPropiedad;

    // Los documentos se descargan y validan al final, después de los controles baratos.
    const documentos = vaARevision && conDocumentos && authUserId
      ? await this.revisarTitularidad(validarDocumentosTitularidad(documentosCrudos, authUserId))
      : [];

    const resultado = await this.inmRepo.actualizarPropiedadCompleta(
      id,
      idLocador,
      datosActualizables,
      documentos
    );

    // Como en el alta, si la base la rechaza (por ejemplo, cambió la identidad en el medio) los documentos
    // subidos no se borran: el locador puede volver a intentar con los mismos.
    if (!resultado.success || !resultado.inmueble) {
      this.fallar(resultado.message, resultado.statusCode, resultado.codigo);
    }

    await this.verificacionRepo.eliminarArchivos(resultado.rutas_reemplazadas ?? []);

    return { message: resultado.message, inmueble: resultado.inmueble };
  }

  private async validarGarantiasExigidas(garantias: unknown): Promise<number[]> {
    if (!Array.isArray(garantias)) {
      const error = new Error('Las garantías exigidas deben enviarse como una lista.');
      Object.assign(error, { statusCode: 400 });
      throw error;
    }

    const ids: number[] = [];
    for (const item of garantias) {
      if (typeof item !== 'number' || !Number.isInteger(item) || item < 1) {
        const error = new Error('Cada garantía exigida debe ser un identificador numérico entero positivo.');
        Object.assign(error, { statusCode: 400 });
        throw error;
      }
      ids.push(item);
    }

    const unicos = [...new Set(ids)];
    if (unicos.length === 0) return [];

    const existentes = await lookupRepository.getGarantiasByIds(unicos, true);
    if (existentes.length !== unicos.length) {
      const error = new Error('Alguna garantía exigida no existe.');
      Object.assign(error, { statusCode: 400 });
      throw error;
    }

    return unicos;
  }

  async cambiarEstadoPublicacion(
    id: number,
    idLocador: number,
    activa: unknown
  ): Promise<void> {
    if (typeof activa !== 'boolean') {
      const error = new Error('El campo activa debe ser booleano.');
      Object.assign(error, { statusCode: 400 });
      throw error;
    }

    const resultado = await this.inmRepo.cambiarEstadoPublicacion(id, idLocador, activa);
    if (!resultado.success) {
      // US-01: `codigo` distingue una propiedad en revisión o rechazada de los demás 409.
      const error = new Error(resultado.message);
      Object.assign(error, {
        statusCode: resultado.statusCode,
        ...(resultado.codigo ? { codigo: resultado.codigo } : {}),
      });
      throw error;
    }
  }

  /**
   * US-04: baja lógica de una propiedad del locador. La función SQL controla dueño, estado y contratos, y
   * rechaza las solicitudes abiertas. Una propiedad en revisión no se elimina: 409 con
   * `codigo: PROPIEDAD_EN_REVISION` (criterio agregado por US-48).
   */
  async delete(id: number, idLocador: number): Promise<boolean> {
    const resultado = await this.inmRepo.eliminarLogicamente(id, idLocador);

    if (!resultado.success) {
      const error = new Error(resultado.message);
      Object.assign(error, {
        statusCode: resultado.statusCode,
        ...(resultado.codigo ? { codigo: resultado.codigo } : {}),
      });
      throw error;
    }

    return true;
  }

  /**
   * Validador exhaustivo de reglas de negocio US-01 (Registrar mis propiedades)
   */
  private async validarReglasUS01(data: CreateInmuebleCompletoDTO, idLocador: number): Promise<void> {
    if (data.estado_alquiler === 'alquilado' || data.estado_alquiler === 'publicado/alquilado') {
      const error = new Error(
        'Una propiedad no se puede cargar como alquilada ni publicada/alquilada. Usá publicado o pausado.'
      );
      Object.assign(error, { statusCode: 400 });
      throw error;
    }

    if (!idLocador) {
      throw new Error('Se debe haber iniciado sesión.');
    }

    if (
      !data.provincia?.trim() ||
      !data.ciudad?.trim() ||
      !data.barrio?.trim()
    ) {
      throw new Error('Se debe indicar la ciudad, provincia y barrio en los que se encuentra la propiedad.');
    }
    if (!data.direccion?.trim()) {
      throw new Error('Se debe indicar la calle en la que se encuentra la propiedad.');
    }
    if (data.numero === undefined || data.numero === null || isNaN(data.numero)) {
      throw new Error('Se debe indicar a qué altura de la calle se encuentra la propiedad.');
    }

    if (
      data.m2_totales === undefined ||
      data.m2_totales === null ||
      data.m2_totales <= 0 ||
      data.m2_cubiertos === undefined ||
      data.m2_cubiertos === null ||
      data.m2_cubiertos <= 0
    ) {
      throw new Error('Se deben indicar los metros cuadrados (deben ser mayores a 0).');
    }

    if (!data.tipo) {
      throw new Error('Se debe indicar el tipo de propiedad (casa, departamento, monoambiente).');
    }
    const tipoObj = await lookupRepository.getTipoById(data.tipo);
    if (!tipoObj) {
      throw new Error(`El tipo de propiedad especificado (${data.tipo}) no existe.`);
    }

    const esMonoambiente = tipoObj.descripcion.toLowerCase() === 'monoambiente' || data.tipo === 4;

    if (esMonoambiente) {
      if (data.ambientes > 1) {
        throw new Error('Un monoambiente no puede tener más de un ambiente.');
      }
      if (data.dormitorios > 1) {
        throw new Error('Un monoambiente no puede tener más de un dormitorio.');
      }
    } else {
      if (data.ambientes === undefined || data.ambientes === null || data.ambientes < 2) {
        throw new Error('Una propiedad que no es monoambiente debe tener al menos 2 ambientes.');
      }
      if (data.dormitorios === undefined || data.dormitorios === null || data.dormitorios < 1) {
        throw new Error('Una propiedad que no es monoambiente debe tener al menos 1 habitación.');
      }
    }

    if (data.banos === undefined || data.banos === null || data.banos <= 0) {
      throw new Error('Se debe indicar la cantidad de baños (debe ser mayor a 0).');
    }

    if (!data.estado_alquiler || !['publicado', 'pausado'].includes(data.estado_alquiler)) {
      const error = new Error('Se debe indicar un estado inicial válido: publicado o pausado.');
      Object.assign(error, { statusCode: 400 });
      throw error;
    }

    if (data.precio_publicado === undefined || data.precio_publicado === null || data.precio_publicado <= 0) {
      throw new Error('Se debe indicar el monto de precio publicado (mayor a 0).');
    }

    if (!data.condiciones_contrato) {
      throw new Error('Se deben indicar las condiciones comerciales del contrato.');
    }
    if (
      data.condiciones_contrato.monto_alquiler === undefined ||
      data.condiciones_contrato.monto_alquiler === null ||
      data.condiciones_contrato.monto_alquiler <= 0
    ) {
      throw new Error('Se debe indicar el monto de alquiler de la propiedad.');
    }
    if (
      data.condiciones_contrato.expensas === undefined ||
      data.condiciones_contrato.expensas === null ||
      data.condiciones_contrato.expensas < 0
    ) {
      throw new Error('Se debe indicar el monto de las expensas de la propiedad.');
    }

    const indiceAjuste = data.condiciones_contrato.indice_aumento;
    const frecuenciaAjuste = data.condiciones_contrato.frecuencia_ajuste;
    if (indiceAjuste !== undefined && indiceAjuste !== null) {
      if (mesesDeFrecuenciaAjuste(frecuenciaAjuste) === null) {
        const error = new Error('La frecuencia de actualización debe ser de 1 a 12 meses.');
        Object.assign(error, { statusCode: 400 });
        throw error;
      }
    } else if (frecuenciaAjuste !== undefined && frecuenciaAjuste !== null) {
      const error = new Error('No se puede indicar una frecuencia de actualización sin índice.');
      Object.assign(error, { statusCode: 400 });
      throw error;
    }

    if (
      data.condiciones_contrato.interes_por_dia !== undefined &&
      data.condiciones_contrato.interes_por_dia !== null &&
      data.condiciones_contrato.interes_por_dia > 0
    ) {
      if (
        data.condiciones_contrato.dias_gracia === undefined ||
        data.condiciones_contrato.dias_gracia === null
      ) {
        throw new Error('Si se indicó el interés por día, se deben indicar los días de gracia.');
      }
    }

    if (
      !data.condiciones_contrato.medios_pago ||
      !Array.isArray(data.condiciones_contrato.medios_pago) ||
      data.condiciones_contrato.medios_pago.length === 0
    ) {
      throw new Error('Cada contrato debe tener al menos una forma de pago asociada.');
    }

    if (!data.fotos || !Array.isArray(data.fotos) || data.fotos.length < 3) {
      throw new Error('Se deben cargar al menos tres fotos de la propiedad.');
    }
    if (data.fotos.length > 50) {
      throw new Error('Se pueden cargar hasta 50 fotos por propiedad.');
    }

    for (const foto of data.fotos) {
      const formatoL = (foto.formato || '').toLowerCase();
      if (!['jpg', 'jpeg', 'png'].includes(formatoL)) {
        throw new Error('Las fotos deberán estar en formato JPG o PNG.');
      }
      if (foto.peso_kb > 350) {
        throw new Error('Las fotos no deben superar los 350kb de peso.');
      }
    }

    if (data.garantias_exigidas !== undefined) {
      data.garantias_exigidas = await this.validarGarantiasExigidas(data.garantias_exigidas);
    }
  }

  /**
   * US-01 Registrar mis propiedades. Crea en una sola transacción la propiedad, sus fotos, tags,
   * condiciones comerciales, medios de pago y garantías, y la solicitud de verificación con la
   * documentación de titularidad. La propiedad queda "En revisión" y pausada hasta que un administrador
   * la apruebe (US-48); el estado elegido en el alta se guarda en `estado_al_aprobar`.
   *
   * Orden de los controles: la identidad primero (el criterio pide informarla antes que nada), después
   * los datos de la propiedad y por último los documentos, que hay que descargar de Storage.
   *
   * NOTA: `authUserId` es opcional en la firma solo para no romper la compilación de quien todavía llama
   * con dos argumentos (tests). Sin él no se puede comprobar de quién son los documentos: responde 401.
   */
  async registrarPropiedadCompleta(
    data: CrearInmuebleConTitularidadDTO,
    idLocador: number,
    authUserId?: string
  ): Promise<RegistroPropiedad> {
    if (!idLocador || !authUserId) {
      this.fallar('Se debe haber iniciado sesión.', 401);
    }

    await exigirIdentidadAcreditada(this.verificacionRepo, idLocador, 'publicar una propiedad');

    const { documentos_titularidad: documentosCrudos, ...datosPropiedad } = data;
    await this.validarReglasUS01(datosPropiedad, idLocador);
    const documentos = await this.revisarTitularidad(
      validarDocumentosTitularidad(documentosCrudos, authUserId)
    );

    const resultado = await this.inmRepo.registrarPropiedadCompleta(idLocador, datosPropiedad, documentos);
    if (!resultado.success || !resultado.inmueble) {
      // NOTA: los documentos no se borran: son del usuario y los puede reusar al reintentar.
      this.fallar(resultado.message, resultado.statusCode, resultado.codigo);
    }

    return { message: resultado.message, inmueble: resultado.inmueble };
  }

  /**
   * Descarga y valida cada documento de titularidad ya subido (formato real, hasta 5 MB). Un archivo que
   * no sirve se borra de Storage. Dos archivos con el mismo contenido se rechazan.
   */
  private async revisarTitularidad(
    documentos: DocumentoTitularidadInput[]
  ): Promise<DocumentoVerificacion<'titularidad'>[]> {
    const revisados: DocumentoVerificacion<'titularidad'>[] = [];

    for (const [indice, documento] of documentos.entries()) {
      const numero = indice + 1;
      const archivo = await this.verificacionRepo.descargar(documento.path);
      if (!archivo) {
        this.fallar(`No encontramos el documento de titularidad ${numero}. Volvé a subirlo.`, 400);
      }

      try {
        revisados.push({
          tipo: 'titularidad',
          storage_path: documento.path,
          nombre_original: documento.nombre,
          formato: validarArchivoTitularidad(archivo, numero),
          tamano_bytes: archivo.length,
          sha256: createHash('sha256').update(archivo).digest('hex'),
        });
      } catch (error) {
        await this.verificacionRepo.eliminarArchivos([documento.path]);
        throw error;
      }
    }

    if (new Set(revisados.map(({ sha256 }) => sha256)).size !== revisados.length) {
      this.fallar('Adjuntaste dos veces el mismo documento de titularidad.', 400);
    }
    return revisados;
  }

  private fallar(message: string, statusCode: number, codigo?: string): never {
    throw Object.assign(new Error(message), { statusCode, ...(codigo ? { codigo } : {}) });
  }

  async getMisInmueblesPublicados(
    idLocador: number,
    filtros?: FiltrosMisAlquileresDTO
  ): Promise<MisAlquileresDTO[]> {
    const propiedades = await this.inmRepo.findMisAlquileresEnriched(idLocador, filtros);

    // US-02: el estado del pago solo existe para las alquiladas. En las demás, `contrato` es la oferta.
    const hoy = fechaActualCalendario(this.now()).toISOString().slice(0, 10);
    const alquiladas = propiedades.filter(
      ({ estado_alquiler }) => estado_alquiler === 'alquilado' || estado_alquiler === 'publicado/alquilado'
    );
    const periodos = await this.inmRepo.findPeriodosEmpezados(alquiladas.map(({ contrato }) => contrato.id), hoy);

    return propiedades.map(propiedad => {
      const contrato = propiedad.contrato as unknown as {
        fecha_inicio_contrato?: string | null;
        frecuencia_ajuste?: string | null;
      };
      return {
        ...propiedad,
        contrato: {
          ...propiedad.contrato,
          fecha_proximo_ajuste: this.calcularFechaProximoAjuste(
            contrato.fecha_inicio_contrato,
            contrato.frecuencia_ajuste
          ),
          pago: calcularPagoAlquiler(
            periodos.filter(periodo => periodo.id_contrato === propiedad.contrato.id),
            hoy
          )
        }
      };
    });
  }

  /** Devuelve conteos para el panel sin cargar ni transformar el listado de propiedades. */
  async getResumenMisAlquileres(idLocador: number) {
    return this.inmRepo.getResumenMisAlquileres(idLocador);
  }

  async getBarriosByLocadorId(idLocador: number): Promise<string[]> {
    return this.inmRepo.findBarriosByLocadorId(idLocador);
  }

  private calcularFechaProximoAjuste(
    fechaInicio: string | null | undefined,
    frecuencia: string | null | undefined
  ): string | null {
    if (!fechaInicio || !frecuencia) return null;

    const mesesPorFrecuencia: Record<string, number> = {
      mensual: 1,
      bimestral: 2,
      trimestral: 3,
      cuatrimestral: 4,
      semestral: 6,
      anual: 12
    };
    const meses = mesesPorFrecuencia[frecuencia.trim().toLowerCase()];
    if (!meses) return null;

    const [anio, mes, dia] = fechaInicio.split('-').map(Number);
    if (!anio || !mes || !dia) return null;

    const hoy = new Date();
    const fecha = new Date(Date.UTC(anio, mes - 1, dia));

    while (fecha <= hoy) {
      fecha.setUTCMonth(fecha.getUTCMonth() + meses);
    }

    return fecha.toISOString().slice(0, 10);
  }
}

export const inmuebleService = new InmuebleService();

function validarFiltrosNumericos(filtros: FiltrosInmueblesDisponiblesDTO): void {
  const escala: Array<[unknown, string, { entero?: boolean; minimo?: number }]> = [
    [filtros.precioMin, 'precioMin', { minimo: 0 }],
    [filtros.precioMax, 'precioMax', { minimo: 0 }],
    [filtros.tipo, 'tipo', { entero: true, minimo: 1 }],
    [filtros.dormitorios, 'dormitorios', { entero: true, minimo: 1 }],
    [filtros.dormitoriosMin, 'dormitoriosMin', { entero: true, minimo: 1 }],
    [filtros.ambientes, 'ambientes', { entero: true, minimo: 1 }],
    [filtros.ambientesMin, 'ambientesMin', { entero: true, minimo: 1 }],
    [filtros.superficieMin, 'superficieMin', { minimo: 0 }],
    [filtros.superficieMax, 'superficieMax', { minimo: 0 }],
    [filtros.indiceAjuste, 'indiceAjuste', { entero: true, minimo: 1 }],
    [filtros.page, 'page', { entero: true, minimo: 1 }],
    [filtros.limit, 'limit', { entero: true, minimo: 1 }],
  ];

  for (const [valor, nombre, opciones] of escala) {
    if (valor !== undefined) validarNumeroEndpoint(valor, nombre, opciones);
  }

  for (const [valores, nombre] of [
    [filtros.tipos, 'tipo'],
    [filtros.dormitoriosValores, 'dormitorios'],
    [filtros.ambientesValores, 'ambientes'],
    [filtros.tags, 'tags'],
  ] as Array<[number[] | undefined, string]>) {
    if (valores) {
      for (const valor of valores) {
        validarNumeroEndpoint(valor, nombre, { entero: true, minimo: 1 });
      }
    }
  }
}

