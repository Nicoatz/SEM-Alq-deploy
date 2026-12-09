import { IAjusteContratoRepository, ajusteContratoRepository } from '../repositories/ajuste-contrato.repository';
import {
  calcularAjusteIcl,
  calcularAjusteIpc,
  IndicesHistoricos,
  restarDias
} from './ajuste-indices.calculo';
import { obtenerIndicesHistoricosArgly } from './argly-indices.service';
import { calcularFechaProximoAjuste } from './alquiler-locatario.service';
import { hoyEnArgentina } from './contrato-borrador.validacion';

const MAX_AJUSTES_POR_CONTRATO = 600;

export interface ResultadoAplicacionAjustes {
  contratosRevisados: number;
  ajustesAplicados: number;
  sinDatosIndice: number;
  pendientesVentana: number[];
  errores: number[];
}

export interface IFuenteIndices {
  obtenerHistoricos(): Promise<IndicesHistoricos>;
}

const fuenteIndicesArgly: IFuenteIndices = {
  obtenerHistoricos: obtenerIndicesHistoricosArgly
};

/** Reconciliación diaria de los ajustes contractuales vencidos, con escritura idempotente. */
export class AjusteIndicesService {
  constructor(
    private readonly repository: IAjusteContratoRepository = ajusteContratoRepository,
    private readonly fuenteIndices: IFuenteIndices = fuenteIndicesArgly,
    private readonly hoy: () => string = hoyEnArgentina
  ) {}

  async aplicarPendientes(): Promise<ResultadoAplicacionAjustes> {
    const contratos = await this.repository.listarVigentesConIndice();
    const resultado: ResultadoAplicacionAjustes = {
      contratosRevisados: contratos.length,
      ajustesAplicados: 0,
      sinDatosIndice: 0,
      pendientesVentana: [],
      errores: []
    };
    if (contratos.length === 0) return resultado;

    const indices = await this.fuenteIndices.obtenerHistoricos();
    const hoy = this.hoy();

    for (const contrato of contratos) {
      if (!contrato.fechaInicio || !contrato.frecuencia) continue;
      if (contrato.indiceId !== 1 && contrato.indiceId !== 2) continue;

      let fechaBase = contrato.fechaUltimoAjuste ?? contrato.fechaInicio;
      let montoActual = contrato.montoActual;

      for (let intento = 0; intento < MAX_AJUSTES_POR_CONTRATO; intento += 1) {
        const fechaEfectiva = calcularFechaProximoAjuste(
          contrato.fechaInicio,
          contrato.fechaUltimoAjuste === null && fechaBase === contrato.fechaInicio ? null : fechaBase,
          contrato.frecuencia
        );
        if (!fechaEfectiva || contrato.fechaFin && fechaEfectiva > contrato.fechaFin) break;

        // La actualización recién puede calcularse desde 10 días antes.
        const calculableDesde = restarDias(fechaEfectiva, 10);
        if (hoy < calculableDesde) {
          if (!resultado.pendientesVentana.includes(contrato.id)) {
            resultado.pendientesVentana.push(contrato.id);
          }
          break;
        }

        // Una fecha vencida sin índice publicado no debe persistir ni inventar monto.
        if (hoy >= calculableDesde) {
          const ajuste = contrato.indiceId === 1
            ? calcularAjusteIcl(montoActual, fechaBase, fechaEfectiva, indices.icl)
            : calcularAjusteIpc(montoActual, fechaBase, fechaEfectiva, indices.ipc);
          if (!ajuste) {
            resultado.sinDatosIndice += 1;
            break;
          }

          try {
            const aplicado = await this.repository.aplicar({
              contratoId: contrato.id,
              fechaEfectiva,
              montoAnterior: montoActual,
              montoNuevo: ajuste.montoNuevo,
              indiceId: contrato.indiceId,
              porcentajeAplicado: ajuste.porcentajeAplicado
            });
            if (!aplicado) break;

            resultado.ajustesAplicados += 1;
            montoActual = ajuste.montoNuevo;
            fechaBase = fechaEfectiva;
          } catch {
            console.error(`[US-11] No se pudo aplicar el ajuste del contrato ${contrato.id}.`);
            resultado.errores.push(contrato.id);
            break;
          }
        }
      }
    }

    return resultado;
  }
}

export const ajusteIndicesService = new AjusteIndicesService();