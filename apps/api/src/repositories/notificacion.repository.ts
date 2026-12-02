/**
 * Acceso a la tabla `notificacion` (US-22 y US-23).
 *
 * No inserta: los avisos los crean los triggers y funciones SQL. Todas las consultas filtran por
 * `id_usuario`, así nadie lee ni modifica avisos ajenos.
 */
import { getSupabaseAdmin } from '../config/supabase';
import type { NotificacionDTO, TipoNotificacionDTO } from '../dtos';

/** Columnas que se devuelven: `id_usuario` no sale de la API. */
const COLUMNAS =
  'id, rol_destino, tipo, titulo, mensaje, id_inmueble, id_solicitud, id_reclamo, id_contrato, ' +
  'id_cobro, id_conversacion, cantidad, leida, fecha_lectura, fecha_creacion, fecha_actualizacion';

export interface INotificacionRepository {
  listar(
    idUsuario: number,
    soloNoLeidas: boolean,
    desde: number,
    limite: number,
    tipos?: readonly TipoNotificacionDTO[]
  ): Promise<NotificacionDTO[]>;
  contar(idUsuario: number, soloNoLeidas: boolean, tipos?: readonly TipoNotificacionDTO[]): Promise<number>;
  findPropia(id: number, idUsuario: number): Promise<NotificacionDTO | null>;
  marcarLeida(id: number, idUsuario: number): Promise<void>;
  marcarTodasLeidas(idUsuario: number): Promise<number>;
  marcarLeidasDeConversacion(idUsuario: number, idConversacion: number): Promise<void>;
}

export class NotificacionRepository implements INotificacionRepository {
  async listar(
    idUsuario: number,
    soloNoLeidas: boolean,
    desde: number,
    limite: number,
    tipos?: readonly TipoNotificacionDTO[]
  ): Promise<NotificacionDTO[]> {
    let consulta = getSupabaseAdmin().from('notificacion').select(COLUMNAS).eq('id_usuario', idUsuario);
    if (soloNoLeidas) consulta = consulta.eq('leida', false);
    if (tipos) consulta = consulta.in('tipo', [...tipos]);

    const { data, error } = await consulta
      .order('fecha_actualizacion', { ascending: false })
      .order('id', { ascending: false })
      .range(desde, desde + limite - 1);

    if (error) throw error;
    return (data ?? []) as unknown as NotificacionDTO[];
  }

  async contar(
    idUsuario: number,
    soloNoLeidas: boolean,
    tipos?: readonly TipoNotificacionDTO[]
  ): Promise<number> {
    let consulta = getSupabaseAdmin()
      .from('notificacion')
      .select('id', { count: 'exact', head: true })
      .eq('id_usuario', idUsuario);
    if (soloNoLeidas) consulta = consulta.eq('leida', false);
    if (tipos) consulta = consulta.in('tipo', [...tipos]);

    const { count, error } = await consulta;
    if (error) throw error;
    return count ?? 0;
  }

  async findPropia(id: number, idUsuario: number): Promise<NotificacionDTO | null> {
    const { data, error } = await getSupabaseAdmin()
      .from('notificacion')
      .select(COLUMNAS)
      .eq('id', id)
      .eq('id_usuario', idUsuario)
      .maybeSingle();

    if (error) throw error;
    return (data as unknown as NotificacionDTO | null) ?? null;
  }

  /** Solo actualiza si estaba sin leer: así se conserva la primera fecha de lectura. */
  async marcarLeida(id: number, idUsuario: number): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from('notificacion')
      .update({ leida: true, fecha_lectura: new Date().toISOString() })
      .eq('id', id)
      .eq('id_usuario', idUsuario)
      .eq('leida', false);

    if (error) throw error;
  }

  async marcarTodasLeidas(idUsuario: number): Promise<number> {
    const { count, error } = await getSupabaseAdmin()
      .from('notificacion')
      .update({ leida: true, fecha_lectura: new Date().toISOString() }, { count: 'exact' })
      .eq('id_usuario', idUsuario)
      .eq('leida', false);

    if (error) throw error;
    return count ?? 0;
  }

  /** Marca el aviso de mensajes de una conversación. Los demás avisos del reclamo no se tocan. */
  async marcarLeidasDeConversacion(idUsuario: number, idConversacion: number): Promise<void> {
    const { error } = await getSupabaseAdmin()
      .from('notificacion')
      .update({ leida: true, fecha_lectura: new Date().toISOString() })
      .eq('id_usuario', idUsuario)
      .eq('id_conversacion', idConversacion)
      .eq('tipo', 'mensaje_nuevo')
      .eq('leida', false);

    if (error) throw error;
  }
}

export const notificacionRepository = new NotificacionRepository();
