import type { IAjusteContratoRepository } from '../../src/repositories/ajuste-contrato.repository';
import { AjusteIndicesService, IFuenteIndices } from '../../src/services/ajuste-indices.service';

const contrato = {
  id: 12,
  montoActual: 1000,
  fechaInicio: '2025-09-15',
  fechaFin: '2027-09-14',
  frecuencia: 'trimestral',
  indiceId: 1,
  fechaUltimoAjuste: null
};

function crearService(
  indices: Awaited<ReturnType<IFuenteIndices['obtenerHistoricos']>>,
  today = '2026-04-15'
) {
  const repository = {
    listarVigentesConIndice: jest.fn().mockResolvedValue([contrato]),
    aplicar: jest.fn().mockResolvedValue(true)
  } satisfies IAjusteContratoRepository & {
    listarVigentesConIndice: jest.Mock;
    aplicar: jest.Mock;
  };
  const fuenteIndices = {
    obtenerHistoricos: jest.fn().mockResolvedValue(indices)
  } satisfies IFuenteIndices & { obtenerHistoricos: jest.Mock };

  return {
    repository,
    service: new AjusteIndicesService(repository, fuenteIndices, () => today)
  };
}

describe('AjusteIndicesService', () => {
  it('reconcilia en orden dos ajustes ICL omitidos por fechas efectivas', async () => {
    const { repository, service } = crearService({
      icl: [
        { fecha: '05/09/2025', valor: 10 },
        { fecha: '05/12/2025', valor: 12 },
        { fecha: '05/03/2026', valor: 13.2 }
      ],
      ipc: []
    });

    const resultado = await service.aplicarPendientes();

    expect(resultado).toEqual({
      contratosRevisados: 1,
      ajustesAplicados: 2,
      sinDatosIndice: 0,
      pendientesVentana: [12],
      errores: []
    });
    expect(repository.aplicar.mock.calls.map(([ajuste]) => ajuste)).toEqual([
      {
        contratoId: 12,
        fechaEfectiva: '2025-12-15',
        montoAnterior: 1000,
        montoNuevo: 1200,
        indiceId: 1,
        porcentajeAplicado: 20
      },
      {
        contratoId: 12,
        fechaEfectiva: '2026-03-15',
        montoAnterior: 1200,
        montoNuevo: 1320,
        indiceId: 1,
        porcentajeAplicado: 10
      }
    ]);
  });

  it('no persiste el ajuste IPC si falta un mes de la ventana', async () => {
    const ipcContrato = { ...contrato, fechaInicio: '2026-01-15', indiceId: 2 };
    const repository = {
      listarVigentesConIndice: jest.fn().mockResolvedValue([ipcContrato]),
      aplicar: jest.fn().mockResolvedValue(true)
    } satisfies IAjusteContratoRepository & {
      listarVigentesConIndice: jest.Mock;
      aplicar: jest.Mock;
    };
    const fuenteIndices: IFuenteIndices = {
      obtenerHistoricos: async () => ({
        icl: [],
        ipc: [
          { anio: 2025, mes: 11, valor: 1 },
          { anio: 2026, mes: 1, valor: 3 },
          { anio: 2026, mes: 2, valor: 4 }
        ]
      })
    };
    const service = new AjusteIndicesService(repository, fuenteIndices, () => '2026-04-15');

    const resultado = await service.aplicarPendientes();

    expect(resultado.sinDatosIndice).toBe(1);
    expect(repository.aplicar).not.toHaveBeenCalled();
  });

  it('no persiste ni calcula un ajuste antes de diez días de su fecha efectiva', async () => {
    const ipcContrato = { ...contrato, fechaInicio: '2026-05-15', indiceId: 1 };
    const repository = {
      listarVigentesConIndice: jest.fn().mockResolvedValue([ipcContrato]),
      aplicar: jest.fn().mockResolvedValue(true)
    } satisfies IAjusteContratoRepository & {
      listarVigentesConIndice: jest.Mock;
      aplicar: jest.Mock;
    };
    const fuenteIndices: IFuenteIndices = {
      obtenerHistoricos: async () => ({ icl: [], ipc: [] })
    };
    const service = new AjusteIndicesService(repository, fuenteIndices, () => '2026-05-10');

    const resultado = await service.aplicarPendientes();

    expect(resultado.pendientesVentana).toEqual([12]);
    expect(resultado.ajustesAplicados).toBe(0);
    expect(repository.aplicar).not.toHaveBeenCalled();
  });
});