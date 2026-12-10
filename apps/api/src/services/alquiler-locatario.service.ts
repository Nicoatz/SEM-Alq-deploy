import type {
  AlquilerLocatarioItemDTO,
  DetalleAlquilerLocatarioDTO,
  EstadoContratoLocatarioDTO,
  EstadoFirmaLocatarioDTO
} from '../dtos';
import {
  AlquilerLocatarioRecord,
  IAlquilerLocatarioRepository,
  alquilerLocatarioRepository,
  firstRelation
} from '../repositories/alquiler-locatario.repository';
import { fechaActualCalendario } from '../utils/fecha-calendario';
import { ISincronizadorFirmas, sincronizadorFirmas } from './contrato-sincronizacion.service';

const ESTADO_POR_ID: Record<number, EstadoContratoLocatarioDTO> = {
  2: 'vigente',
  3: 'finalizado',
  4: 'pendiente_firma'
};

const ORDEN_ESTADO: Record<EstadoContratoLocatarioDTO, number> = {
  pendiente_firma: 0,
  vigente: 1,
  finalizado: 2
};

function asDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function parseDateOnly(value: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date;
}

function addMonthsClamped(date: Date, months: number): Date {
  const targetMonth = date.getUTCMonth() + months;
  const firstOfTargetMonth = new Date(Date.UTC(date.getUTCFullYear(), targetMonth, 1));
  const lastDay = new Date(Date.UTC(
    firstOfTargetMonth.getUTCFullYear(),
    firstOfTargetMonth.getUTCMonth() + 1,
    0
  )).getUTCDate();

  return new Date(Date.UTC(
    firstOfTargetMonth.getUTCFullYear(),
    firstOfTargetMonth.getUTCMonth(),
    Math.min(date.getUTCDate(), lastDay)
  ));
}

function parseAdjustmentMonths(frequency: string | null): number | null {
  if (!frequency) return null;
  const normalized = frequency.trim().toLowerCase();
  const named: Record<string, number> = {
    mensual: 1,
    bimestral: 2,
    trimestral: 3,
    cuatrimestral: 4,
    semestral: 6,
    anual: 12
  };
  if (named[normalized]) return named[normalized];
  const match = normalized.match(/^(\d+)\s+mes(?:es)?$/);
  return match ? Number(match[1]) : null;
}

export function calcularFechaProximoAjuste(
  contractStartDate: string | null,
  lastAdjustmentDate: string | null,
  frequency: string | null
): string | null {
  const intervalMonths = parseAdjustmentMonths(frequency);
  const baseDate = parseDateOnly(lastAdjustmentDate) ?? parseDateOnly(contractStartDate);
  if (intervalMonths === null || intervalMonths <= 0 || !baseDate) return null;
  return asDateOnly(addMonthsClamped(baseDate, intervalMonths));
}

/**
 * Próximo vencimiento de pago según las condiciones del contrato (US-27). Es la misma regla que
 * `generar_periodos_contrato` (US-08): cada período empieza el día de inicio del contrato y vence
 * `plazoDias` después.
 *
 * Los meses se suman siempre desde el inicio original: un contrato que empieza el 31 pasa por el
 * 28/02 y vuelve al 31/03.
 *
 * @returns `null` si faltan datos o si ya no quedan vencimientos antes del fin del contrato.
 */
export function calcularFechaProximoVencimiento(
  hoy: Date,
  fechaInicio: string | null,
  fechaFin: string | null,
  plazoDias: number | null
): string | null {
  const inicio = parseDateOnly(fechaInicio);
  const fin = parseDateOnly(fechaFin);
  if (!inicio || !fin || plazoDias === null || plazoDias <= 0) return null;

  for (let mes = 0; ; mes += 1) {
    const inicioPeriodo = addMonthsClamped(inicio, mes);
    if (inicioPeriodo >= fin) return null;
    const vencimiento = new Date(inicioPeriodo);
    vencimiento.setUTCDate(vencimiento.getUTCDate() + plazoDias);
    if (vencimiento >= hoy) return asDateOnly(vencimiento);
  }
}

/**
 * Próximo vencimiento que se le muestra al locatario (US-27).
 *
 * Con el contrato vigente sale de los períodos de cobro (US-08), para que Mis alquileres y Mis pagos
 * digan siempre lo mismo: es el primero sin pagar que todavía no venció. Un período vencido no
 * aparece acá; lo muestra Mis pagos con su recargo.
 *
 * Sin períodos (pendiente de firma, o un contrato anterior a US-08) se calcula con las condiciones.
 */
function proximoVencimiento(
  record: AlquilerLocatarioRecord,
  estado: EstadoContratoLocatarioDTO,
  hoy: Date
): string | null {
  if (estado === 'finalizado') return null;

  const hoyIso = asDateOnly(hoy);
  const periodos = record.periodos_cobro ?? [];
  if (estado === 'vigente' && periodos.length > 0) {
    return periodos
      .filter(periodo => periodo.estado !== 'pagado' && periodo.fecha_vencimiento >= hoyIso)
      .map(periodo => periodo.fecha_vencimiento)
      .sort()[0] ?? null;
  }

  const { fecha_inicio_contrato: inicio, fecha_fin_contrato: fin, dias_para_vencimiento: plazo } = record.contrato;
  // Pendiente de firma con el inicio ya pasado: el plazo va a correr desde que firmen todos. Lo más
  // temprano que puede pasar es hoy.
  const desde = estado === 'pendiente_firma' && inicio && inicio < hoyIso ? hoyIso : inicio;
  return calcularFechaProximoVencimiento(hoy, desde, fin, plazo);
}

function stateFor(record: AlquilerLocatarioRecord): EstadoContratoLocatarioDTO {
  const state = record.contrato.estado === null ? undefined : ESTADO_POR_ID[record.contrato.estado];
  if (!state) throw new Error(`Estado de contrato no soportado: ${record.contrato.estado}`);
  return state;
}

function itemFromRecord(record: AlquilerLocatarioRecord): AlquilerLocatarioItemDTO {
  const contract = record.contrato;
  const property = firstRelation(contract.inmueble);
  if (!property) throw new Error(`El contrato ${contract.id} no tiene inmueble asociado.`);
  const landlord = firstRelation(property.locador);
  if (!landlord) throw new Error(`El inmueble ${property.id} no tiene locador asociado.`);
  const photos = [...(property.fotos ?? [])].sort((left, right) => left.orden - right.orden);
  const mainPhoto = photos.find(photo => photo.es_principal) ?? photos[0] ?? null;
  const index = firstRelation(contract.indice);
  const nextAdjustmentDate = stateFor(record) === 'finalizado' ? null : calcularFechaProximoAjuste(
    contract.fecha_inicio_contrato,
    record.fecha_ultimo_ajuste,
    contract.frecuencia_ajuste
  );
  const fechaProximoAjuste = nextAdjustmentDate
    && contract.fecha_fin_contrato
    && nextAdjustmentDate > contract.fecha_fin_contrato
    ? contract.fecha_fin_contrato
    : nextAdjustmentDate;

  return {
    id_contrato: contract.id,
    codigo: contract.codigo ?? String(contract.id),
    estado: stateFor(record),
    inmueble: {
      id: property.id,
      direccion: property.direccion,
      numero: property.numero,
      piso: property.piso,
      barrio: property.barrio,
      ciudad: property.ciudad,
      foto_principal: mainPhoto?.url ?? null
    },
    locador: {
      id: landlord.id,
      nombre: landlord.nombre,
      apellido: landlord.apellido,
      email: landlord.email,
      telefono: landlord.telefono
    },
    monto_actual: record.monto_ultimo_ajuste ?? Number(contract.monto_alquiler),
    expensas: Number(contract.expensas),
    fecha_inicio_contrato: contract.fecha_inicio_contrato,
    fecha_fin_contrato: contract.fecha_fin_contrato,
    deposito: contract.deposito === null ? null : Number(contract.deposito),
    indice_ajuste: index?.descripcion ?? null,
    frecuencia_ajuste: contract.frecuencia_ajuste,
    fecha_ultimo_ajuste: record.fecha_ultimo_ajuste,
    fecha_proximo_ajuste: fechaProximoAjuste
  };
}

function signatureState(state: string): EstadoFirmaLocatarioDTO {
  if (state === 'pendiente' || state === 'firmado' || state === 'rechazado') return state;
  return 'desconocido';
}

export class AlquilerLocatarioService {
  constructor(
    private readonly repository: IAlquilerLocatarioRepository = alquilerLocatarioRepository,
    private readonly now: () => Date = () => new Date(),
    private readonly sincronizador: ISincronizadorFirmas = sincronizadorFirmas
  ) {}

  async listar(
    locatarioId: number,
    estado?: EstadoContratoLocatarioDTO
  ): Promise<AlquilerLocatarioItemDTO[]> {
    const records = await this.repository.findByLocatarioId(locatarioId, estado);
    return records
      .map(record => itemFromRecord(record))
      .sort((left, right) =>
        ORDEN_ESTADO[left.estado] - ORDEN_ESTADO[right.estado]
        || (right.fecha_inicio_contrato ?? '').localeCompare(left.fecha_inicio_contrato ?? '')
        || right.id_contrato - left.id_contrato
      );
  }

  async obtenerDetalle(
    idContrato: number,
    locatarioId: number
  ): Promise<DetalleAlquilerLocatarioDTO | null> {
    let record = await this.repository.findByIdAndLocatarioId(idContrato, locatarioId);
    if (!record) return null;

    // US-07: por si el aviso de DocuSign no llegó. Se relee porque el estado pudo cambiar (y si
    // alguien rechazó en DocuSign, el contrato volvió a borrador y el locatario ya no lo ve).
    const envelopeId = record.contrato.docusign_envelope_id;
    if (envelopeId && itemFromRecord(record).estado === 'pendiente_firma') {
      await this.sincronizador.sincronizar(envelopeId);
      record = await this.repository.findByIdAndLocatarioId(idContrato, locatarioId);
      if (!record) return null;
    }

    const item = itemFromRecord(record);
    const tenant = record.participantes.find(participant => participant.tipo_firmante === 2);
    // US-07: el locatario puede firmar si el contrato está pendiente de firma, ya tiene su sobre en
    // DocuSign y él todavía no firmó. (Antes se exigía la "conformidad" de ambas partes; con la
    // firma en DocuSign no se usa: pedirla dejaba este valor siempre en `false`.)
    // Las firmas son en paralelo: no depende de si el locador ya firmó.
    const canSign = item.estado === 'pendiente_firma'
      && Boolean(record.contrato.docusign_envelope_id)
      && tenant?.estado_firma === 'pendiente';
    const contract = record.contrato;
    // US-07: con el contrato vigente o finalizado se descarga el documento FIRMADO (con el
    // certificado de DocuSign). Si todavía no se guardó, mientras tanto se ofrece el original.
    const pdfPath = (item.estado === 'vigente' || item.estado === 'finalizado') && contract.pdf_firmado_storage_path
      ? contract.pdf_firmado_storage_path
      : contract.pdf_storage_path;
    const signedPdfUrl = pdfPath
      ? await this.repository.createPdfSignedUrl(pdfPath)
      : null;

    return {
      ...item,
      dias_para_vencimiento: contract.dias_para_vencimiento,
      fecha_proximo_vencimiento_pago: proximoVencimiento(
        record,
        item.estado,
        fechaActualCalendario(this.now())
      ),
      pdf_url: signedPdfUrl,
      medios_pago: (contract.medio_pago_x_contrato ?? [])
        .map(payment => firstRelation(payment.medio_pago)?.nombre)
        .filter((name): name is string => Boolean(name)),
      garantes: record.participantes
        .filter(participant => participant.tipo_firmante === 3)
        .map(participant => ({
          nombre: participant.nombre,
          apellido: participant.apellido,
          email: participant.email,
          telefono: participant.telefono
        })),
      garantias_exigidas: record.garantias_exigidas ?? [],
      garantias_pdf: record.garantias_pdf ?? [],
      firmas: record.participantes
        .filter(participant => [1, 2, 3].includes(participant.tipo_firmante))
        .map(participant => ({
        tipo: participant.tipo_firmante === 1
          ? 'locador'
          : participant.tipo_firmante === 2
            ? 'locatario'
            : 'garante',
        estado: signatureState(participant.estado_firma),
        fecha_conformidad: participant.fecha_conformidad,
        fecha_firma: participant.fecha_firma,
        fecha_rechazo: participant.fecha_rechazo,
        motivo_rechazo: participant.motivo_rechazo
        })),
      puede_firmar: canSign,
      monto_proximo_ajuste: item.fecha_proximo_ajuste ? 'a definir' : null
    };
  }
}

export const alquilerLocatarioService = new AlquilerLocatarioService();