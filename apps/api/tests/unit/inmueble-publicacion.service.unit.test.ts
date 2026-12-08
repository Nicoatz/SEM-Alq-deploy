import type { IContratoRepository } from '../../src/repositories/contrato.repository';
import type { IInmuebleRepository } from '../../src/repositories/inmueble.repository';
import { InmuebleService } from '../../src/services/inmueble.service';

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