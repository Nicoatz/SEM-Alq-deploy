/**
 * Consulta de notificaciones propias (US-22 y US-23).
 *
 * Quién lo usa: `notificacion.controller.ts`. Contra qué: `notificacion.repository.ts`.
 */
import { TIPOS_POR_CATEGORIA } from '../dtos';
import type {
  FiltrosNotificacionesDTO,
  NotificacionDTO,
  NotificacionesResultadoDTO,
} from '../dtos';
import type { AuthenticatedUser } from '../gateway/middlewares/auth.middleware';
import { INotificacionRepository, notificacionRepository } from '../repositories/notificacion.repository';

export const LIMITE_NOTIFICACIONES_POR_DEFECTO = 20;

export class NotificacionService {
  constructor(private readonly repo: INotificacionRepository = notificacionRepository) {}

  private throwError(message: string, statusCode: number): never {
    const error = new Error(message) as Error & { statusCode: number };
    error.statusCode = statusCode;
    throw error;
  }

  private exigirSesion(user: AuthenticatedUser): void {
    if (!user?.id) {
      this.throwError('Debe iniciar sesión para consultar sus notificaciones.', 401);
    }
  }

  /** Lista paginada, de la más nueva a la más antigua. */
  async listar(user: AuthenticatedUser, filtros: FiltrosNotificacionesDTO = {}): Promise<NotificacionesResultadoDTO> {
    this.exigirSesion(user);

    const page = filtros.page ?? 1;
    const limit = filtros.limit ?? LIMITE_NOTIFICACIONES_POR_DEFECTO;
    const soloNoLeidas = filtros.estado === 'no_leidas';
    const desde = (page - 1) * limit;
    const tipos = filtros.categoria ? TIPOS_POR_CATEGORIA[filtros.categoria] : undefined;

    // `no_leidas` es siempre el total del usuario: no depende de los filtros.
    const [total, noLeidas] = await Promise.all([
      this.repo.contar(user.id, soloNoLeidas, tipos),
      this.repo.contar(user.id, true),
    ]);

    // Pedir un rango más allá del total es un error en Supabase: esa página está vacía.
    const items = desde < total ? await this.repo.listar(user.id, soloNoLeidas, desde, limit, tipos) : [];

    return { items, total, no_leidas: noLeidas, page, limit };
  }

  async contarNoLeidas(user: AuthenticatedUser): Promise<number> {
    this.exigirSesion(user);
    return this.repo.contar(user.id, true);
  }

  /** Marca una notificación propia. Repetirlo no cambia nada. Ajena o inexistente: 404. */
  async marcarLeida(user: AuthenticatedUser, id: number): Promise<NotificacionDTO> {
    this.exigirSesion(user);

    await this.repo.marcarLeida(id, user.id);
    const notificacion = await this.repo.findPropia(id, user.id);

    if (!notificacion) {
      this.throwError('No encontramos esta notificación.', 404);
    }

    return notificacion;
  }

  async marcarTodasLeidas(user: AuthenticatedUser): Promise<number> {
    this.exigirSesion(user);
    return this.repo.marcarTodasLeidas(user.id);
  }
}

export const notificacionService = new NotificacionService();
