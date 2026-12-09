import {
  calcularAjusteIcl,
  calcularAjusteIpc,
  IclHistorico,
  IpcHistorico
} from '../../src/services/ajuste-indices.calculo';

describe('cálculo de ajustes por índice', () => {
  it('calcula ICL por cociente de los niveles disponibles en cada fecha', () => {
    const historico: IclHistorico[] = [
      { fecha: '14/01/2026', valor: 10 },
      { fecha: '15/01/2026', valor: 10.1 },
      { fecha: '05/01/2026', valor: 10.1 },
      { fecha: '05/04/2026', valor: 11 }
    ];

    expect(calcularAjusteIcl(100000, '2026-01-15', '2026-04-15', historico)).toEqual({
      montoNuevo: 108910.89,
      porcentajeAplicado: 8.9109
    });
  });

  it('capitaliza el IPC mensual dentro de la ventana publicada', () => {
    const historico: IpcHistorico[] = [
      { anio: 2025, mes: 11, valor: 1 },
      { anio: 2025, mes: 12, valor: 2 },
      { anio: 2026, mes: 1, valor: 3 },
      { anio: 2026, mes: 2, valor: 4 },
      { anio: 2026, mes: 3, valor: 5 }
    ];

    expect(calcularAjusteIpc(1000, '2026-01-20', '2026-04-20', historico)).toEqual({
      montoNuevo: 1092.62,
      porcentajeAplicado: 9.2624
    });
  });

  it('no inventa una estimación cuando falta un mes IPC de la ventana', () => {
    const historico: IpcHistorico[] = [
      { anio: 2025, mes: 11, valor: 1 },
      { anio: 2026, mes: 1, valor: 3 }
    ];

    expect(calcularAjusteIpc(1000, '2026-01-20', '2026-04-20', historico)).toBeNull();
  });
});