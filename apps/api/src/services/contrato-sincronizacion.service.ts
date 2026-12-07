/**
 * Consulta a demanda del estado de las firmas en DocuSign (US-07).
 *
 * Qué hace: el aviso de DocuSign (webhook) puede demorarse o no llegar nunca (API caída o
 * `DOCUSIGN_WEBHOOK_URL` mal configurada). Por eso, cuando alguien mira o firma un contrato
 * pendiente, además se le pregunta a DocuSign y se deja la base igual. No es un proceso
 * periódico: un contrato que nadie abre no genera consultas.
 *
 * Quién lo usa: el detalle del locador (`contrato.service.ts`), el del locatario
 * (`alquiler-locatario.service.ts`) y la firma de las partes y garantes
 * (`contrato-firma.service.ts`). Contra qué: `docusignWebhookService.sincronizar`, la misma
 * lógica que procesa los avisos.
 */
import { docusignWebhookService } from './docusign-webhook.service';

export interface OpcionesSincronizacion {
  /** Consultar aunque se haya consultado recién (cuando la persona intenta firmar). */
  forzar?: boolean;
}

export interface ISincronizadorFirmas {
  sincronizar(envelopeId: string, opciones?: OpcionesSincronizacion): Promise<void>;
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

  /** Nunca lanza: si DocuSign falla o tarda, la operación sigue con lo que dice la base. */
  async sincronizar(envelopeId: string, { forzar = false }: OpcionesSincronizacion = {}): Promise<void> {
    if (!forzar) {
      const anterior = this.ultimaConsulta.get(envelopeId);
      if (anterior !== undefined && this.ahora() - anterior < INTERVALO_MINIMO_MS) return;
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
    } catch (error) {
      console.error(`[firma] No se pudo consultar el sobre ${envelopeId} en DocuSign:`, error);
    } finally {
      clearTimeout(temporizador);
    }
  }
}

export const sincronizadorFirmas = new SincronizadorFirmas();
