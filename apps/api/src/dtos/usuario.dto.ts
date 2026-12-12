import type { Usuario } from '@rentar/shared-types';

import type { IdentidadDTO } from './verificacion.dto';

/** Contrato que bloquea nombre, apellido y DNI (US-21). */
export interface BloqueoIdentidadDTO {
  codigo: string | null;
  estado: 'vigente' | 'pendiente_firma';
}

/**
 * Perfil que devuelven `GET` y `PATCH /usuarios/me`: el usuario, el bloqueo de identidad (US-21) y el
 * estado de la acreditación de identidad (US-20, US-45). `identidad` es `null` para el administrador,
 * que no acredita su identidad. Las fotos del DNI no se incluyen: solo las ve el administrador.
 */
export type PerfilUsuarioDTO = Usuario & {
  bloqueo_identidad: BloqueoIdentidadDTO | null;
  identidad: IdentidadDTO | null;
};

export type { Rol as RolDTO, UsuarioXRol as UsuarioXRolDTO } from '@rentar/shared-types';
export type { 
    CreateUsuarioPayload as CreateUsuarioDTO, 
    Usuario as UsuarioDTO,
    UpdateUsuarioPayload as UpdateUsuarioDTO
} from '@rentar/shared-types';
 
