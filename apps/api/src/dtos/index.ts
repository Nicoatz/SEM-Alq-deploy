export interface PublicacionDisponibleDTO {
  id: number;
  id_inmueble: number;
  titulo: string;
  precio: number;
  activa: boolean;
  created_at?: Date | string;

  inmueble: {
    id: number;
    tipo: number;
    direccion: string;
    numero: number;
    piso?: string | null;
    ciudad: string;
    ambientes: number;
    dormitorios: number;
    banos: number;
    m2: number;
    descripcion?: string | null;
    tags?: number | null;
    servicios?: number | null;
  };
}

export * from './api-response.dto';
export * from './usuario.dto';
export * from './catalogos.dto';
export * from './foto-inmueble.dto';
export * from './contrato.dto';
export * from './alquiler-locatario.dto';
export * from './cobro.dto';
export * from './consulta-cobro.dto';
export * from './comprobante-pago.dto';
export * from './reporte-cobros.dto';
export * from './reporte-uso.dto';
export * from './inmueble.dto';
export * from './solicitud.dto';
export * from './mensaje.dto';
export * from './reclamo.dto';
export * from './notificacion.dto';
export * from './verificacion.dto';
export * from './verificacion-admin.dto';
