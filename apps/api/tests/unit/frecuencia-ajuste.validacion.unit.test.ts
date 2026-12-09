import { mesesDeFrecuenciaAjuste } from '../../src/services/frecuencia-ajuste.validacion';
import {
  validarCondicionesInicioContrato,
  validarGuardarBorrador
} from '../../src/services/contrato-borrador.validacion';

describe('frecuencia de actualización', () => {
  it.each([
    ['Mensual', 1],
    ['Bimestral', 2],
    ['Trimestral', 3],
    ['Cuatrimestral', 4],
    ['5 meses', 5],
    ['Semestral', 6],
    ['7 meses', 7],
    ['8 meses', 8],
    ['9 meses', 9],
    ['10 meses', 10],
    ['11 meses', 11],
    ['Anual', 12]
  ])('reconoce %s como %i meses', (valor, esperado) => {
    expect(mesesDeFrecuenciaAjuste(valor)).toBe(esperado);
  });

  it.each(['0 meses', '13 meses', 'cada mes', 'trienal', 4, null])(
    'rechaza como frecuencia válida %s',
    valor => expect(mesesDeFrecuenciaAjuste(valor)).toBeNull()
  );

  it('acepta guardar en un borrador una frecuencia heredada fuera de 3, 6 y 12', () => {
    expect(validarGuardarBorrador(
      { condiciones: { frecuencia_ajuste: '4 meses' } },
      '2026-12-09'
    )).toEqual({ condiciones: { frecuencia_ajuste: '4 meses' } });
  });

  it('rechaza una frecuencia de borrador fuera del intervalo 1 a 12', () => {
    expect(() => validarGuardarBorrador(
      { condiciones: { frecuencia_ajuste: '13 meses' } },
      '2026-12-09'
    )).toThrow('La frecuencia de actualización debe ser de 1 a 12 meses.');
  });

  it('permite editar medios de pago, interés por mora y días de gracia en el borrador', () => {
    expect(validarGuardarBorrador({
      condiciones: {
        medios_pago: [1, 3],
        interes_por_dia: 0.5,
        dias_gracia: 5
      }
    }, '2026-12-09')).toEqual({
      condiciones: {
        medios_pago: [1, 3],
        interes_por_dia: 0.5,
        dias_gracia: 5
      }
    });
  });

  it('rechaza medios de pago vacíos y valores de mora negativos', () => {
    expect(() => validarGuardarBorrador({ condiciones: { medios_pago: [] } }, '2026-12-09'))
      .toThrow('Se debe indicar al menos un medio de pago.');
    expect(() => validarGuardarBorrador({ condiciones: { interes_por_dia: -1 } }, '2026-12-09'))
      .toThrow('El interés por mora debe ser un número mayor o igual a 0.');
    expect(() => validarGuardarBorrador({ condiciones: { dias_gracia: -1 } }, '2026-12-09'))
      .toThrow('Los días de gracia deben ser un número entero mayor o igual a 0.');
  });

  it('valida los overrides de pago y mora del inicio del contrato', () => {
    expect(validarCondicionesInicioContrato({
      medios_pago: [1, 3],
      interes_por_dia: 0.75,
      dias_gracia: 0
    }, '2026-12-09')).toEqual({
      medios_pago: [1, 3],
      interes_por_dia: 0.75,
      dias_gracia: 0
    });

    expect(() => validarCondicionesInicioContrato({ condiciones: { medios_pago: [1] } }, '2026-12-09'))
      .toThrow('Solo se pueden ajustar medios de pago, interés por mora y días de gracia al iniciar el contrato.');
  });
});
