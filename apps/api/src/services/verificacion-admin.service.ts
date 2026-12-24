/**
 * US-46 Consultar solicitudes de verificación: lista, cantidad de pendientes y detalle para el administrador.
 * US-47 Aprobar o rechazar la identidad de un usuario.
 * US-48 Aprobar o rechazar el alta de una propiedad.
 *
 * Una sola lista para las de identidad (US-45) y las de propiedades (US-01). El DNI y los documentos solo
 * aparecen en el detalle, y los documentos se abren con enlaces que vencen a los pocos minutos.
 *
 * Quién lo usa: `verificacion-admin.controller.ts`. Contra qué: `verificacion-admin.repository.ts`.
 * El rol de administrador lo exige la ruta (`requireRole('administrador')`).
 */
import { MAX_MOTIVO_RECHAZO } from '../dtos';
import type {
  DecisionVerificacionDTO,
  DocumentoVerificacionDTO,
  FiltrosVerificacionesDTO,
  PendientesVerificacionDTO,
  PropiedadVerificacionDTO,
  VerificacionDetalleDTO,
  VerificacionesResultadoDTO,
  VerificacionListadoItemDTO,
} from '../dtos';
import {
  DocumentoFila,
  InmuebleResumenFila,
  IVerificacionAdminRepository,
  verificacionAdminRepository,
} from '../repositories/verificacion-admin.repository';

/** La lista se muestra de a 20 solicitudes (criterio de US-46). */
export const SOLICITUDES_POR_PAGINA = 20;

/** Vigencia de los enlaces a los documentos: lo justo para abrirlos desde el detalle. */
export const SEGUNDOS_ENLACE_DOCUMENTO = 300;

/** El frente primero, después el dorso y por último la titularidad, en el orden en que se subieron. */
const ORDEN_DOCUMENTO: Record<DocumentoFila['tipo'], number> = { dni_frente: 0, dni_dorso: 1, titularidad: 2 };

/** "Av. Colón 1234, piso 3B, Alberdi, Córdoba". */
export function direccionCompleta(inmueble: InmuebleResumenFila): string {
  const piso = inmueble.piso?.trim() ? `, piso ${inmueble.piso.trim()}` : '';
  return `${inmueble.direccion} ${inmueble.numero}${piso}, ${inmueble.barrio}, ${inmueble.ciudad}`;
}

export class VerificacionAdminService {
  constructor(private readonly repo: IVerificacionAdminRepository = verificacionAdminRepository) {}

  private fallar(message: string, statusCode: number, codigo?: string): never {
    throw Object.assign(new Error(message), { statusCode, ...(codigo ? { codigo } : {}) });
  }

  /**
   * US-47 y US-48: aprueba o rechaza una solicitud pendiente y devuelve el detalle actualizado. La función
   * SQL resuelve en una sola transacción: si otro administrador ya la resolvió, responde 409
   * (`VERIFICACION_YA_RESUELTA`) sin modificar nada.
   *
   * En las de propiedad, la base también exige que el locador tenga la identidad acreditada para aprobar
   * (409 `IDENTIDAD_LOCADOR_NO_ACREDITADA`). Al aprobarla, la propiedad toma el estado elegido en el alta
   * (publicada o pausada). Si el locador la da de baja, la base rechaza sola la solicitud (sin revisor y con
   * el motivo "La propiedad fue dada de baja."), así que el administrador recibe `VERIFICACION_YA_RESUELTA`.
   */
  async resolver(
    id: number,
    idRevisor: number,
    decision: DecisionVerificacionDTO,
    motivoCrudo: unknown
  ): Promise<{ message: string; detalle: VerificacionDetalleDTO }> {
    let motivo: string | null = null;
    if (decision === 'rechazar') {
      // El usuario lo ve en su perfil o en su propiedad: tiene que explicar qué corregir (US-47 y US-48).
      motivo = typeof motivoCrudo === 'string' ? motivoCrudo.trim() : '';
      if (!motivo) {
        this.fallar('Para rechazar, indicá el motivo.', 400);
      }
      if (motivo.length > MAX_MOTIVO_RECHAZO) {
        this.fallar(`El motivo no puede superar los ${MAX_MOTIVO_RECHAZO} caracteres.`, 400);
      }
    }

    const resultado = await this.repo.resolver(id, idRevisor, decision, motivo);
    if (!resultado.success) {
      this.fallar(resultado.message, resultado.statusCode, resultado.codigo);
    }

    return { message: resultado.message, detalle: await this.obtenerDetalle(id) };
  }

  async contarPendientes(): Promise<PendientesVerificacionDTO> {
    const [identidad, propiedad] = await Promise.all([
      this.repo.contar({ tipo: 'identidad', estado: 'pendiente' }),
      this.repo.contar({ tipo: 'propiedad', estado: 'pendiente' }),
    ]);
    return { total: identidad + propiedad, identidad, propiedad };
  }

  async listar(filtros: FiltrosVerificacionesDTO): Promise<VerificacionesResultadoDTO> {
    const desde = (filtros.page - 1) * SOLICITUDES_POR_PAGINA;
    const [total, pendientes] = await Promise.all([
      this.repo.contar(filtros),
      this.contarPendientes(),
    ]);

    // Pedir un rango más allá del total es un error en Supabase: esa página está vacía.
    const filas = desde < total ? await this.repo.listar(filtros, desde, SOLICITUDES_POR_PAGINA) : [];

    const idsInmueble = filas.flatMap(f => (f.id_inmueble === null ? [] : [f.id_inmueble]));
    // Solicitantes y revisores salen de la misma consulta.
    const idsRevisor = filas.flatMap(f => (f.estado === 'pendiente' || f.id_revisor === null ? [] : [f.id_revisor]));
    const [personas, inmuebles] = await Promise.all([
      this.repo.findPersonas([...new Set([...filas.map(f => f.id_usuario), ...idsRevisor])]),
      this.repo.findInmueblesResumen([...new Set(idsInmueble)]),
    ]);
    const personaPorId = new Map(personas.map(p => [p.id, p]));
    const inmueblePorId = new Map(inmuebles.map(i => [i.id, i]));

    const items: VerificacionListadoItemDTO[] = filas.map(fila => {
      const inmueble = fila.id_inmueble === null ? undefined : inmueblePorId.get(fila.id_inmueble);
      const resuelta = fila.estado !== 'pendiente';
      const rechazada = fila.estado === 'rechazada';
      return {
        id: fila.id,
        tipo: fila.tipo,
        estado: fila.estado,
        solicitante: personaPorId.get(fila.id_usuario) ?? null,
        direccion: inmueble ? direccionCompleta(inmueble) : null,
        fecha_envio: fila.fecha_envio,
        fecha_resolucion: fila.estado === 'pendiente' ? null : fila.fecha_resolucion,
        cantidad_envios: fila.cantidad_envios,
        revisor: resuelta && fila.id_revisor !== null ? personaPorId.get(fila.id_revisor) ?? null : null,
        // NOTA: mismo criterio que el detalle ("Rechazada automáticamente" sin revisor). La única
        // resolución sin administrador es la baja de la propiedad (trigger de 20261222000001).
        rechazo_automatico: rechazada && fila.id_revisor === null,
        motivo_rechazo: rechazada ? fila.motivo_rechazo : null,
      };
    });

    return { items, total, page: filtros.page, limit: SOLICITUDES_POR_PAGINA, pendientes };
  }

  async obtenerDetalle(id: number): Promise<VerificacionDetalleDTO> {
    const fila = await this.repo.findById(id);
    if (!fila) {
      return this.fallar('No se encontró la solicitud de verificación.', 404);
    }

    const [solicitante, propiedad, documentos, revisor] = await Promise.all([
      this.repo.findSolicitante(fila.id_usuario),
      fila.id_inmueble === null ? Promise.resolve(null) : this.armarPropiedad(fila.id_inmueble),
      this.armarDocumentos(fila.id),
      fila.estado !== 'pendiente' && fila.id_revisor !== null
        ? this.repo.findPersonas([fila.id_revisor]).then(p => p[0] ?? null)
        : Promise.resolve(null),
    ]);

    // NOTA: la base conserva el motivo y la fecha del último rechazo al reabrir la solicitud. Pendiente con
    // más de un envío: son del rechazo anterior. Una vez aprobada, la fecha pasa a ser la de la aprobación,
    // así que el rechazo anterior ya no se informa.
    const reenviada = fila.estado === 'pendiente' && fila.cantidad_envios > 1 && fila.motivo_rechazo !== null;

    return {
      id: fila.id,
      tipo: fila.tipo,
      estado: fila.estado,
      cantidad_envios: fila.cantidad_envios,
      fecha_creacion: fila.fecha_creacion,
      fecha_envio: fila.fecha_envio,
      solicitante,
      propiedad,
      documentos,
      rechazo_anterior: reenviada
        ? { motivo: fila.motivo_rechazo as string, fecha: fila.fecha_resolucion }
        : null,
      resolucion:
        fila.estado === 'pendiente' || fila.fecha_resolucion === null
          ? null
          : {
              revisor,
              fecha: fila.fecha_resolucion,
              motivo_rechazo: fila.estado === 'rechazada' ? fila.motivo_rechazo : null,
            },
    };
  }

  private async armarDocumentos(idVerificacion: number): Promise<DocumentoVerificacionDTO[]> {
    const filas = (await this.repo.findDocumentos(idVerificacion)).sort(
      (a, b) => ORDEN_DOCUMENTO[a.tipo] - ORDEN_DOCUMENTO[b.tipo] || a.id - b.id
    );
    const urls = await this.repo.crearUrlsDescarga(filas.map(d => d.storage_path), SEGUNDOS_ENLACE_DOCUMENTO);
    const venceEn = new Date(Date.now() + SEGUNDOS_ENLACE_DOCUMENTO * 1000).toISOString();

    return filas.flatMap(doc => {
      const url = urls.get(doc.storage_path);
      // Un documento sin archivo en Storage no se puede revisar: se omite y queda registrado.
      if (!url) {
        console.error(`[verificaciones] Falta en Storage el documento ${doc.id} de la verificación ${idVerificacion}.`);
        return [];
      }
      return [{
        id: doc.id,
        tipo: doc.tipo,
        nombre_original: doc.nombre_original,
        formato: doc.formato,
        tamano_bytes: doc.tamano_bytes,
        subido_en: doc.subido_en,
        url,
        url_vence_en: venceEn,
      }];
    });
  }

  private async armarPropiedad(idInmueble: number): Promise<PropiedadVerificacionDTO | null> {
    const inmueble = await this.repo.findInmueble(idInmueble);
    if (!inmueble) return null;

    const [tipo, fotos] = await Promise.all([
      this.repo.findTipoInmueble(inmueble.tipo),
      this.repo.findFotosInmueble(idInmueble),
    ]);

    return {
      id: inmueble.id,
      tipo,
      direccion_completa: direccionCompleta(inmueble),
      provincia: inmueble.provincia,
      ciudad: inmueble.ciudad,
      barrio: inmueble.barrio,
      direccion: inmueble.direccion,
      numero: inmueble.numero,
      piso: inmueble.piso,
      descripcion: inmueble.descripcion,
      m2_totales: inmueble.m2_totales,
      m2_cubiertos: inmueble.m2_cubiertos,
      ambientes: inmueble.ambientes,
      dormitorios: inmueble.dormitorios,
      banos: inmueble.banos,
      antiguedad: inmueble.antiguedad,
      precio_publicado: Number(inmueble.precio_publicado),
      estado_alquiler: inmueble.estado_alquiler,
      fecha_disponible: inmueble.fecha_disponible,
      fotos,
      estado_validacion: inmueble.estado_validacion,
      estado_al_aprobar: inmueble.estado_al_aprobar,
    };
  }
}

export const verificacionAdminService = new VerificacionAdminService();
