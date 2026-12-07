/**
 * Consulta a demanda del estado de las firmas en DocuSign (US-07).
 *
 * Qué hace: el aviso de DocuSign (webhook) puede demorarse o no llegar nunca (API caída o
 * `DOCUSIGN_WEBHOOK_URL` mal configurada). Por eso, cuando alguien mira o firma un contrato
 * pendiente, además se le pregunta a DocuSign y se deja la base igual. No es un proceso
 * periódico: un contrato que nadie abre no genera consultas.
 *
 * Quién lo usa: el detalle y la reapertura del locador (`contrato.service.ts`), el detalle del
 * locatario (`alquiler-locatario.service.ts`) y la firma y el rechazo
 * (`contrato-firma.service.ts`). Contra qué: `docusignWebhookService.sincronizar`, la misma
 * lógica que procesa los avisos.
 */
import { docusignWebhookService } from './docusign-webhook.service';

export interface OpcionesSincronizacion {
  /** Consultar aunque se haya consultado recién (cuando la persona intenta firmar). */
  forzar?: boolean;
}

export interface ISincronizadorFirmas {
  /** `false` si no se pudo consultar a DocuSign. */
  sincronizar(envelopeId: string, opciones?: OpcionesSincronizacion): Promise<boolean>;
}

/** Tiempo mínimo entre dos consultas del mismo sobre al solo mirar: DocuSign limita las llamadas. */
const INTERVALO_MINIMO_MS = 15_000;

/** Cuánto se espera a DocuSign antes de responder con lo que ya dice la base. */
const ESPERA_MAXIMA_MS = 8_000;

export class SincronizadorFirmas implements ISincronizadorFirmas {
  // NOTA: en memoria alcanza. Si la API se reinicia o hay varias instancias, a lo sumo se hace
  // una consulta de más, y sincronizar dos veces no duplica nada.
  private readonly ultimaConsulta = new Map<string, number>();

  constructor(
    private readonly consultar: (envelopeId: string) => Promise<unknown> = envelopeId =>
      docusignWebhookService.sincronizar(envelopeId),
    private readonly ahora: () => number = Date.now,
    private readonly esperaMaximaMs: number = ESPERA_MAXIMA_MS
  ) {}

  /**
   * Nunca lanza: si DocuSign falla o tarda devuelve `false`, y quien llama decide si sigue con lo
   * que dice la base (mirar, firmar) o se detiene (rechazar, reabrir).
   */
  async sincronizar(envelopeId: string, { forzar = false }: OpcionesSincronizacion = {}): Promise<boolean> {
    if (!forzar) {
      const anterior = this.ultimaConsulta.get(envelopeId);
      if (anterior !== undefined && this.ahora() - anterior < INTERVALO_MINIMO_MS) return true;
      this.ultimaConsulta.set(envelopeId, this.ahora());
    }

    let temporizador: NodeJS.Timeout | undefined;

    try {
      await Promise.race([
        this.consultar(envelopeId),
        new Promise<never>((_, rechazar) => {
          temporizador = setTimeout(() => rechazar(new Error('DocuSign no respondió a tiempo.')), this.esperaMaximaMs);
        }),
      ]);
      return true;
    } catch (error) {
      console.error(`[firma] No se pudo consultar el sobre ${envelopeId} en DocuSign:`, error);
      return false;
    } finally {
      clearTimeout(temporizador);
    }
  }
}

export const sincronizadorFirmas = new SincronizadorFirmas();
