import { Request, Response } from 'express';
import { ajusteIndicesService } from '../../src/services/ajuste-indices.service';
import { AjusteIndicesController } from '../../src/controllers/ajuste-indices.controller';

jest.mock('../../src/services/ajuste-indices.service', () => ({
  ajusteIndicesService: {
    aplicarPendientes: jest.fn()
  }
}));

function crearResponse() {
  const res = {
    status: jest.fn().mockReturnThis(),
    json: jest.fn()
  } as unknown as Response & { status: jest.Mock; json: jest.Mock };
  return res;
}

describe('AjusteIndicesController', () => {
  const controller = new AjusteIndicesController();
  const anteriorSecret = process.env.CRON_SECRET;

  afterEach(() => {
    if (anteriorSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = anteriorSecret;
    jest.clearAllMocks();
  });

  it('rechaza la invocación cuando falta el secreto de cron', async () => {
    delete process.env.CRON_SECRET;
    const req = { get: jest.fn().mockReturnValue(undefined) } as unknown as Request;
    const res = crearResponse();

    await controller.procesar(req, res);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(ajusteIndicesService.aplicarPendientes).not.toHaveBeenCalled();
  });

  it('ejecuta la reconciliación solo con el Bearer configurado', async () => {
    process.env.CRON_SECRET = 'cron-test-secret';
    (ajusteIndicesService.aplicarPendientes as jest.Mock).mockResolvedValue({
      contratosRevisados: 1,
      ajustesAplicados: 1,
      sinDatosIndice: 0,
      errores: [],
      pendientesVentana: [],
    });
    const req = { get: jest.fn().mockReturnValue('Bearer cron-test-secret') } as unknown as Request;
    const res = crearResponse();

    await controller.procesar(req, res);

    expect(ajusteIndicesService.aplicarPendientes).toHaveBeenCalledTimes(1);
    expect(res.status).toHaveBeenCalledWith(200);
  });
});