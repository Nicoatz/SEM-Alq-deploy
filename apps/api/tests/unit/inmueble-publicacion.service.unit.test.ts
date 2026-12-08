import type { CreateInmuebleCompletoDTO } from '../../src/dtos';
import type { IContratoRepository } from '../../src/repositories/contrato.repository';
import type { IInmuebleRepository } from '../../src/repositories/inmueble.repository';
import { InmuebleService } from '../../src/services/inmueble.service';

describe('InmuebleService.registrarPropiedadCompleta', () => {
  const registrarPropiedadCompleta = jest.fn();
  const inmuebleRepository = {
    registrarPropiedadCompleta
  } as unknown as IInmuebleRepository;
  const service = new InmuebleService(inmuebleRepository, {} as IContratoRepository);

  it.each(['alquilado', 'publicado/alquilado'] as const)(
    'rechaza el estado inicial %s',
    async estado_alquiler => {
      const payload = { estado_alquiler } as CreateInmuebleCompletoDTO;

      await expect(service.registrarPropiedadCompleta(payload, 3))
        .rejects.toMatchObject({ statusCode: 400 });

      expect(registrarPropiedadCompleta).not.toHaveBeenCalled();
    }
  );
});

describe('InmuebleService.getInmueblesDisponibles', () => {
  const buscarDisponibles = jest.fn();
  const inmuebleRepository = {
    buscarDisponibles
  } as unknown as IInmuebleRepository;
  const service = new InmuebleService(inmuebleRepository, {} as IContratoRepository);

  beforeEach(() => {
    jest.clearAllMocks();
    buscarDisponibles.mockResolvedValue({ items: [], total: 0, page: 1, limit: 10 });
  });

  it.each([
    ['precio máximo', { precioMax: 1_000_000_000 }],
    ['precio mínimo', { precioMin: 1_000_000_000 }],
    ['superficie máxima', { superficieMax: 1_000_000_000 }],
    ['superficie mínima', { superficieMin: 1_000_000_000 }],
  ])('rechaza %s fuera del máximo', async (_caso, filtros) => {
    await expect(service.getInmueblesDisponibles(filtros)).rejects.toMatchObject({ statusCode: 400 });
    expect(buscarDisponibles).not.toHaveBeenCalled();
  });

  it('rechaza una página fuera del total antes de procesar resultados', async () => {
    buscarDisponibles.mockResolvedValueOnce({ items: [], total: 9, page: 4, limit: 4 });

    await expect(service.getInmueblesDisponibles({ page: 4, limit: 4 }))
      .rejects.toMatchObject({ statusCode: 400 });
  });

  it('permite el máximo exacto', async () => {
    await service.getInmueblesDisponibles({ precioMax: 999_999_999, superficieMin: 999_999_999 });
    expect(buscarDisponibles).toHaveBeenCalled();
  });
});

describe('InmuebleService.cambiarEstadoPublicacion', () => {
  const cambiarEstadoPublicacion = jest.fn();
  const inmuebleRepository = {
    cambiarEstadoPublicacion
  } as unknown as IInmuebleRepository;
  const service = new InmuebleService(inmuebleRepository, {} as IContratoRepository);

  beforeEach(() => {
    jest.clearAllMocks();
    cambiarEstadoPublicacion.mockResolvedValue({
      success: true,
      statusCode: 200,
      message: 'Estado de publicación actualizado.'
    });
  });

  it.each([true, false])('manda activa=%s al repositorio', async activa => {
    await service.cambiarEstadoPublicacion(17, 3, activa);

    expect(cambiarEstadoPublicacion).toHaveBeenCalledWith(17, 3, activa);
  });

  it('rechaza un valor distinto de booleano antes de tocar el repositorio', async () => {
    await expect(service.cambiarEstadoPublicacion(17, 3, 'pausado'))
      .rejects.toMatchObject({ statusCode: 400 });

    expect(cambiarEstadoPublicacion).not.toHaveBeenCalled();
  });

  it('propaga el conflicto para una propiedad alquilada', async () => {
    cambiarEstadoPublicacion.mockResolvedValueOnce({
      success: false,
      statusCode: 409,
      message: 'No podés cambiar el estado de publicación de una propiedad alquilada.'
    });

    await expect(service.cambiarEstadoPublicacion(17, 3, true))
      .rejects.toMatchObject({ statusCode: 409 });
  });
});