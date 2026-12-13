/**
 * Exige la identidad acreditada (US-45) para las acciones que la piden: solicitar un alquiler (US-35) y,
 * más adelante, publicar una propiedad (US-01).
 *
 * Quién lo usa: `solicitud.service.ts`. Contra qué: `verificacion.repository.ts#findIdentidad`.
 */
import type { EstadoIdentidadDTO } from '../dtos';
import type { IVerificacionRepository } from '../repositories/verificacion.repository';

/** Código del 403. El front lee el estado y el motivo de `GET /usuarios/me` (US-20) para el aviso. */
export const CODIGO_IDENTIDAD_NO_VERIFICADA = 'IDENTIDAD_NO_VERIFICADA';

export type AccionConIdentidad = 'solicitar un alquiler' | 'publicar una propiedad';

/** Qué le falta al usuario, según el estado de su identidad (criterio de US-35 y US-01). */
function motivo(estado: Exclude<EstadoIdentidadDTO, 'aprobada'>, accion: AccionConIdentidad): string {
  switch (estado) {
    case 'pendiente':
      return `Tu identidad está en revisión. Vas a poder ${accion} cuando un administrador la apruebe.`;
    case 'rechazada':
      return `Tu identidad fue rechazada. Para ${accion}, revisá el motivo en Mi perfil y volvé a cargar las fotos de tu DNI.`;
    default:
      return `Para ${accion} tenés que acreditar tu identidad. Cargá las fotos de tu DNI en Mi perfil.`;
  }
}

/**
 * Lanza 403 con `codigo: IDENTIDAD_NO_VERIFICADA` si la identidad no está acreditada.
 * NOTA: es un control previo, no atómico con lo que se guarda después. Si la identidad deja de estar
 * acreditada justo en el medio (por ejemplo, cambia el nombre en otra pestaña, US-21), la acción ya
 * estaba permitida cuando empezó; no se justifica una función SQL por ese caso.
 */
export async function exigirIdentidadAcreditada(
  repo: Pick<IVerificacionRepository, 'findIdentidad'>,
  idUsuario: number,
  accion: AccionConIdentidad
): Promise<void> {
  const identidad = await repo.findIdentidad(idUsuario);
  const estado = identidad?.estado ?? 'sin_acreditar';
  if (estado === 'aprobada') return;

  throw Object.assign(new Error(motivo(estado, accion)), {
    statusCode: 403,
    codigo: CODIGO_IDENTIDAD_NO_VERIFICADA,
  });
}
