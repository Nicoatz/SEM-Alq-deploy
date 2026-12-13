import { createHash, randomUUID } from 'crypto';

import type {
  CrearSolicitudRequest,
  FiltrosMisSolicitudesDTO,
  GarantiaCodigo,
  RechazarSolicitudRequest,
  SolicitudPreparacionResponse,
  SolicitudResponse,
  UrlSubidaGarantiaPdfResponse
} from '../dtos';

import { AuthenticatedUser } from '../gateway/middlewares/auth.middleware';
import { IInmuebleRepository, inmuebleRepository } from '../repositories/inmueble.repository';
import {
  GarantiaPdfCreateMetadata,
  ISolicitudRepository,
  solicitudRepository
} from '../repositories/solicitud.repository';
import { lookupRepository } from '../repositories/lookup.repository';
import { IVerificacionRepository, verificacionRepository } from '../repositories/verificacion.repository';
import { MAX_NUMERO_ENDPOINT } from '../validation/numeros.validacion';
import {
  MAX_GARANTIA_PDF_BYTES,
  nuevaRutaGarantiaPdf,
  validarArchivoGarantiaPdf,
  validarGarantiasPdfInput
} from './garantia-pdf.validacion';
import { exigirIdentidadAcreditada } from './identidad-acreditada';

export class SolicitudService {
  constructor(
    private readonly solicitudRepo: ISolicitudRepository = solicitudRepository,
    private readonly inmuebleRepo: Pick<IInmuebleRepository, 'findById'> = inmuebleRepository,
    // US-35: para solicitar un alquiler hace falta la identidad acreditada (US-45).
    private readonly verificacionRepo: Pick<IVerificacionRepository, 'findIdentidad'> = verificacionRepository
  ) {}

  private throwValidationError(message: string, statusCode = 400, codigo?: string): never {
    const error = new Error(message);
    (error as any).statusCode = statusCode;
    if (codigo) (error as any).codigo = codigo;
    throw error;
  }

  /**
   * Solo reciben solicitudes las propiedades publicadas. `publicado/alquilado` (alquilada
   * pero vuelta a publicar) también cuenta; `alquilado` y `pausado` no.
   */
  private validarRecibeSolicitudes(estadoAlquiler: string): void {
    if (!['publicado', 'publicado/alquilado'].includes(estadoAlquiler)) {
      this.throwValidationError('Esta propiedad ya no recibe solicitudes.', 409);
    }
  }

  async prepare(
    user: AuthenticatedUser,
    idInmueble: number
  ): Promise<SolicitudPreparacionResponse> {
    if (!user?.id) {
      this.throwValidationError('Debe iniciar sesión para solicitar una propiedad.', 401);
    }

    const inmueble = await this.inmuebleRepo.findById(idInmueble);

    if (!inmueble) {
      this.throwValidationError('La propiedad indicada no existe.', 404);
    }

    if (inmueble.id_locador === user.id) {
      this.throwValidationError('No puedes solicitar una propiedad propia.', 403);
    }

    this.validarRecibeSolicitudes(inmueble.estado_alquiler);

    // US-35: sin la identidad acreditada no se muestra el formulario. El 403 explica qué falta (sin
    // cargar, en revisión o rechazada); va después de los controles de la propiedad, que son más
    // importantes para el usuario si la propiedad ya no está disponible.
    await exigirIdentidadAcreditada(this.verificacionRepo, user.id, 'solicitar un alquiler');

    const [usuario, situaciones, garantias, garantiasExigidas] = await Promise.all([
      lookupRepository.getUsuarioById(user.id),
      this.solicitudRepo.getSituaciones(),
      this.solicitudRepo.getGarantias(true),
      this.solicitudRepo.getGarantiasExigidasByInmuebleId(idInmueble)
    ]);

    if (!usuario) {
      this.throwValidationError('No se encontró el perfil del usuario autenticado.', 401);
    }

    const ocupacionCodigo: Record<string, SolicitudPreparacionResponse['situaciones_ocupacionales'][number]['codigo']> = {
      '-': 'sin_informar',
      'relación de dependencia': 'relacion_dependencia',
      monotributista: 'monotributista',
      autónoma: 'autonoma',
      estudiante: 'estudiante',
      jubilada: 'jubilada'
    };
    const garantiaCodigo: Record<string, GarantiaCodigo> = {
      'garantía propietaria': 'propietaria',
      'seguro de caución': 'caucion',
      'garante con recibo de sueldo': 'recibo_sueldo',
      otra: 'otra'
    };

    return {
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        apellido: usuario.apellido,
        dni: usuario.numero_documento,
        telefono: usuario.telefono,
        email: usuario.email
      },
      situaciones_ocupacionales: situaciones.map(situacion => ({
        id: situacion.id,
        codigo: ocupacionCodigo[situacion.nombre] ?? 'sin_informar',
        nombre: situacion.nombre
      })),
      garantias: garantias.map(garantia => ({
        id: garantia.id,
        codigo: garantia.codigo ?? garantiaCodigo[garantia.nombre.toLowerCase()] ?? 'otra',
        nombre: garantia.nombre
      })),
      garantias_exigidas: garantiasExigidas.map(garantia => garantia.id),
      garantias_exigidas_detalle: garantiasExigidas.map(garantia => ({
        id: garantia.id,
        codigo: (garantia.codigo as GarantiaCodigo) ?? 'otra',
        nombre: garantia.nombre
      })),
      requiere_garantia_pdf: garantiasExigidas.length > 0,
      valores_iniciales: {
        telefono: usuario.telefono ?? '',
        email: usuario.email,
        ocupacion: 'sin_informar',
        ingresos: null,
        convivientes: 1,
        mascotas: false,
        detalle_mascotas: null,
        garantias: [],
        garantias_pdf: [],
        acepto: false
      }
    };
  }

  private carpetaUsuarioParaStorage(user: AuthenticatedUser): string {
    return user.authUserId?.trim() || `usuario-${user.id}`;
  }

  async urlSubidaGarantiaPdf(user: AuthenticatedUser): Promise<UrlSubidaGarantiaPdfResponse> {
    if (!user?.id) {
      this.throwValidationError('Debe iniciar sesión para subir un PDF de garantía.', 401);
    }

    const ruta = nuevaRutaGarantiaPdf(this.carpetaUsuarioParaStorage(user), randomUUID());
    const subida = await this.solicitudRepo.crearUrlSubidaGarantiaPdf(ruta);

    return { ...subida, tamano_maximo_bytes: MAX_GARANTIA_PDF_BYTES };
  }

  async create(
    user: AuthenticatedUser,
    payload: CrearSolicitudRequest
  ): Promise<SolicitudResponse> {
    if (!user?.id) {
      this.throwValidationError('Debe iniciar sesión para enviar una solicitud.', 401);
    }

    const inmueble = await this.inmuebleRepo.findById(payload.id_inmueble);

    if (!inmueble) {
      this.throwValidationError('La propiedad indicada no existe.', 404);
    }

    if (inmueble.id_locador === user.id) {
      this.throwValidationError('No puedes enviar una solicitud a una propiedad propia.', 403);
    }

    // Se repite el control de `prepare`: la propiedad puede alquilarse o pausarse
    // mientras el locatario completa el formulario.
    this.validarRecibeSolicitudes(inmueble.estado_alquiler);

    // US-35: también se repite el de la identidad; `create` se puede llamar sin pasar por `prepare`.
    // Va antes de descargar los PDF de garantías.
    await exigirIdentidadAcreditada(this.verificacionRepo, user.id, 'solicitar un alquiler');

    const solicitudActiva = await this.solicitudRepo.findActiveByInmuebleAndLocatario(
      payload.id_inmueble,
      user.id
    );

    if (solicitudActiva) {
      this.throwValidationError(
        'Ya tenés una solicitud activa para esta propiedad.',
        409
      );
    }

    const mensaje = payload.mensaje?.trim() ?? '';

    if (mensaje.length > 600) {
      this.throwValidationError('El mensaje no puede superar los 600 caracteres.', 400);
    }

    const telefonoCanonico = payload.telefono?.trim() ?? '';

    if (!/^\+[1-9]\d{9,14}$/.test(telefonoCanonico)) {
      this.throwValidationError(
        'El teléfono debe tener formato internacional válido, por ejemplo +5493511234567.',
        400
      );
    }

    if (!payload.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email.trim())) {
      this.throwValidationError('El email ingresado no tiene un formato válido.', 400);
    }

    const ingresos = payload.ingresos === 0 ? null : payload.ingresos;

    if (ingresos !== null && (!Number.isInteger(ingresos) || ingresos <= 0 || ingresos > MAX_NUMERO_ENDPOINT)) {
      this.throwValidationError(
        `Los ingresos aproximados deben ser un número entero mayor a 0 y hasta ${MAX_NUMERO_ENDPOINT} o nulo.`,
        400
      );
    }

    if (!Number.isInteger(payload.convivientes) || payload.convivientes < 1) {
      this.throwValidationError('La cantidad de personas debe ser un número entero mayor o igual a 1.', 400);
    }

    if (payload.mascotas) {
      const detalle = payload.detalle_mascotas?.trim() ?? '';

      if (!detalle) {
        this.throwValidationError('Debés indicar información sobre las mascotas si marcaste que poseés mascotas.', 400);
      }

      if (detalle.length > 300) {
        this.throwValidationError('El detalle de mascotas no puede superar los 300 caracteres.', 400);
      }
    }

    if (!payload.acepta_condiciones) {
      this.throwValidationError('Debés aceptar lo que implica el envío de la solicitud.', 400);
    }

    if (payload.garantias !== undefined) {
      if (!Array.isArray(payload.garantias)) {
        this.throwValidationError('El campo garantías no es válido.', 400);
      }
      if (payload.garantias.length > 0) {
        this.throwValidationError(
          'El locatario no debe marcar garantías ofrecidas; adjuntá los comprobantes en PDF.',
          400
        );
      }
    }

    const pdfsInput = validarGarantiasPdfInput(
      payload.garantias_pdf,
      this.carpetaUsuarioParaStorage(user)
    );
    const garantiasExigidas = await this.solicitudRepo.getGarantiasExigidasByInmuebleId(
      payload.id_inmueble
    );

    if (garantiasExigidas.length > 0 && pdfsInput.length === 0) {
      this.throwValidationError(
        'Debés adjuntar al menos un PDF con la o las garantías solicitadas.',
        400,
        'FALTA_GARANTIA_PDF'
      );
    }

    const pdfsMetadata: GarantiaPdfCreateMetadata[] = [];
    for (const pdf of pdfsInput) {
      const descarga = await this.solicitudRepo.descargarGarantiaPdf(pdf.path);

      if (descarga.estado === 'no_encontrado') {
        this.throwValidationError(
          'No encontramos el PDF de garantía subido. Volvé a adjuntarlo.',
          400
        );
      }

      if (descarga.estado === 'demasiado_grande') {
        await this.solicitudRepo.eliminarGarantiasPdf([pdf.path]);
        this.throwValidationError('Cada PDF de garantía no puede superar los 5 MB.', 413);
      }

      try {
        validarArchivoGarantiaPdf(descarga.archivo);
      } catch (error) {
        await this.solicitudRepo.eliminarGarantiasPdf([pdf.path]);
        throw error;
      }

      pdfsMetadata.push({
        storage_path: pdf.path,
        nombre_original: pdf.nombre,
        tamano_bytes: descarga.archivo.length,
        formato: 'pdf',
        sha256: createHash('sha256').update(descarga.archivo).digest('hex')
      });
    }

    const nombresOcupacion: Record<string, string> = {
      sin_informar: '-',
      relacion_dependencia: 'relación de dependencia',
      monotributista: 'monotributista',
      autonoma: 'autónoma',
      estudiante: 'estudiante',
      jubilada: 'jubilada'
    };
    const situacion = await this.solicitudRepo.getSituacionByNombre(nombresOcupacion[payload.ocupacion]);

    if (!situacion) {
      this.throwValidationError('La situación ocupacional indicada no existe.', 400);
    }

    const estadoInicial = await this.solicitudRepo.getEstadoById(1);

    if (!estadoInicial) {
      this.throwValidationError('No existe un estado inicial de solicitud configurado.', 500);
    }

    const alta = await this.solicitudRepo.create({
      id_inmueble: payload.id_inmueble,
      id_locador: inmueble.id_locador,
      id_locatario: user.id,
      id_estado_solicitud: estadoInicial.id,
      id_situacion_ocupacional: situacion.id,
      mensaje: mensaje || null,
      telefono: telefonoCanonico.slice(1),
      email: payload.email.trim().toLowerCase(),
      ingresos_aprox: ingresos,
      cantidad_personas: payload.convivientes,
      posee_mascotas: payload.mascotas,
      detalles_mascotas: payload.mascotas ? (payload.detalle_mascotas?.trim() ?? null) : null,
      acepta_condiciones: payload.acepta_condiciones
    }, [], pdfsMetadata);

    // Otro envío simultáneo pudo ganar después del control de más arriba.
    if (!alta.success) {
      if (pdfsMetadata.length > 0) {
        await this.solicitudRepo.eliminarGarantiasPdf(pdfsMetadata.map(pdf => pdf.storage_path));
      }
      this.throwValidationError(alta.message, alta.statusCode, alta.codigo);
    }

    const solicitudCompleta = await this.solicitudRepo.findByIdWithRelations(alta.id);

    if (!solicitudCompleta) {
      this.throwValidationError('No se pudo recuperar la solicitud creada.', 500);
    }

    return solicitudCompleta;
  }

  async getMisSolicitudes(
    user: AuthenticatedUser,
    filtros: FiltrosMisSolicitudesDTO = {}
  ): Promise<SolicitudResponse[]> {
    if (!user?.id) {
      this.throwValidationError('Debe iniciar sesión para consultar sus solicitudes.', 401);
    }

    if (filtros.inmueble !== undefined && (!Number.isInteger(filtros.inmueble) || filtros.inmueble < 1)) {
      this.throwValidationError('El filtro inmueble debe ser un entero positivo.', 400);
    }

    return this.solicitudRepo.findByLocatarioId(user.id, filtros);
  }

  async getSolicitudesRecibidas(
    user: AuthenticatedUser,
    filtros: FiltrosMisSolicitudesDTO = {}
  ): Promise<SolicitudResponse[]> {
    if (!user?.id) {
      this.throwValidationError('Debe iniciar sesión para consultar las solicitudes recibidas.', 401);
    }

    if (!user.roles.includes('locador')) {
      this.throwValidationError('Se requiere el rol locador para consultar las solicitudes recibidas.', 403);
    }

    if (filtros.inmueble !== undefined && (!Number.isInteger(filtros.inmueble) || filtros.inmueble < 1)) {
      this.throwValidationError('El filtro inmueble debe ser un entero positivo.', 400);
    }

    return this.solicitudRepo.findByLocadorId(user.id, filtros);
  }

  async aceptarSolicitud(
    user: AuthenticatedUser,
    idSolicitud: number
  ): Promise<SolicitudResponse> {
    return this.cambiarEstadoPorLocador(user, idSolicitud, 2);
  }

  async rechazarSolicitud(
    user: AuthenticatedUser,
    idSolicitud: number,
    payload: RechazarSolicitudRequest
  ): Promise<SolicitudResponse> {
    const mensajeRechazo = payload.mensaje_rechazo?.trim() ?? null;

    if (mensajeRechazo && mensajeRechazo.length > 200) {
      this.throwValidationError('El mensaje de rechazo no puede superar los 200 caracteres.', 400);
    }

    return this.cambiarEstadoPorLocador(user, idSolicitud, 3, mensajeRechazo);
  }

  async cancelarSolicitud(
    user: AuthenticatedUser,
    idSolicitud: number
  ): Promise<SolicitudResponse> {
    if (!user?.id) {
      this.throwValidationError('Debe iniciar sesión para cancelar la solicitud.', 401);
    }

    if (!Number.isInteger(idSolicitud) || idSolicitud < 1) {
      this.throwValidationError('El identificador de la solicitud no es válido.', 400);
    }

    const solicitud = await this.solicitudRepo.findById(idSolicitud);

    if (!solicitud || solicitud.id_locatario !== user.id) {
      this.throwValidationError('La solicitud no existe o no pertenece al locatario.', 404);
    }

    if (solicitud.id_estado_solicitud !== 1) {
      this.throwValidationError('Solo se pueden cancelar solicitudes pendientes.', 409);
    }

    const cancelada = await this.solicitudRepo.cancelarPorLocatario(idSolicitud, user.id);

    if (!cancelada) {
      this.throwValidationError('La solicitud ya no está pendiente.', 409);
    }

    return cancelada;
  }

  private async cambiarEstadoPorLocador(
    user: AuthenticatedUser,
    idSolicitud: number,
    idEstadoSolicitud: 2 | 3,
    mensajeRechazo: string | null = null
  ): Promise<SolicitudResponse> {
    if (!user?.id) {
      this.throwValidationError('Debe iniciar sesión para modificar la solicitud.', 401);
    }

    if (!user.roles.includes('locador')) {
      this.throwValidationError('Se requiere el rol locador para modificar solicitudes.', 403);
    }

    if (!Number.isInteger(idSolicitud) || idSolicitud < 1) {
      this.throwValidationError('El identificador de la solicitud no es válido.', 400);
    }

    const solicitud = await this.solicitudRepo.findById(idSolicitud);

    if (!solicitud || solicitud.id_locador !== user.id) {
      this.throwValidationError('La solicitud no existe o no pertenece al locador.', 404);
    }

    if (solicitud.id_estado_solicitud !== 1) {
      this.throwValidationError('Solo se pueden modificar solicitudes pendientes.', 409);
    }

    if (idEstadoSolicitud === 2) {
      // Regla del equipo: el locador elige a un solo locatario por propiedad (ver `aceptar`).
      const resultado = await this.solicitudRepo.aceptar(idSolicitud, user.id);

      if (!resultado.success) {
        this.throwValidationError(resultado.message, resultado.statusCode, resultado.codigo);
      }

      const aceptada = await this.solicitudRepo.findByIdWithRelations(idSolicitud);

      if (!aceptada) {
        this.throwValidationError('No se pudo recuperar la solicitud aceptada.', 500);
      }

      return aceptada;
    }

    const actualizada = await this.solicitudRepo.updateEstado(
      idSolicitud,
      user.id,
      idEstadoSolicitud,
      mensajeRechazo
    );

    if (!actualizada) {
      this.throwValidationError('La solicitud dejó de estar pendiente.', 409);
    }

    return actualizada;
  }
}

export const solicitudService = new SolicitudService();
