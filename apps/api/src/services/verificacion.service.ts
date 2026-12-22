/**
 * US-45 Acreditar identidad: el usuario sube las fotos de su DNI y las envía a revisión. También da las
 * URL para subir la documentación de titularidad de una propiedad (US-01).
 *
 * Cómo se usa: 1) pide una URL de subida por cada foto, 2) el navegador las sube directo a Storage
 * (Vercel no acepta cuerpos de más de 4,5 MB) y 3) envía las dos rutas. Recién ahí se genera la
 * solicitud para el administrador; registrarse no genera nada.
 *
 * Quién lo usa: `verificacion.controller.ts`. Contra qué: `verificacion.repository.ts`.
 */
import { createHash, randomUUID } from 'crypto';

import type { FotoDniInput, IdentidadDTO, UrlSubidaDocumentoDTO } from '../dtos';
import type { AuthenticatedUser } from '../gateway/middlewares/auth.middleware';
import {
  DocumentoVerificacion,
  IdentidadRow,
  IVerificacionRepository,
  verificacionRepository,
} from '../repositories/verificacion.repository';
import { exigirIdentidadAcreditada } from './identidad-acreditada';
import {
  MAX_DOCUMENTO_BYTES,
  nuevaRutaDni,
  nuevaRutaTitularidad,
  validarArchivoFoto,
  validarEnvioIdentidad,
  validarFormatoFoto,
  validarFormatoTitularidad,
} from './verificacion-documento.validacion';

/** Acreditan su identidad locadores y locatarios. El administrador no: es quien las revisa. */
export function acreditaIdentidad(roles: readonly string[]): boolean {
  return roles.some(rol => rol === 'locador' || rol === 'locatario');
}

/**
 * Lo que el usuario ve de su identidad. La base conserva el último rechazo aunque la solicitud se haya
 * reabierto (lo ve el administrador); al usuario se le muestra solo lo que corresponde a su estado.
 * La usan `GET /verificaciones/identidad` (US-45) y `GET /usuarios/me` (US-20).
 */
export function aIdentidadDTO(fila: IdentidadRow): IdentidadDTO {
  const resuelta = fila.estado === 'aprobada' || fila.estado === 'rechazada';
  return {
    estado: fila.estado,
    motivo_rechazo: fila.estado === 'rechazada' ? fila.motivo_rechazo : null,
    fecha_envio: fila.estado === 'sin_acreditar' ? null : fila.fecha_envio,
    fecha_resolucion: resuelta ? fila.fecha_resolucion : null,
  };
}

export interface EnvioIdentidad {
  /** 201 en el primer envío, 200 si se reabrió la solicitud. */
  statusCode: number;
  message: string;
  identidad: IdentidadDTO;
}

export class VerificacionService {
  constructor(private readonly repo: IVerificacionRepository = verificacionRepository) {}

  private fallar(message: string, statusCode: number, codigo?: string): never {
    throw Object.assign(new Error(message), { statusCode, ...(codigo ? { codigo } : {}) });
  }

  private exigirLocadorOLocatario(user: AuthenticatedUser): void {
    if (!user?.id) {
      this.fallar('Debe iniciar sesión para acreditar su identidad.', 401);
    }
    if (!acreditaIdentidad(user.roles)) {
      this.fallar('Solo los locadores y locatarios acreditan su identidad.', 403);
    }
  }

  private async buscarIdentidad(user: AuthenticatedUser): Promise<IdentidadRow> {
    const identidad = await this.repo.findIdentidad(user.id);
    return identidad ?? this.fallar('No se encontró el perfil del usuario autenticado.', 404);
  }

  /**
   * Corta antes de subir o descargar archivos. La función SQL repite el control con el usuario
   * bloqueado, que es el que vale si llegan dos envíos a la vez.
   */
  private async exigirQuePuedaEnviar(user: AuthenticatedUser): Promise<void> {
    const { estado } = await this.buscarIdentidad(user);
    if (estado === 'pendiente') {
      this.fallar('Tu identidad ya está en revisión.', 409, 'IDENTIDAD_EN_REVISION');
    }
    if (estado === 'aprobada') {
      this.fallar('Tu identidad ya está acreditada.', 409, 'IDENTIDAD_YA_ACREDITADA');
    }
  }

  async obtenerIdentidad(user: AuthenticatedUser): Promise<IdentidadDTO> {
    this.exigirLocadorOLocatario(user);
    return aIdentidadDTO(await this.buscarIdentidad(user));
  }

  async urlSubidaDni(user: AuthenticatedUser, formato: unknown): Promise<UrlSubidaDocumentoDTO> {
    this.exigirLocadorOLocatario(user);
    const formatoValido = validarFormatoFoto(formato);
    await this.exigirQuePuedaEnviar(user);

    const subida = await this.repo.crearUrlSubida(nuevaRutaDni(user.authUserId, randomUUID(), formatoValido));
    return { ...subida, tamano_maximo_bytes: MAX_DOCUMENTO_BYTES };
  }

  /**
   * US-01: URL para subir un documento de titularidad antes de registrar la propiedad. Se pide una por
   * archivo (hasta 5) y las rutas se envían en `documentos_titularidad` de `POST /inmuebles`.
   * Exige la identidad acreditada para no dejar subir archivos a quien no va a poder publicar.
   */
  async urlSubidaTitularidad(user: AuthenticatedUser, formato: unknown): Promise<UrlSubidaDocumentoDTO> {
    this.exigirLocadorOLocatario(user);
    const formatoValido = validarFormatoTitularidad(formato);
    await exigirIdentidadAcreditada(this.repo, user.id, 'publicar una propiedad');

    const subida = await this.repo.crearUrlSubida(
      nuevaRutaTitularidad(user.authUserId, randomUUID(), formatoValido)
    );
    return { ...subida, tamano_maximo_bytes: MAX_DOCUMENTO_BYTES };
  }

  async enviarIdentidad(user: AuthenticatedUser, cuerpo: unknown): Promise<EnvioIdentidad> {
    this.exigirLocadorOLocatario(user);
    const { frente, dorso } = validarEnvioIdentidad(cuerpo, user.authUserId);
    await this.exigirQuePuedaEnviar(user);

    const documentos = [await this.revisarFoto(frente, 'frente'), await this.revisarFoto(dorso, 'dorso')];
    if (documentos[0].sha256 === documentos[1].sha256) {
      this.fallar('El frente y el dorso del DNI deben ser dos fotos distintas.', 400);
    }

    const resultado = await this.repo.enviarIdentidad(user.id, documentos);
    if (!resultado.success) {
      // NOTA: acá no se borran las fotos. Si llegaron dos envíos iguales a la vez, el otro ya las registró.
      this.fallar(resultado.message, resultado.statusCode, resultado.codigo);
    }

    await this.repo.eliminarArchivos(resultado.rutas_reemplazadas ?? []);

    return {
      statusCode: resultado.statusCode,
      message: resultado.message,
      identidad: aIdentidadDTO(await this.buscarIdentidad(user)),
    };
  }

  /** Descarga una foto subida y la valida. Si no sirve, la borra de Storage. */
  private async revisarFoto(foto: FotoDniInput, lado: 'frente' | 'dorso'): Promise<DocumentoVerificacion> {
    const archivo = await this.repo.descargar(foto.path);
    if (!archivo) {
      return this.fallar(`No encontramos la foto del ${lado}. Volvé a subirla.`, 400);
    }

    try {
      return {
        tipo: lado === 'frente' ? 'dni_frente' : 'dni_dorso',
        storage_path: foto.path,
        nombre_original: foto.nombre,
        formato: validarArchivoFoto(archivo, lado),
        tamano_bytes: archivo.length,
        sha256: createHash('sha256').update(archivo).digest('hex'),
      };
    } catch (error) {
      await this.repo.eliminarArchivos([foto.path]);
      throw error;
    }
  }
}

export const verificacionService = new VerificacionService();
