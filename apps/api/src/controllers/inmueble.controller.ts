import { Request, Response, NextFunction } from 'express';
import { inmuebleService } from '../services/inmueble.service';
import { ApiResponse, InmuebleDTO, InmuebleDetalleDTO, FiltrosInmueblesDisponiblesDTO,
  InmueblesDisponiblesResultadoDTO, TipoGarantiaItemDTO, } from '../dtos';
import { validarNumeroEndpoint } from '../validation/numeros.validacion';

function numeroOpcionalQuery(
  valor: unknown,
  nombre: string,
  opciones: { entero?: boolean; minimo?: number } = {}
): number | undefined {
  if (valor === undefined || valor === null || valor === '') return undefined;
  if (Array.isArray(valor)) {
    if (valor.length === 1) return validarNumeroEndpoint(valor[0], nombre, opciones);
    throw Object.assign(new Error(`${nombre} debe enviarse una sola vez.`), { statusCode: 400 });
  }
  return validarNumeroEndpoint(valor, nombre, opciones);
}

function numerosListaQuery(
  valor: unknown,
  nombre: string,
  opciones: { entero?: boolean; minimo?: number } = {}
): number[] | undefined {
  if (valor === undefined || valor === null || valor === '') return undefined;
  const partes = (Array.isArray(valor) ? valor.map(String) : [String(valor)])
    .flatMap(item => item.split(','))
    .filter(Boolean);
  if (partes.length === 0) return undefined;
  return [...new Set(partes.map(parte => validarNumeroEndpoint(parte, nombre, opciones)))];
}

function numeroOpcionalSimpleQuery(
  valor: unknown,
  nombre: string,
  opciones: { entero?: boolean; minimo?: number } = {}
): number | undefined {
  if (typeof valor === 'string' && valor.includes(',')) return undefined;
  if (Array.isArray(valor)) return undefined;
  return numeroOpcionalQuery(valor, nombre, opciones);
}

export class InmuebleController {
  async getAll(req: Request, res: Response<ApiResponse<InmuebleDTO[]>>, next: NextFunction): Promise<void> {
    try {
      const inmuebles = await inmuebleService.findAll();
      res.status(200).json({
        success: true,
        message: 'Inmuebles obtenidos exitosamente',
        data: inmuebles
      });
    } catch (error) {
      next(error);
    }
  }

  async getGarantiasCatalogo(
    _req: Request,
    res: Response<ApiResponse<TipoGarantiaItemDTO[]>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const garantias = await inmuebleService.getGarantiasCatalogo();
      res.status(200).json({
        success: true,
        message: 'Tipos de garantía obtenidos exitosamente',
        data: garantias
      });
    } catch (error) {
      next(error);
    }
  }

  async getById(req: Request, res: Response<ApiResponse<InmuebleDetalleDTO>>, next: NextFunction): Promise<void> {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({
          success: false,
          error: 'El ID proporcionado debe ser un número entero válido.'
        });
        return;
      }

      const inmueble = await inmuebleService.getById(id);
      if (!inmueble) {
        res.status(404).json({
          success: false,
          error: `Inmueble con ID ${id} no encontrado.`
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: inmueble
      });
    } catch (error) {
      next(error);
    }
  }

  async getInmueblesDisponibles(
    req: Request,
    res: Response<ApiResponse<InmueblesDisponiblesResultadoDTO>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const filtros: FiltrosInmueblesDisponiblesDTO = {
        barrio: req.query.barrio ? String(req.query.barrio) : undefined,
        barrios: req.query.barrio
          ? (Array.isArray(req.query.barrio)
              ? req.query.barrio.map(String)
              : String(req.query.barrio).split(','))
          : undefined,
        provincia: req.query.provincia ? String(req.query.provincia) : undefined,
        ciudad: req.query.ciudad ? String(req.query.ciudad) : undefined,

        precioMin: numeroOpcionalQuery(req.query.precioMin, 'precioMin', { minimo: 0 }),
        precioMax: numeroOpcionalQuery(req.query.precioMax, 'precioMax', { minimo: 0 }),

        tipo: numeroOpcionalQuery(req.query.tipo, 'tipo', { entero: true, minimo: 1 }),
        tipos: numerosListaQuery(req.query.tipo, 'tipo', { entero: true, minimo: 1 }),

        dormitorios: numeroOpcionalSimpleQuery(req.query.dormitorios, 'dormitorios', { entero: true, minimo: 1 }),
        dormitoriosMin: numeroOpcionalQuery(req.query.dormitoriosMin, 'dormitoriosMin', { entero: true, minimo: 1 }),
        dormitoriosValores: numerosListaQuery(req.query.dormitorios, 'dormitorios', { entero: true, minimo: 1 }),

        ambientes: numeroOpcionalSimpleQuery(req.query.ambientes, 'ambientes', { entero: true, minimo: 1 }),
        ambientesMin: numeroOpcionalQuery(req.query.ambientesMin, 'ambientesMin', { entero: true, minimo: 1 }),
        ambientesValores: numerosListaQuery(req.query.ambientes, 'ambientes', { entero: true, minimo: 1 }),

        superficieMin: numeroOpcionalQuery(req.query.superficieMin, 'superficieMin', { minimo: 0 }),
        superficieMax: numeroOpcionalQuery(req.query.superficieMax, 'superficieMax', { minimo: 0 }),

        tags: numerosListaQuery(req.query.tags, 'tags', { entero: true, minimo: 1 }),
        indiceAjuste: numeroOpcionalQuery(req.query.indiceAjuste, 'indiceAjuste', { entero: true, minimo: 1 }),
        page: numeroOpcionalQuery(req.query.page, 'page', { entero: true, minimo: 1 }),
        limit: numeroOpcionalQuery(req.query.limit, 'limit', { entero: true, minimo: 1 }),

        orden: req.query.orden as 'precio' | 'dormitorios' | 'm2' | 'recientes' | undefined,
        direccion: req.query.direccion as 'asc' | 'desc' | undefined
      };
  
      const resultado =
        await inmuebleService.getInmueblesDisponibles(filtros);
  
      res.status(200).json({
        success: true,
        message: 'Propiedades disponibles obtenidas exitosamente',
        data: resultado
      });
    } catch (error) {
      next(error);
    }
  }

  /**
   * Endpoint de registro de propiedad (US-01).
   * Todo inmueble debe registrarse con fotos y condiciones de contrato asociadas.
   */
  async create(req: Request, res: Response<ApiResponse<InmuebleDTO>>, next: NextFunction): Promise<void> {
    try {
      const user = (req as any).user;
      const locadorId = user.id;

      const nuevo = await inmuebleService.registrarPropiedadCompleta(req.body, locadorId);
      res.status(201).json({
        success: true,
        message: 'Propiedad registrada exitosamente con contrato y fotos vinculadas.',
        data: nuevo
      });
    } catch (error) {
      next(error);
    }
  }
  // TODO: mantener consistencia con la creación. Pendiente para cuando se defina la US de modificar propiedades.
  async update(req: Request, res: Response<ApiResponse<InmuebleDTO>>, next: NextFunction): Promise<void> {
    try {
      const id = parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({
          success: false,
          error: 'ID inválido.'
        });
        return;
      }

      const user = (req as any).user;

      if (!user) {
        res.status(401).json({
          success: false,
          error: 'No autorizado.'
        });
        return;
      }

      const actualizado = await inmuebleService.update(
        id,
        user.id,
        req.body
      );

      if (!actualizado) {
        res.status(404).json({
          success: false,
          error: `Inmueble con ID ${id} no encontrado.`
        });
        return;
      }

      res.status(200).json({
        success: true,
        message: 'Inmueble actualizado exitosamente.',
        data: actualizado
      });
    } catch (error) {
      next(error);
    }
  }

  async cambiarEstadoPublicacion(req: Request, res: Response<ApiResponse<null>>, next: NextFunction): Promise<void> {
    try {
      const id = Number.parseInt(req.params.id, 10);
      if (!Number.isInteger(id) || id <= 0) {
        res.status(400).json({ success: false, error: 'ID inválido.' });
        return;
      }

      const user = (req as any).user;
      if (!user) {
        res.status(401).json({ success: false, error: 'No autorizado.' });
        return;
      }

      await inmuebleService.cambiarEstadoPublicacion(id, user.id, req.body?.activa);
      res.status(200).json({
        success: true,
        message: 'Estado de publicación actualizado.'
      });
    } catch (error) {
      next(error);
    }
  }

  async delete(
    req: Request,
    res: Response<ApiResponse<null>>,
    next: NextFunction
  ): Promise<void> {
    try {
      const id = parseInt(req.params.id, 10);
  
      if (isNaN(id)) {
        res.status(400).json({
          success: false,
          error: 'ID inválido.'
        });
        return;
      }
  
      const user = (req as any).user;
  
      if (!user) {
        res.status(401).json({
          success: false,
          error: 'No autorizado.'
        });
        return;
      }
  
      const eliminado = await inmuebleService.delete(id, user.id);
  
      if (!eliminado) {
        res.status(404).json({
          success: false,
          error: `Inmueble con ID ${id} no encontrado.`
        });
        return;
      }
  
      res.status(200).json({
        success: true,
        message: 'Inmueble eliminado correctamente.'
      });
    } catch (error) {
      next(error);
    }
  }

}

export const inmuebleController = new InmuebleController();

