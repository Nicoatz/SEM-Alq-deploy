import { CreateUsuarioDTO, UsuarioDTO, UpdateUsuarioDTO} from '../dtos';
import type { PerfilUsuarioDTO } from '../dtos/usuario.dto';
import { IUsuarioRepository, usuarioRepository } from '../repositories/usuario.repository';
import {IContratoRepository,contratoRepository} from '../repositories/contrato.repository';
import { IVerificacionRepository, verificacionRepository } from '../repositories/verificacion.repository';
import { aIdentidadDTO, acreditaIdentidad } from './verificacion.service';

export class UsuarioService {
  constructor(
    private readonly repository: IUsuarioRepository = usuarioRepository,
    private readonly contratos: IContratoRepository = contratoRepository,
    private readonly verificaciones: IVerificacionRepository = verificacionRepository
  ) {}

  async registrar(data: CreateUsuarioDTO): Promise<UsuarioDTO> {
    const requiredFields: Array<keyof CreateUsuarioDTO> = [
      'nombre',
      'apellido',
      'email',
      'contraseña',
      'confirmar_contraseña',
      'telefono',
      'numero_documento',
      'fecha_nacimiento'
    ];

    for (const field of requiredFields) {
      if (typeof data[field] !== 'string' || !data[field].trim()) {
        const error = new Error(`El campo '${field}' es obligatorio.`);
        (error as any).statusCode = 400;
        throw error;
      }
    }

    
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      const error = new Error('El email no tiene un formato válido.');
      (error as any).statusCode = 400;
      throw error;
    }

    if (!/^(?=.*[a-z])(?=.*[A-Z])[A-Za-z0-9]{8,}$/.test(data.contraseña)) {
      const error = new Error(
        'La contraseña debe ser alfanumérica, tener al menos 8 caracteres, una mayúscula y una minúscula.'
      );
      (error as any).statusCode = 400;
      throw error;
    }

    if (data.contraseña !== data.confirmar_contraseña) {
      const error = new Error('La confirmación de contraseña no coincide.');
      (error as any).statusCode = 400;
      throw error;
    }

    if (data.acepta_terminos !== true) {
      const error = new Error('Debe aceptar los términos y condiciones.');
      (error as any).statusCode = 400;
      throw error;
    }

    return this.repository.create({
      ...data,
      email: data.email.trim().toLowerCase()
    });
  }

  /**
   * Completa el perfil con:
   * - US-21: el contrato que bloquea nombre, apellido y DNI (o `null`), para que el front lo avise
   *   antes de editar.
   * - US-20: el estado de la identidad, con el motivo si fue rechazada (mismos datos que
   *   `GET /verificaciones/identidad`). `null` para el administrador, que no la acredita.
   */
  private async completarPerfil(usuario: UsuarioDTO, roles: readonly string[]): Promise<PerfilUsuarioDTO> {
    const [bloqueo, identidad] = await Promise.all([
      this.contratos.findContratoQueBloqueaEdicion(usuario.id),
      acreditaIdentidad(roles) ? this.verificaciones.findIdentidad(usuario.id) : Promise.resolve(null),
    ]);
    return {
      ...usuario,
      bloqueo_identidad: bloqueo,
      identidad: identidad ? aIdentidadDTO(identidad) : null,
    };
  }

  async obtenerMiPerfil(authUserId: string, roles: readonly string[]): Promise<PerfilUsuarioDTO> {
    const usuario = await this.repository.findByAuthUserId(authUserId);
  
    if (!usuario) {
      const error = new Error('No se encontró el perfil del usuario autenticado.');
      (error as any).statusCode = 404;
      throw error;
    }
  
    return this.completarPerfil(usuario, roles);
  }

  
  

  async actualizarMiPerfil(
    authUserId: string,
    data: UpdateUsuarioDTO,
    roles: readonly string[]
  ): Promise<PerfilUsuarioDTO> {
    const camposPermitidos = [
      'nombre',
      'apellido',
      'numero_documento',
      'telefono',
      'fecha_nacimiento',
      'email'
    ];
  
    const camposEnviados = Object.keys(data);
  
    if (camposEnviados.length === 0) {
      const error = new Error('Debe enviar al menos un campo para actualizar.');
      (error as any).statusCode = 400;
      throw error;
    }
  
    const camposInvalidos = camposEnviados.filter(
      campo => !camposPermitidos.includes(campo)
    );
  
    if (camposInvalidos.length > 0) {
      const error = new Error(
        `No se permite actualizar los campos: ${camposInvalidos.join(', ')}.`
      );
      (error as any).statusCode = 400;
      throw error;
    }
  
    // Validar que todos los campos enviados sean textos no vacíos.
    for (const [campo, valor] of Object.entries(data)) {
      if (typeof valor !== 'string' || !valor.trim()) {
        const error = new Error(
          `El campo '${campo}' debe ser un texto no vacío.`
        );
        (error as any).statusCode = 400;
        throw error;
      }
    }
  
    // Validar nombre: entre 2 y 100 caracteres y caracteres permitidos.
    if (data.nombre !== undefined) {
      const nombre = data.nombre.trim();
  
      if (nombre.length < 2 || nombre.length > 100) {
        const error = new Error(
          'El nombre debe tener entre 2 y 100 caracteres.'
        );
        (error as any).statusCode = 400;
        throw error;
      }
  
      if (!/^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(nombre)) {
        const error = new Error(
          'El nombre solo puede contener letras, espacios, guiones y apóstrofes.'
        );
        (error as any).statusCode = 400;
        throw error;
      }
    }
  
    // Validar apellido: entre 2 y 100 caracteres y caracteres permitidos.
    if (data.apellido !== undefined) {
      const apellido = data.apellido.trim();
  
      if (apellido.length < 2 || apellido.length > 100) {
        const error = new Error(
          'El apellido debe tener entre 2 y 100 caracteres.'
        );
        (error as any).statusCode = 400;
        throw error;
      }
  
      if (!/^[\p{L}\p{M}]+(?:[ '\u2019-][\p{L}\p{M}]+)*$/u.test(apellido)) {
        const error = new Error(
          'El apellido solo puede contener letras, espacios, guiones y apóstrofes.'
        );
        (error as any).statusCode = 400;
        throw error;
      }
    }
  
    // Validar correo: mismo formato que el registro y US-35 (nombre@dominio.extension).
    // US-21: el cambio se aplica de inmediato, sin enlace de confirmación. La unicidad
    // la resuelve el repositorio (409 EMAIL_DUPLICADO).
    if (data.email !== undefined) {
      const email = data.email.trim();

      if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        const error = new Error('El correo electrónico no tiene un formato válido.');
        (error as any).statusCode = 400;
        throw error;
      }
    }
  
    // Validar DNI: únicamente 7 u 8 dígitos.
    if (
      data.numero_documento !== undefined &&
      !/^\d{7,8}$/.test(data.numero_documento.trim())
    ) {
      const error = new Error(
        'El DNI debe contener únicamente números y tener 7 u 8 dígitos.'
      );
      (error as any).statusCode = 400;
      throw error;
    }
  
    // Bloquear cambios de nombre, apellido o DNI si tiene contratos
    // vigentes o pendientes de firma.
    const modificaDatosRestringidos =
      data.nombre !== undefined ||
      data.apellido !== undefined ||
      data.numero_documento !== undefined;
  
    if (modificaDatosRestringidos) {
      const usuario = await this.repository.findByAuthUserId(authUserId);
  
      if (!usuario) {
        const error = new Error(
          'No se encontró el perfil del usuario autenticado.'
        );
        (error as any).statusCode = 404;
        throw error;
      }
  
      const tieneContrato = await this.contratos
        .tieneContratoQueBloqueaEdicion(usuario.id);
  
      if (tieneContrato) {
        const error = new Error(
          'No se puede modificar el nombre, apellido o DNI porque el usuario participa en un contrato vigente o pendiente de firma.'
        );
        (error as any).statusCode = 409;
        // `codigo` viaja en el sobre de error (error.middleware.ts): el front distingue
        // este 409 del de DNI repetido sin leer el texto.
        (error as any).codigo = 'IDENTIDAD_BLOQUEADA_POR_CONTRATO';
        throw error;
      }
    }

    // Validar teléfono: entre 10 y 15 dígitos, sin símbolos.
    if (
      data.telefono !== undefined &&
      !/^[1-9]\d{9,14}$/.test(data.telefono.trim())
    ) {
      const error = new Error(
        'El teléfono debe contener entre 10 y 15 dígitos numéricos, sin prefijos ni símbolos.'
      );
      (error as any).statusCode = 400;
      throw error;
    }
  
    // Validar fecha de nacimiento y edad mínima de 18 años.
    if (data.fecha_nacimiento !== undefined) {
      const fechaNacimiento = data.fecha_nacimiento.trim();
  
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fechaNacimiento)) {
        const error = new Error(
          'La fecha de nacimiento debe tener el formato AAAA-MM-DD.'
        );
        (error as any).statusCode = 400;
        throw error;
      }
  
      const fecha = new Date(`${fechaNacimiento}T00:00:00.000Z`);
  
      if (
        Number.isNaN(fecha.getTime()) ||
        fecha.toISOString().slice(0, 10) !== fechaNacimiento
      ) {
        const error = new Error('La fecha de nacimiento no es válida.');
        (error as any).statusCode = 400;
        throw error;
      }
  
      const hoy = new Date();
      let edad = hoy.getUTCFullYear() - fecha.getUTCFullYear();
  
      const aunNoCumplio =
        hoy.getUTCMonth() < fecha.getUTCMonth() ||
        (
          hoy.getUTCMonth() === fecha.getUTCMonth() &&
          hoy.getUTCDate() < fecha.getUTCDate()
        );
  
      if (aunNoCumplio) edad--;
  
      if (edad < 18) {
        const error = new Error(
          'Para actualizar la fecha de nacimiento, el usuario debe tener al menos 18 años.'
        );
        (error as any).statusCode = 400;
        throw error;
      }
    }
  
    // US-21: nombre, apellido, DNI y fecha de nacimiento son los datos que el administrador compara con
    // las fotos del DNI. Con la identidad en revisión no se pueden cambiar. Solo cuenta si el valor cambia
    // de verdad. El trigger `trg_identidad_al_modificar_datos` repite el control en la base, y con la
    // identidad acreditada la deja "sin acreditar" al guardar.
    const tocaDatosDelDni =
      data.nombre !== undefined ||
      data.apellido !== undefined ||
      data.numero_documento !== undefined ||
      data.fecha_nacimiento !== undefined;

    if (tocaDatosDelDni) {
      const usuario = await this.repository.findByAuthUserId(authUserId);
      const cambia = (nuevo: string | undefined, actual: string | null | undefined): boolean =>
        nuevo !== undefined && nuevo.trim() !== (actual ?? '');

      if (
        usuario &&
        (cambia(data.nombre, usuario.nombre) ||
          cambia(data.apellido, usuario.apellido) ||
          cambia(data.numero_documento, usuario.numero_documento) ||
          cambia(data.fecha_nacimiento, usuario.fecha_nacimiento))
      ) {
        const identidad = await this.verificaciones.findIdentidad(usuario.id);
        if (identidad?.estado === 'pendiente') {
          const error = new Error(
            'No se puede modificar el nombre, el apellido, el DNI ni la fecha de nacimiento mientras la identidad está en revisión.'
          );
          (error as any).statusCode = 409;
          (error as any).codigo = 'IDENTIDAD_EN_REVISION';
          throw error;
        }
      }
    }

    // Preparar los datos limpios para actualizar.
    const datosActualizados: UpdateUsuarioDTO = {};
  
    for (const [campo, valor] of Object.entries(data)) {
      (datosActualizados as Record<string, unknown>)[campo] =
        typeof valor === 'string' ? valor.trim() : valor;
    }

    // El correo se guarda siempre en minúsculas, igual que en el registro.
    if (datosActualizados.email !== undefined) {
      datosActualizados.email = datosActualizados.email.toLowerCase();
    }
  
    const actualizado = await this.repository.updateByAuthUserId(
      authUserId,
      datosActualizados
    );
    return this.completarPerfil(actualizado, roles);
  }
  

}

export const usuarioService = new UsuarioService();